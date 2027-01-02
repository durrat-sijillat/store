/** Total-duration presets: split a target across scenes by voice-line length. */

import { clamp } from './arabic.js';

export const SCENE_MIN = 2;
export const SCENE_MAX = 20;
export const VOICE_PAD = 0.6;

export function voiceLineWeight(scene) {
  const text = String(scene?.voiceText || scene?.text || '').trim();
  return Math.max(1, text.length);
}

/** Conservative spoken length when no audio has been measured yet. */
export function estimateSpeechEnd(text) {
  const chars = String(text || '').replace(/\s+/g, ' ').trim().length;
  if (!chars) return 0;
  return chars * 0.062 + 0.42;
}

export function speechEndSeconds(buffer, threshold = 0.02) {
  if (!buffer) return 0;
  let end = 0;
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = data.length - 1; i >= 0; i--) {
      if (Math.abs(data[i]) >= threshold) {
        end = Math.max(end, (i + 1) / buffer.sampleRate);
        break;
      }
    }
  }
  return end || buffer.duration || 0;
}

export function sceneFloor(speechEnd) {
  if (!(speechEnd > 0)) return SCENE_MIN;
  return clamp(speechEnd + VOICE_PAD, SCENE_MIN, SCENE_MAX);
}

function round1(n) {
  return Math.round(n * 10) / 10;
}

/**
 * Distribute target seconds across scenes.
 * floors[i] is the minimum that keeps that scene's speech intact.
 */
export function distributeDurations(scenes, target, floors) {
  const n = scenes.length;
  const goal = Number(target);
  if (!n || !Number.isFinite(goal) || goal <= 0) {
    return { ok: false, reason: 'invalid', maxTotal: n * SCENE_MAX, minTotal: n * SCENE_MIN };
  }
  const maxTotal = n * SCENE_MAX;
  const mins = scenes.map((_, i) => clamp(Number(floors?.[i]) || SCENE_MIN, SCENE_MIN, SCENE_MAX));
  const minTotal = mins.reduce((s, x) => s + x, 0);
  const tooLongVoice = (floors || []).some((v) => Number(v) > SCENE_MAX + 1e-6);

  if (tooLongVoice) {
    return { ok: false, reason: 'voice-too-long', maxTotal, minTotal };
  }
  if (goal > maxTotal + 1e-6) {
    return { ok: false, reason: 'too-long', maxTotal, minTotal };
  }
  if (goal + 1e-6 < minTotal) {
    return { ok: false, reason: 'too-short', maxTotal, minTotal };
  }

  const weights = scenes.map(voiceLineWeight);
  let durations = weights.map((w) => goal * w / weights.reduce((s, x) => s + x, 0));

  for (let pass = 0; pass < 16; pass++) {
    const locked = durations.map((d, i) => d <= mins[i] + 1e-6 || d >= SCENE_MAX - 1e-6);
    let lockedSum = 0;
    let freeWeight = 0;
    for (let i = 0; i < n; i++) {
      if (durations[i] < mins[i]) durations[i] = mins[i];
      if (durations[i] > SCENE_MAX) durations[i] = SCENE_MAX;
      if (locked[i] || durations[i] <= mins[i] + 1e-6 || durations[i] >= SCENE_MAX - 1e-6) {
        locked[i] = true;
        lockedSum += durations[i];
      } else {
        freeWeight += weights[i];
      }
    }
    if (freeWeight <= 0) break;
    const remain = goal - lockedSum;
    let moved = false;
    for (let i = 0; i < n; i++) {
      if (locked[i]) continue;
      const next = remain * weights[i] / freeWeight;
      if (Math.abs(next - durations[i]) > 0.001) moved = true;
      durations[i] = next;
    }
    if (!moved) break;
  }

  durations = durations.map((d, i) => clamp(round1(d), mins[i], SCENE_MAX));
  let drift = round1(goal - durations.reduce((s, x) => s + x, 0));
  for (let i = n - 1; i >= 0 && Math.abs(drift) >= 0.05; i--) {
    const next = clamp(round1(durations[i] + drift), mins[i], SCENE_MAX);
    drift = round1(drift - (next - durations[i]));
    durations[i] = next;
  }

  const total = round1(durations.reduce((s, x) => s + x, 0));
  if (Math.abs(total - goal) > 0.15) {
    return { ok: false, reason: total < goal ? 'too-long' : 'too-short', maxTotal, minTotal, durations };
  }
  return { ok: true, durations, total, minTotal, maxTotal };
}

export function durationFitHint(result, sceneCount) {
  if (result?.reason === 'voice-too-long') {
    return 'أحد التعليقات أطول من ٢٠ ثانية. اختصر النص أو قسّمه على مشهد إضافي.';
  }
  if (result?.reason === 'too-long') {
    return `هذه المدة أطول مما تتسع له المشاهد الحالية. الحد ${sceneCount * SCENE_MAX} ثانية. كرّر مشهدًا أو أضف مشاهد ثم أعد المحاولة.`;
  }
  if (result?.reason === 'too-short') {
    return 'هذه المدة أقصر من طول التعليق الصوتي. اختر مدة أطول حتى لا يُقطع الكلام.';
  }
  return 'تعذّر ضبط المدة.';
}

/** Arabic voice: Azure neural by default, Piper ar_JO-clartts as offline fallback. */

import { blobToDataUrl } from './voice.js';

export const TTS_VOICE = {
  id: 'ar_JO-clartts-medium',
  name: 'clartts',
  license: 'CC BY 4.0',
  attribution: 'Piper ar_JO-clartts (medium), clartts dataset, CC BY 4.0',
  sampleRate: 22050,
  lengthScale: 1.22,
  defaultSpeed: 0.9,
};

const PIPER_WASM_VERSION = 'piper-wasm (diffusionstudio build, espeak-ng phonemizer)';
const ORT_VERSION = 'onnxruntime-web@1.20.1';
const HF_PIN = '8d2c956a41f53fda9e69322732b123196795ab29';
const HF_BASE = `https://huggingface.co/rhasspy/piper-voices/resolve/${HF_PIN}/ar/ar_JO/clartts/medium`;

const localPiper = new URL('../vendor/piper/', import.meta.url);
const localOrt = new URL('../vendor/ort/', import.meta.url);
const localTts = new URL('../vendor/tts/', import.meta.url);

const cache = new Map();
let loadPromise = null;
let ortMod = null;
let session = null;
let modelConfig = null;
let phonemizeFactory = null;

function loadClassicScript(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[data-durra-src="${src}"]`);
    if (existing && window.createPiperPhonemize) return resolve();
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.dataset.durraSrc = src;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('تعذّر تحميل محلّل النطق.'));
    document.head.append(s);
  });
}

async function fetchFirst(urls, as = 'arrayBuffer') {
  let last = null;
  for (const url of urls) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`${res.status} ${url}`);
      return as === 'json' ? res.json() : res.arrayBuffer();
    } catch (err) {
      last = err;
    }
  }
  throw last || new Error('تعذّر جلب ملف الصوت.');
}

async function ensureLoaded(onProgress) {
  if (session && modelConfig && phonemizeFactory) return;
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    onProgress?.(0.02, 'تحميل صوت التعليق (مرة واحدة)');
    await loadClassicScript(new URL('piper_phonemize.js', localPiper).href);
    phonemizeFactory = window.createPiperPhonemize;
    if (typeof phonemizeFactory !== 'function') {
      throw new Error('محلّل Piper غير متاح.');
    }

    ortMod = await import(new URL('ort.wasm.min.mjs', localOrt).href);
    ortMod.env.wasm.wasmPaths = localOrt.href;
    ortMod.env.wasm.numThreads = 1;
    ortMod.env.wasm.proxy = false;

    onProgress?.(0.08, 'قراءة إعدادات الصوت');
    modelConfig = await fetchFirst([
      new URL('ar_JO-clartts-medium.onnx.json', localTts).href,
      `${HF_BASE}/ar_JO-clartts-medium.onnx.json`,
    ], 'json');

    onProgress?.(0.12, 'تحميل نموذج الصوت العربي');
    const modelBuf = await fetchFirst([
      new URL('ar_JO-clartts-medium.onnx', localTts).href,
      `${HF_BASE}/ar_JO-clartts-medium.onnx`,
    ]);
    session = await ortMod.InferenceSession.create(modelBuf, {
      executionProviders: ['wasm'],
    });
    onProgress?.(0.28, 'الصوت جاهز');
  })().catch((err) => {
    loadPromise = null;
    throw err;
  });
  return loadPromise;
}

async function phonemeIdsFor(text) {
  const input = JSON.stringify([{ text: String(text || '').trim() }]);
  const wasmUrl = new URL('piper_phonemize.wasm', localPiper).href;
  const dataUrl = new URL('piper_phonemize.data', localPiper).href;
  return new Promise(async (resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('انتهت مهلة تحليل النطق.')), 20000);
    try {
      const module = await phonemizeFactory({
        print: (data) => {
          try {
            const parsed = JSON.parse(data);
            if (parsed && parsed.phoneme_ids) {
              clearTimeout(timer);
              resolve(parsed.phoneme_ids);
            }
          } catch (_) {}
        },
        printErr: (message) => {
          console.warn('piper phonemize', message);
        },
        locateFile: (url) => {
          if (url.endsWith('.wasm')) return wasmUrl;
          if (url.endsWith('.data')) return dataUrl;
          return url;
        },
      });
      module.callMain([
        '-l',
        modelConfig.espeak?.voice || 'ar',
        '--input',
        input,
        '--espeak_data',
        '/espeak-ng-data',
      ]);
    } catch (err) {
      clearTimeout(timer);
      reject(err);
    }
  });
}

function normalizePcm(pcm, targetPeak = 0.89) {
  const samples = pcm instanceof Float32Array ? pcm : new Float32Array(pcm);
  let peak = 0;
  for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]));
  if (peak < 0.0001) return samples;
  const gain = Math.min(3.2, targetPeak / peak);
  if (Math.abs(gain - 1) < 0.02) return samples;
  const out = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i++) out[i] = samples[i] * gain;
  return out;
}

function pcmToWav(pcm, sampleRate) {
  const samples = normalizePcm(pcm);
  const bytes = samples.length * 2;
  const buf = new ArrayBuffer(44 + bytes);
  const view = new DataView(buf);
  const writeStr = (o, s) => {
    for (let i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + bytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, bytes, true);
  let o = 44;
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    o += 2;
  }
  return new Blob([buf], { type: 'audio/wav' });
}

function toInt64(values) {
  if (typeof BigInt64Array === 'function') {
    return BigInt64Array.from(values, (n) => BigInt(n));
  }
  return values;
}

export function lengthScaleForSpeed(speed = TTS_VOICE.defaultSpeed) {
  const rate = Math.min(1.2, Math.max(0.7, Number(speed) || TTS_VOICE.defaultSpeed));
  return TTS_VOICE.lengthScale / rate * TTS_VOICE.defaultSpeed;
}

export async function synthesizeArabic(text, { lengthScale = TTS_VOICE.lengthScale, speed, onProgress } = {}) {
  if (speed != null) lengthScale = lengthScaleForSpeed(speed);
  const clean = String(text || '').trim();
  if (!clean) throw new Error('لا يوجد نص للتعليق.');
  const key = `${clean}|${lengthScale}`;
  if (cache.has(key)) return cache.get(key);

  await ensureLoaded(onProgress);
  const ids = await phonemeIdsFor(clean);
  if (!ids?.length) throw new Error('تعذّر تحويل النص إلى أصوات.');

  const noiseScale = modelConfig.inference?.noise_scale ?? 0.5;
  const noiseW = modelConfig.inference?.noise_w ?? 0.333;
  const sampleRate = modelConfig.audio?.sample_rate || TTS_VOICE.sampleRate;
  const feeds = {
    input: new ortMod.Tensor('int64', toInt64(ids), [1, ids.length]),
    input_lengths: new ortMod.Tensor('int64', toInt64([ids.length]), [1]),
    scales: new ortMod.Tensor('float32', Float32Array.from([noiseScale, lengthScale, noiseW]), [3]),
  };
  const result = await session.run(feeds);
  const pcm = result.output?.data || result[Object.keys(result)[0]]?.data;
  if (!pcm) throw new Error('لم يُنتج النموذج صوتًا.');
  const blob = pcmToWav(pcm, sampleRate);
  const packed = { blob, sampleRate, duration: pcm.length / sampleRate, text: clean };
  cache.set(key, packed);
  return packed;
}

export async function synthesizeToDataUrl(text, opts) {
  const { blob } = await synthesizeArabic(text, opts);
  return blobToDataUrl(blob);
}

/** Fill missing scene voice tracks. Recorded or uploaded audio stays preferred. */
export async function ensureProjectVoice(project, onProgress) {
  const clone = typeof structuredClone === 'function' ? structuredClone(project) : JSON.parse(JSON.stringify(project));
  const voice = clone.voice || DEFAULT_VOICE;
  const speed = clone.voiceSpeed ?? TTS_VOICE.defaultSpeed;
  const rate = rateForSpeed(speed);
  const pending = clone.scenes.filter((s) => {
    if (!String(s.voiceText || '').trim()) return false;
    if (!s.voiceAudio) return true;
    return s.voiceSource === 'tts' && (s.voiceId !== voice || s.voiceRate !== rate);
  });
  if (!pending.length) {
    onProgress?.(0.22, 'التعليق الصوتي جاهز');
    return { project: clone, synthesized: 0, failed: 0, fallback: 0 };
  }

  let synthesized = 0;
  let failed = 0;
  let fallback = 0;
  for (let i = 0; i < clone.scenes.length; i++) {
    const scene = clone.scenes[i];
    const needs = String(scene.voiceText || '').trim() && (
      !scene.voiceAudio || (scene.voiceSource === 'tts' && (scene.voiceId !== voice || scene.voiceRate !== rate))
    );
    if (!needs) continue;
    onProgress?.(
      0.02 + (synthesized + failed) / Math.max(1, pending.length) * 0.2,
      `توليد تعليق المشهد ${i + 1}`
    );
    try {
      const made = await synthesizeWithFallbackDataUrl(scene.voiceText, {
        voice,
        rate,
        speed,
        onProgress,
        onFallback: () => { fallback += 1; },
      });
      scene.voiceAudio = made.dataUrl;
      scene.voiceMime = made.mime;
      scene.voiceSource = 'tts';
      scene.voiceId = made.source === 'piper' ? 'piper' : voice;
      scene.voiceRate = rate;
      synthesized += 1;
    } catch (err) {
      console.warn('tts failed', err);
      failed += 1;
    }
  }
  return { project: clone, synthesized, failed, fallback };
}

export const AZURE_TTS_URL = 'https://dspibedzuxtddpbzvxeu.supabase.co/functions/v1/durra-tts';
export const VOICE_OPTIONS = [
  ['ar-SA-HamedNeural', 'حامد — صوت رجالي سعودي'],
  ['ar-SA-ZariyahNeural', 'سارة — صوت نسائي سعودي'],
  ['piper', 'الصوت الاحتياطي (بدون إنترنت)'],
];
export const DEFAULT_VOICE = 'ar-SA-HamedNeural';

const azureCache = new Map();
const azureInflight = new Map();

/** Map the 0.9 speed multiplier to Azure rate. 0.9 → -8%. Never send the raw multiplier. */
export function rateForSpeed(speed = TTS_VOICE.defaultSpeed) {
  const s = Math.min(1.2, Math.max(0.7, Number(speed) || TTS_VOICE.defaultSpeed));
  const pct = Math.round((s - 1) * 80);
  if (pct === 0) return '+0%';
  return pct > 0 ? `+${pct}%` : `${pct}%`;
}

function splitSceneText(text, max = 1500) {
  const clean = String(text || '').trim();
  if (clean.length <= max) return [clean];
  const parts = [];
  let rest = clean;
  while (rest.length > max) {
    let cut = rest.lastIndexOf(' ', max);
    if (cut < max * 0.5) cut = max;
    parts.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) parts.push(rest);
  return parts.filter(Boolean);
}

async function fetchAzureChunk(text, voice, rate) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 35000);
  try {
    const res = await fetch(AZURE_TTS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, voice, rate }),
      signal: ctrl.signal,
    });
    const type = res.headers.get('content-type') || '';
    if (!res.ok || !type.includes('audio')) {
      let message = 'تعذّر توليد الصوت الطبيعي.';
      try {
        const err = await res.json();
        if (err?.message) message = err.message;
      } catch (_) {}
      throw new Error(message);
    }
    const blob = await res.blob();
    if (!blob.size) throw new Error('عاد الرد الصوتي فارغًا.');
    return new Blob([blob], { type: 'audio/mpeg' });
  } finally {
    clearTimeout(timer);
  }
}

async function synthesizeAzure(text, voice, rate) {
  const key = `${text}|${voice}|${rate}`;
  if (azureCache.has(key)) return azureCache.get(key);
  if (azureInflight.has(key)) return azureInflight.get(key);
  const job = (async () => {
    const chunks = splitSceneText(text);
    const blobs = [];
    for (const chunk of chunks) blobs.push(await fetchAzureChunk(chunk, voice, rate));
    const blob = blobs.length === 1 ? blobs[0] : new Blob(blobs, { type: 'audio/mpeg' });
    const packed = { blob, mime: 'audio/mpeg', text, voice, rate, source: 'azure' };
    azureCache.set(key, packed);
    return packed;
  })().finally(() => azureInflight.delete(key));
  azureInflight.set(key, job);
  return job;
}

/**
 * Natural Azure voice with Piper fallback.
 * voice: ar-SA-HamedNeural | ar-SA-ZariyahNeural | piper
 */
export async function synthesizeWithFallback(text, { voice = DEFAULT_VOICE, rate, speed, onProgress, onFallback } = {}) {
  const clean = String(text || '').trim();
  if (!clean) throw new Error('لا يوجد نص للتعليق.');
  const resolvedRate = rate || rateForSpeed(speed ?? TTS_VOICE.defaultSpeed);
  const chosen = VOICE_OPTIONS.some(([id]) => id === voice) ? voice : DEFAULT_VOICE;

  if (chosen !== 'piper' && navigator.onLine !== false) {
    try {
      return await synthesizeAzure(clean, chosen, resolvedRate);
    } catch (err) {
      console.warn('azure tts failed', err);
      onFallback?.(err);
    }
  } else if (chosen !== 'piper') {
    onFallback?.(new Error('لا يوجد اتصال.'));
  }

  const piper = await synthesizeArabic(clean, { speed: speed ?? TTS_VOICE.defaultSpeed, onProgress });
  return { blob: piper.blob, mime: 'audio/wav', text: clean, voice: 'piper', rate: resolvedRate, source: 'piper', duration: piper.duration };
}

export async function synthesizeWithFallbackDataUrl(text, opts) {
  const result = await synthesizeWithFallback(text, opts);
  return { dataUrl: await blobToDataUrl(result.blob), mime: result.mime, source: result.source };
}

export function ttsRuntimeInfo() {
  return { piper: PIPER_WASM_VERSION, ort: ORT_VERSION, voice: TTS_VOICE };
}

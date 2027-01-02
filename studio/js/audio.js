/** Procedural cinematic music, voice placement, ducking, and WAV encoding. */

const MOODS = {
  luxury: { root: 110, fifth: 164.81, third: 130.81, tempo: 0.18, bright: 0.35, name: 'فخم' },
  calm: { root: 98, fifth: 146.83, third: 123.47, tempo: 0.12, bright: 0.22, name: 'هادئ' },
  energy: { root: 130.81, fifth: 196, third: 164.81, tempo: 0.28, bright: 0.5, name: 'حماسي' },
  inspire: { root: 123.47, fifth: 185, third: 155.56, tempo: 0.2, bright: 0.42, name: 'ملهم' },
};

export const MOOD_OPTIONS = [
  ['promo', 'دعائي خفيف'],
  ['luxury', 'فخم'],
  ['calm', 'هادئ'],
  ['energy', 'حماسي'],
  ['inspire', 'ملهم'],
];

function midiToHz(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

function addPad(ctx, dest, freq, start, dur, gain) {
  const osc = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const g = ctx.createGain();
  const f = ctx.createBiquadFilter();
  osc.type = 'sine';
  osc2.type = 'triangle';
  osc.frequency.value = freq;
  osc2.frequency.value = freq * 1.003;
  f.type = 'lowpass';
  f.frequency.value = 900;
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(gain, start + 1.4);
  g.gain.setValueAtTime(gain, start + Math.max(1.5, dur - 1.6));
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(f);
  osc2.connect(f);
  f.connect(g);
  g.connect(dest);
  osc.start(start);
  osc2.start(start);
  osc.stop(start + dur + 0.05);
  osc2.stop(start + dur + 0.05);
}

function addPluck(ctx, dest, freq, time, gain) {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  const f = ctx.createBiquadFilter();
  osc.type = 'triangle';
  osc.frequency.value = freq;
  f.type = 'lowpass';
  f.frequency.setValueAtTime(2400, time);
  f.frequency.exponentialRampToValueAtTime(400, time + 1.1);
  g.gain.setValueAtTime(0.0001, time);
  g.gain.exponentialRampToValueAtTime(gain, time + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, time + 1.3);
  osc.connect(f);
  f.connect(g);
  g.connect(dest);
  osc.start(time);
  osc.stop(time + 1.35);
}

function addRiser(ctx, dest, time, dur) {
  const bufferSize = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * (i / bufferSize);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.setValueAtTime(400, time);
  f.frequency.exponentialRampToValueAtTime(2400, time + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, time);
  g.gain.exponentialRampToValueAtTime(0.08, time + dur * 0.85);
  g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
  src.connect(f);
  f.connect(g);
  g.connect(dest);
  src.start(time);
}

function addMarimba(ctx, dest, freq, time, gain) {
  const partials = [[1, 1], [3.98, 0.22], [9.1, 0.06]];
  partials.forEach(([mult, amp], idx) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter();
    osc.type = idx === 0 ? 'sine' : 'triangle';
    osc.frequency.value = freq * mult;
    f.type = 'lowpass';
    f.frequency.setValueAtTime(4200, time);
    f.frequency.exponentialRampToValueAtTime(900, time + 0.38);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * amp), time + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.42);
    osc.connect(f);
    f.connect(g);
    g.connect(dest);
    osc.start(time);
    osc.stop(time + 0.46);
  });
}

function noiseBuffer(ctx, seconds) {
  const n = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, n, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

function addClap(ctx, dest, time, gain) {
  [0, 0.012, 0.024].forEach((offset, i) => {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx, 0.07);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1650 + i * 180;
    f.Q.value = 0.9;
    const g = ctx.createGain();
    const t = time + offset;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain * (i === 2 ? 1 : 0.55), t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    src.connect(f);
    f.connect(g);
    g.connect(dest);
    src.start(t);
  });
}

function addSoftTick(ctx, dest, time, gain) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx, 0.03);
  const f = ctx.createBiquadFilter();
  f.type = 'highpass';
  f.frequency.value = 5200;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, time);
  g.gain.exponentialRampToValueAtTime(gain, time + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, time + 0.03);
  src.connect(f);
  f.connect(g);
  g.connect(dest);
  src.start(time);
}

function addWarmPad(ctx, dest, freq, start, dur, gain) {
  const osc = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const g = ctx.createGain();
  const f = ctx.createBiquadFilter();
  osc.type = 'sine';
  osc2.type = 'triangle';
  osc.frequency.value = freq;
  osc2.frequency.value = freq * 1.002;
  f.type = 'lowpass';
  f.frequency.value = 780;
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(gain, start + 0.7);
  g.gain.setValueAtTime(gain, start + Math.max(0.8, dur - 0.9));
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(f);
  osc2.connect(f);
  f.connect(g);
  g.connect(dest);
  osc.start(start);
  osc2.start(start);
  osc.stop(start + dur + 0.04);
  osc2.stop(start + dur + 0.04);
}

async function renderPromoMusic(duration, sampleRate, endCardStart) {
  const length = Math.max(1, Math.ceil(duration * sampleRate));
  const ctx = new OfflineAudioContext(2, length, sampleRate);
  const master = ctx.createGain();
  master.gain.value = 0.86;
  master.connect(ctx.destination);

  const bpm = 106;
  const beat = 60 / bpm;
  const bar = beat * 4;
  const loop = bar * 4;
  const ending = Number.isFinite(endCardStart) ? Math.min(duration - 0.4, endCardStart) : duration - 2.4;

  // Warm pad bed, with a gentle lift after the first phrase.
  const grooveEnd = Math.min(duration, ending + 0.35);
  addWarmPad(ctx, master, 130.81, 0, grooveEnd, 0.07);
  addWarmPad(ctx, master, 196.0, 0.05, grooveEnd, 0.045);
  addWarmPad(ctx, master, 164.81, 0.1, grooveEnd, 0.035);
  addWarmPad(ctx, master, 261.63, Math.min(loop, duration * 0.35), Math.max(0.6, grooveEnd - loop), 0.028);

  const phraseA = [72, 76, 79, 81, 79, 76, 74, 72];
  const phraseB = [76, 79, 81, 84, 83, 81, 79, 76];
  const bass = [48, 48, 53, 55];

  let step = 0;
  for (let t = 0.04; t < ending - 0.05; t += beat / 2) {
    const phrase = Math.floor(t / loop) % 2 === 0 ? phraseA : phraseB;
    const note = phrase[step % phrase.length];
    const build = t < bar * 2 ? 0.55 : 1;
    addMarimba(ctx, master, midiToHz(note), t, 0.055 * build);
    if (step % 2 === 0) {
      const b = bass[Math.floor(t / bar) % bass.length];
      addMarimba(ctx, master, midiToHz(b), t, 0.03 * build);
    }
    step += 1;
  }

  for (let t = bar * 2; t < ending - 0.05; t += beat) {
    const beatInBar = Math.round((t / beat) % 4);
    if (beatInBar === 1 || beatInBar === 3) addClap(ctx, master, t, 0.045);
    else addSoftTick(ctx, master, t, 0.018);
    addSoftTick(ctx, master, t + beat / 2, 0.012);
  }

  // Clean end-card cadence: resolve to a soft tonic chord and stop the groove.
  const cadence = Math.max(0, ending);
  addMarimba(ctx, master, midiToHz(72), cadence, 0.05);
  addMarimba(ctx, master, midiToHz(76), cadence + 0.02, 0.04);
  addMarimba(ctx, master, midiToHz(79), cadence + 0.04, 0.045);
  addWarmPad(ctx, master, 130.81, cadence, Math.max(0.8, duration - cadence), 0.045);
  addWarmPad(ctx, master, 196.0, cadence, Math.max(0.8, duration - cadence), 0.028);

  return ctx.startRendering();
}

export async function renderProceduralMusic(duration, moodKey, sampleRate = 48000, opts = {}) {
  if (moodKey === 'promo') {
    return renderPromoMusic(duration, sampleRate, opts.endCardStart);
  }
  const mood = MOODS[moodKey] || MOODS.luxury;
  const length = Math.max(1, Math.ceil(duration * sampleRate));
  const ctx = new OfflineAudioContext(2, length, sampleRate);
  const master = ctx.createGain();
  master.gain.value = 0.9;
  master.connect(ctx.destination);

  addPad(ctx, master, mood.root, 0, duration, 0.11);
  addPad(ctx, master, mood.fifth, 0, duration, 0.07);
  addPad(ctx, master, mood.third, 0.2, duration, 0.05);
  addPad(ctx, master, mood.root * 2, 0, duration, 0.03 * mood.bright);

  const scale = [0, 3, 5, 7, 10, 12];
  const step = Math.max(0.7, 1.6 - mood.tempo * 2);
  let t = 0.6;
  let i = 0;
  while (t < duration - 0.4) {
    const deg = scale[i % scale.length];
    const hz = midiToHz(57 + deg + (moodKey === 'energy' ? 2 : 0));
    addPluck(ctx, master, hz, t, 0.045 + mood.bright * 0.03);
    t += step;
    i += 1;
  }

  // Gentle risers near later transitions (every ~5s).
  for (let r = 4.4; r < duration - 1; r += 5) addRiser(ctx, master, r, 0.7);

  return ctx.startRendering();
}

export async function decodeAudioDataUrl(dataUrl) {
  const res = await fetch(dataUrl);
  const buf = await res.arrayBuffer();
  const ctx = new AudioContext();
  try {
    return await ctx.decodeAudioData(buf.slice(0));
  } finally {
    ctx.close();
  }
}

export async function decodeBlob(blob) {
  const buf = await blob.arrayBuffer();
  const ctx = new AudioContext();
  try {
    return await ctx.decodeAudioData(buf.slice(0));
  } finally {
    ctx.close();
  }
}

function copyToChannels(buffer, target) {
  const frames = target.length;
  for (let ch = 0; ch < target.numberOfChannels; ch++) {
    const src = buffer.getChannelData(Math.min(ch, buffer.numberOfChannels - 1));
    const dst = target.getChannelData(ch);
    const n = Math.min(frames, src.length, dst.length);
    for (let i = 0; i < n; i++) dst[i] += src[i];
  }
}

export async function mixProjectAudio(project, { sampleRate = 48000 } = {}) {
  const duration = project.scenes.reduce((s, x) => s + Number(x.duration || 0), 0);
  const length = Math.max(1, Math.ceil(duration * sampleRate));
  const mix = new AudioBuffer({ length, numberOfChannels: 2, sampleRate });

  let music = null;
  if (project.musicSource === 'upload' && project.musicUpload) {
    music = await decodeAudioDataUrl(project.musicUpload);
  } else if (project.musicSource !== 'none') {
    const last = project.scenes[project.scenes.length - 1];
    const endCard = last && (last.layout === 'endcard' || last.visual === 'endcard');
    const endCardStart = endCard ? duration - Number(last.duration || 0) : duration - 2.2;
    music = await renderProceduralMusic(duration + 0.05, project.mood || 'luxury', sampleRate, { endCardStart });
  }

  const voiceTrack = new AudioBuffer({ length, numberOfChannels: 2, sampleRate });
  let t = 0;
  const voiceWindows = [];
  for (const scene of project.scenes) {
    if (scene.voiceAudio) {
      try {
        const decoded = await decodeAudioDataUrl(scene.voiceAudio);
        const start = Math.floor(t * sampleRate);
        for (let ch = 0; ch < 2; ch++) {
          const src = decoded.getChannelData(Math.min(ch, decoded.numberOfChannels - 1));
          const dst = voiceTrack.getChannelData(ch);
          const n = Math.min(src.length, dst.length - start, Math.floor(scene.duration * sampleRate));
          for (let i = 0; i < n; i++) dst[start + i] += src[i];
        }
        voiceWindows.push([t, t + Math.min(scene.duration, decoded.duration)]);
      } catch (e) {
        console.warn('voice decode failed', e);
      }
    }
    t += Number(scene.duration || 0);
  }

  const musicVol = project.musicVolume ?? 0.32;
  const voiceVol = project.voiceVolume ?? 1;
  const fade = Math.min(1.2, duration / 6);

  const yieldUi = () => new Promise((resolve) => setTimeout(resolve, 0));
  if (music) {
    const tmp = new AudioBuffer({ length, numberOfChannels: 2, sampleRate });
    copyToChannels(music, tmp);
    for (let ch = 0; ch < 2; ch++) {
      const m = tmp.getChannelData(ch);
      const v = voiceTrack.getChannelData(ch);
      const out = mix.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const time = i / sampleRate;
        let env = 1;
        if (time < fade) env *= time / fade;
        if (time > duration - fade) env *= Math.max(0, (duration - time) / fade);
        let duck = 1;
        for (const [a, b] of voiceWindows) {
          if (time >= a && time <= b + 0.18) duck = 0.22;
        }
        out[i] += m[i] * musicVol * env * duck + v[i] * voiceVol;
        if (i > 0 && i % 240000 === 0) await yieldUi();
      }
    }
  } else {
    for (let ch = 0; ch < 2; ch++) {
      const v = voiceTrack.getChannelData(ch);
      const out = mix.getChannelData(ch);
      for (let i = 0; i < length; i++) out[i] += v[i] * voiceVol;
    }
  }

  // Soft clip
  for (let ch = 0; ch < 2; ch++) {
    const out = mix.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      out[i] = Math.tanh(out[i]);
      if (i > 0 && i % 240000 === 0) await yieldUi();
    }
  }
  return mix;
}

export function audioBufferToWav(buffer) {
  const channels = buffer.numberOfChannels;
  const rate = buffer.sampleRate;
  const frames = buffer.length;
  const bytes = frames * channels * 2;
  const out = new ArrayBuffer(44 + bytes);
  const view = new DataView(out);
  const writeStr = (o, s) => {
    for (let i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + bytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * channels * 2, true);
  view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, bytes, true);
  let offset = 44;
  const chans = [];
  for (let c = 0; c < channels; c++) chans.push(buffer.getChannelData(c));
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < channels; c++) {
      const s = Math.max(-1, Math.min(1, chans[c][i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([out], { type: 'audio/wav' });
}

export function rmsLevel(buffer) {
  const d = buffer.getChannelData(0);
  let s = 0;
  for (let i = 0; i < d.length; i += 16) s += d[i] * d[i];
  return Math.sqrt(s / Math.ceil(d.length / 16));
}

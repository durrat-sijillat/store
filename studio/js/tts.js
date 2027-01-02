/** Client-side Piper TTS: ar_JO-clartts (CC BY 4.0), lazy-loaded. */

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

/** Fill missing scene voice tracks from diacritized text. Mic/upload stay preferred. */
export async function ensureProjectVoice(project, onProgress) {
  const clone = JSON.parse(JSON.stringify(project));
  const pending = clone.scenes.filter((s) => !s.voiceAudio && String(s.voiceText || '').trim());
  if (!pending.length) return { project: clone, synthesized: 0, failed: 0 };

  let synthesized = 0;
  let failed = 0;
  for (let i = 0; i < clone.scenes.length; i++) {
    const scene = clone.scenes[i];
    if (scene.voiceAudio || !String(scene.voiceText || '').trim()) continue;
    onProgress?.(
      0.02 + (synthesized + failed) / Math.max(1, pending.length) * 0.2,
      `توليد تعليق المشهد ${i + 1}`
    );
    try {
      scene.voiceAudio = await synthesizeToDataUrl(scene.voiceText, {
        onProgress,
        speed: clone.voiceSpeed ?? TTS_VOICE.defaultSpeed,
      });
      scene.voiceMime = 'audio/wav';
      scene.voiceSource = 'tts';
      synthesized += 1;
    } catch (err) {
      console.warn('tts failed', err);
      failed += 1;
    }
  }
  return { project: clone, synthesized, failed };
}

export function ttsRuntimeInfo() {
  return { piper: PIPER_WASM_VERSION, ort: ORT_VERSION, voice: TTS_VOICE };
}

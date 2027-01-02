/** Offline 30fps MP4 export with bounded memory and a lower-resolution fallback. */

import { Muxer, ArrayBufferTarget } from '../vendor/mp4-muxer.mjs';
import { FFmpeg } from '../vendor/ffmpeg/index.js';
import { drawFrame, seekSceneMedia, totalDuration, SIZES, FALLBACK_SIZES, loadFonts, setRenderSize, frameSize } from './engine.js';
import { mixProjectAudio, audioBufferToWav, rmsLevel } from './audio.js';
import { ensureProjectVoice } from './tts.js';

const FPS = 30;
const VIDEO_COLOR = {
  primaries: 'bt709',
  transfer: 'iec61966-2-1',
  matrix: 'bt709',
  fullRange: true,
};

function even(n) {
  return n % 2 === 0 ? n : n - 1;
}

function yieldUi() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function report(onProgress, p, msg) {
  const pct = Math.max(0, Math.min(100, Math.round(p * 100)));
  onProgress?.(p, `${pct}٪ — ${msg}`);
}

export async function detectExportCaps(width = 1080, height = 1920) {
  const caps = {
    webcodecsVideo: false,
    webcodecsAac: false,
    videoCodec: null,
    mediaRecorder: typeof MediaRecorder !== 'undefined',
  };
  if (typeof VideoEncoder === 'undefined') return caps;
  const codecs = ['avc1.4d0028', 'avc1.420028', 'avc1.640028', 'avc1.42001f', 'avc1.42001e'];
  for (const codec of codecs) {
    try {
      const r = await VideoEncoder.isConfigSupported({
        codec, width: even(width), height: even(height), bitrate: 4_000_000, framerate: FPS,
      });
      if (r.supported) {
        caps.webcodecsVideo = true;
        caps.videoCodec = codec;
        break;
      }
    } catch (_) {}
  }
  if (typeof AudioEncoder !== 'undefined') {
    try {
      const r = await AudioEncoder.isConfigSupported({
        codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, bitrate: 160000,
      });
      caps.webcodecsAac = Boolean(r.supported);
    } catch (_) {}
  }
  return caps;
}

async function waitForQueue(encoder, limit = 4) {
  let spins = 0;
  while (encoder.encodeQueueSize > limit) {
    await yieldUi();
    spins += 1;
    if (spins > 400) throw new Error('توقّف مشفّر الفيديو عن استقبال الإطارات.');
  }
}

async function encodeFrames(canvas, project, codec, width, height, onVideoChunk, onProgress, progressBase, progressSpan) {
  let encoderError = null;
  const encoder = new VideoEncoder({
    output: onVideoChunk,
    error: (e) => { encoderError = e; },
  });
  encoder.configure({
    codec,
    width: even(width),
    height: even(height),
    bitrate: width * height > 1_200_000 ? 6_000_000 : 3_500_000,
    framerate: FPS,
    avc: { format: 'avc' },
    colorSpace: VIDEO_COLOR,
  });

  const duration = totalDuration(project);
  const frames = Math.max(1, Math.round(duration * FPS));
  for (let i = 0; i < frames; i++) {
    if (encoderError) throw encoderError;
    const t = i / FPS;
    await seekSceneMedia(project, t);
    drawFrame(canvas, project, t);
    const frame = new VideoFrame(canvas, {
      timestamp: Math.round((i * 1_000_000) / FPS),
      duration: Math.round(1_000_000 / FPS),
      colorSpace: { primaries: 'bt709', transfer: 'iec61966-2-1', matrix: 'rgb', fullRange: true },
    });
    encoder.encode(frame, { keyFrame: i % FPS === 0 });
    frame.close();
    await waitForQueue(encoder);
    if (i % 2 === 0 || i === frames - 1) {
      onProgress?.( progressBase + (i / frames) * progressSpan, `ترميز الإطار ${i + 1} من ${frames}`);
    }
    if (i % 4 === 0) await yieldUi();
  }
  await encoder.flush();
  encoder.close();
  if (encoderError) throw encoderError;
}

async function encodeAudioAac(audioBuffer, onChunk) {
  let encoderError = null;
  const audio = new AudioEncoder({
    output: onChunk,
    error: (e) => { encoderError = e; },
  });
  audio.configure({
    codec: 'mp4a.40.2',
    sampleRate: audioBuffer.sampleRate,
    numberOfChannels: 2,
    bitrate: 160000,
  });
  const hop = 1024;
  const ch0 = audioBuffer.getChannelData(0);
  const ch1 = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : ch0;
  for (let offset = 0; offset < audioBuffer.length; offset += hop) {
    if (encoderError) throw encoderError;
    const n = Math.min(hop, audioBuffer.length - offset);
    const planar = new Float32Array(n * 2);
    planar.set(ch0.subarray(offset, offset + n), 0);
    planar.set(ch1.subarray(offset, offset + n), n);
    const data = new AudioData({
      format: 'f32-planar',
      sampleRate: audioBuffer.sampleRate,
      numberOfFrames: n,
      numberOfChannels: 2,
      timestamp: Math.round((offset / audioBuffer.sampleRate) * 1_000_000),
      data: planar,
    });
    audio.encode(data);
    data.close();
    if (audio.encodeQueueSize > 8) await yieldUi();
  }
  await audio.flush();
  audio.close();
  if (encoderError) throw encoderError;
}

async function encodeAvAacWebCodecs(canvas, project, codec, audioBuffer, onProgress) {
  const [width, height] = frameSize(project);
  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: 'avc', width: even(width), height: even(height) },
    audio: { codec: 'aac', sampleRate: audioBuffer.sampleRate, numberOfChannels: 2 },
    fastStart: 'in-memory',
    firstTimestampBehavior: 'offset',
  });
  await encodeFrames(
    canvas, project, codec, width, height,
    (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    onProgress, 0.28, 0.58,
  );
  onProgress?.( 0.88, 'ترميز الصوت');
  await encodeAudioAac(audioBuffer, (chunk, meta) => muxer.addAudioChunk(chunk, meta));
  muxer.finalize();
  const buffer = muxer.target.buffer;
  return new Blob([buffer], { type: 'video/mp4' });
}

async function encodeVideoWebCodecs(canvas, project, codec, onProgress) {
  const [width, height] = frameSize(project);
  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: 'avc', width: even(width), height: even(height) },
    fastStart: 'in-memory',
    firstTimestampBehavior: 'offset',
  });
  await encodeFrames(
    canvas, project, codec, width, height,
    (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    onProgress, 0.28, 0.5,
  );
  muxer.finalize();
  return new Blob([muxer.target.buffer], { type: 'video/mp4' });
}

let ffmpegSingleton = null;
async function getFfmpeg(onProgress) {
  if (ffmpegSingleton?.loaded) return ffmpegSingleton;
  const ffmpeg = new FFmpeg();
  ffmpeg.on('progress', ({ progress }) => {
    onProgress?.( 0.78 + Math.min(0.18, progress * 0.18), 'دمج الصوت داخل ملف MP4');
  });
  const base = new URL('../vendor/', import.meta.url);
  await ffmpeg.load({
    classWorkerURL: new URL('ffmpeg/worker.js', base).href,
    coreURL: new URL('ffmpeg-core/ffmpeg-core.js', base).href,
    wasmURL: new URL('ffmpeg-core/ffmpeg-core.wasm', base).href,
  });
  ffmpegSingleton = ffmpeg;
  return ffmpeg;
}

async function muxWithFfmpeg(videoBlob, wavBlob, onProgress) {
  onProgress?.( 0.8, 'تحميل أداة الدمج الاحتياطية');
  const ffmpeg = await getFfmpeg(onProgress);
  await ffmpeg.writeFile('video.mp4', new Uint8Array(await videoBlob.arrayBuffer()));
  await ffmpeg.writeFile('audio.wav', new Uint8Array(await wavBlob.arrayBuffer()));
  await ffmpeg.exec([
    '-i', 'video.mp4', '-i', 'audio.wav',
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k',
    '-shortest', '-movflags', '+faststart', 'out.mp4',
  ]);
  const data = await ffmpeg.readFile('out.mp4');
  try { await ffmpeg.deleteFile('video.mp4'); } catch (_) {}
  try { await ffmpeg.deleteFile('audio.wav'); } catch (_) {}
  try { await ffmpeg.deleteFile('out.mp4'); } catch (_) {}
  return new Blob([data.buffer], { type: 'video/mp4' });
}

async function encodeFullFfmpeg(canvas, project, wavBlob, onProgress) {
  onProgress?.( 0.26, 'المسار الاحتياطي: ترميز المقاطع ثم الدمج');
  const ffmpeg = await getFfmpeg(onProgress);
  const duration = totalDuration(project);
  const frames = Math.max(1, Math.round(duration * FPS));
  const segmentFrames = FPS * 3;
  const segments = Math.ceil(frames / segmentFrames);
  const list = [];

  for (let s = 0; s < segments; s++) {
    const start = s * segmentFrames;
    const end = Math.min(frames, start + segmentFrames);
    for (let i = start; i < end; i++) {
      const t = i / FPS;
      await seekSceneMedia(project, t);
      drawFrame(canvas, project, t);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
      if (!blob) throw new Error('تعذّر حفظ إطار الفيديو.');
      const name = `f${String(i - start).padStart(4, '0')}.jpg`;
      await ffmpeg.writeFile(name, new Uint8Array(await blob.arrayBuffer()));
      if (i % 3 === 0) {
        onProgress?.( 0.28 + (i / frames) * 0.5, `حفظ الإطار ${i + 1} من ${frames}`);
      }
      if (i % 2 === 0) await yieldUi();
    }
    const seg = `seg${String(s).padStart(3, '0')}.mp4`;
    await ffmpeg.exec([
      '-framerate', String(FPS),
      '-i', 'f%04d.jpg',
      '-c:v', 'libx264',
      '-pix_fmt', 'yuv420p',
      '-r', String(FPS),
      '-movflags', '+faststart',
      seg,
    ]);
    for (let i = start; i < end; i++) {
      try { await ffmpeg.deleteFile(`f${String(i - start).padStart(4, '0')}.jpg`); } catch (_) {}
    }
    list.push(`file ${seg}`);
    onProgress?.( 0.28 + (end / frames) * 0.5, `اكتمل المقطع ${s + 1} من ${segments}`);
  }

  await ffmpeg.writeFile('list.txt', new TextEncoder().encode(list.join('\n')));
  await ffmpeg.writeFile('audio.wav', new Uint8Array(await wavBlob.arrayBuffer()));
  await ffmpeg.exec([
    '-f', 'concat', '-safe', '0', '-i', 'list.txt',
    '-i', 'audio.wav',
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k',
    '-shortest', '-movflags', '+faststart', 'out.mp4',
  ]);
  const data = await ffmpeg.readFile('out.mp4');
  for (let s = 0; s < segments; s++) {
    try { await ffmpeg.deleteFile(`seg${String(s).padStart(3, '0')}.mp4`); } catch (_) {}
  }
  try { await ffmpeg.deleteFile('list.txt'); } catch (_) {}
  try { await ffmpeg.deleteFile('audio.wav'); } catch (_) {}
  try { await ffmpeg.deleteFile('out.mp4'); } catch (_) {}
  return new Blob([data.buffer], { type: 'video/mp4' });
}

async function encodeAtSize(canvas, project, audioBuffer, wavBlob, size, onProgress) {
  setRenderSize(size);
  const [width, height] = size;
  canvas.width = width;
  canvas.height = height;
  const caps = await detectExportCaps(width, height);
  if (caps.webcodecsVideo && caps.webcodecsAac) {
    onProgress?.( 0.26, `تصدير ${width}×${height}: H.264 + AAC`);
    const blob = await encodeAvAacWebCodecs(canvas, project, caps.videoCodec, audioBuffer, onProgress);
    return { blob, ext: 'mp4', method: 'webcodecs' };
  }
  if (caps.webcodecsVideo) {
    onProgress?.( 0.26, `ترميز الصورة ${width}×${height} ثم دمج AAC`);
    const videoOnly = await encodeVideoWebCodecs(canvas, project, caps.videoCodec, onProgress);
    const blob = await muxWithFfmpeg(videoOnly, wavBlob, onProgress);
    return { blob, ext: 'mp4', method: 'webcodecs+ffmpeg' };
  }
  const blob = await encodeFullFfmpeg(canvas, project, wavBlob, onProgress);
  return { blob, ext: 'mp4', method: 'ffmpeg' };
}

export async function exportProjectMp4(canvas, project, onProgress) {
  const started = Date.now();
  let lastBeat = Date.now();
  const beat = (p, msg) => {
    lastBeat = Date.now();
    report(onProgress, p, msg);
  };
  const watchdog = setInterval(() => {
    if (Date.now() - lastBeat > 90000) {
      console.warn('export watchdog: no progress');
    }
  }, 5000);

  try {
    await loadFonts();
    beat(0.01, 'تجهيز الخطوط والصوت');
    const voiced = await ensureProjectVoice(project, (p, msg) => beat(Math.min(0.2, p), msg || 'تجهيز الصوت'));
    const ready = voiced.project;
    beat(0.22, 'مزج الموسيقى والتعليق');
    const audioBuffer = await mixProjectAudio(ready, { sampleRate: 48000 });
    beat(0.24, 'تجهيز ملف الصوت');
    const wavBlob = audioBufferToWav(audioBuffer);
    const notes = [];
    if (voiced.synthesized) notes.push(`دُمج تعليق صوتي مولَّد لـ ${voiced.synthesized} مشاهد.`);
    if (voiced.failed) notes.push('تعذّر توليد بعض التعليقات؛ بقيت الموسيقى في تلك المشاهد.');
    if (voiced.fallback) notes.push('تعذّر الصوت الطبيعي في بعض المشاهد؛ استُخدم الصوت الاحتياطي.');
    if (rmsLevel(audioBuffer) < 0.0008) notes.push('المسار الصوتي شبه صامت.');

    const full = SIZES[ready.ratio] || SIZES.vertical;
    const low = FALLBACK_SIZES[ready.ratio] || FALLBACK_SIZES.vertical;
    const attempts = [full, low];
    let lastError = null;
    for (let i = 0; i < attempts.length; i++) {
      const size = attempts[i];
      try {
        if (i > 0) {
          notes.push(`تعذّر التصدير بدقة ${full[0]}×${full[1]}؛ استُخدمت ${size[0]}×${size[1]}.`);
          beat(0.25, `إعادة المحاولة بدقة ${size[0]}×${size[1]}`);
        }
        const result = await encodeAtSize(canvas, ready, audioBuffer, wavBlob, size, (p, msg) => beat(p, msg));
        if (!result.blob || result.blob.size < 1000) throw new Error('ملف التصدير فارغ.');
        beat(1, 'اكتمل التصدير');
        notes.push(`مدة التصدير ${Math.round((Date.now() - started) / 1000)} ثانية.`);
        return { ...result, notes, width: size[0], height: size[1], elapsedMs: Date.now() - started };
      } catch (err) {
        lastError = err;
        console.warn('export attempt failed', size, err);
      }
    }
    throw new Error(lastError?.message || 'تعذّر تصدير الفيديو.');
  } finally {
    clearInterval(watchdog);
    setRenderSize(null);
  }
}

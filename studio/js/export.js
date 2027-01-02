/** Offline 30fps MP4 export: WebCodecs → ffmpeg.wasm → MediaRecorder. */

import { Muxer, ArrayBufferTarget } from '../vendor/mp4-muxer.mjs';
import { FFmpeg } from '../vendor/ffmpeg/index.js';
import { drawFrame, seekSceneMedia, totalDuration, SIZES, loadFonts } from './engine.js';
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

export async function detectExportCaps() {
  const caps = {
    webcodecsVideo: false,
    webcodecsAac: false,
    videoCodec: null,
    mediaRecorder: typeof MediaRecorder !== 'undefined',
  };
  if (typeof VideoEncoder === 'undefined') return caps;
  const codecs = ['avc1.4d0028', 'avc1.420028', 'avc1.640028', 'avc1.42001f'];
  for (const codec of codecs) {
    try {
      const r = await VideoEncoder.isConfigSupported({
        codec, width: 1080, height: 1920, bitrate: 6_000_000, framerate: FPS,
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

async function encodeVideoWebCodecs(canvas, project, codec, onProgress) {
  const [width, height] = SIZES[project.ratio] || SIZES.vertical;
  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: 'avc', width: even(width), height: even(height) },
    fastStart: 'in-memory',
    firstTimestampBehavior: 'offset',
  });
  let encoderError = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (e) => { encoderError = e; },
  });
  encoder.configure({
    codec,
    width: even(width),
    height: even(height),
    bitrate: 6_000_000,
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
    if (encoder.encodeQueueSize > 8) {
      await new Promise((r) => setTimeout(r, 0));
    }
    if (i % 3 === 0) onProgress?.(i / frames * 0.72, `ترميز الإطار ${i + 1} من ${frames}`);
  }
  await encoder.flush();
  encoder.close();
  muxer.finalize();
  return new Blob([muxer.target.buffer], { type: 'video/mp4' });
}

async function encodeAvAacWebCodecs(canvas, project, codec, audioBuffer, onProgress) {
  const [width, height] = SIZES[project.ratio] || SIZES.vertical;
  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: 'avc', width: even(width), height: even(height) },
    audio: { codec: 'aac', sampleRate: audioBuffer.sampleRate, numberOfChannels: 2 },
    fastStart: 'in-memory',
    firstTimestampBehavior: 'offset',
  });
  let encoderError = null;
  const video = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (e) => { encoderError = e; },
  });
  video.configure({
    codec,
    width: even(width),
    height: even(height),
    bitrate: 6_000_000,
    framerate: FPS,
    avc: { format: 'avc' },
    colorSpace: VIDEO_COLOR,
  });
  const audio = new AudioEncoder({
    output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
    error: (e) => { encoderError = e; },
  });
  audio.configure({
    codec: 'mp4a.40.2',
    sampleRate: audioBuffer.sampleRate,
    numberOfChannels: 2,
    bitrate: 160000,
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
    video.encode(frame, { keyFrame: i % FPS === 0 });
    frame.close();
    if (i % 3 === 0) onProgress?.(i / frames * 0.7, `ترميز الإطار ${i + 1} من ${frames}`);
  }

  const hop = 1024;
  const ch0 = audioBuffer.getChannelData(0);
  const ch1 = audioBuffer.getChannelData(1);
  for (let offset = 0; offset < audioBuffer.length; offset += hop) {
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
  }

  await video.flush();
  await audio.flush();
  video.close();
  audio.close();
  muxer.finalize();
  return new Blob([muxer.target.buffer], { type: 'video/mp4' });
}

let ffmpegSingleton = null;
async function getFfmpeg(onProgress) {
  if (ffmpegSingleton?.loaded) return ffmpegSingleton;
  const ffmpeg = new FFmpeg();
  ffmpeg.on('progress', ({ progress }) => {
    onProgress?.(0.78 + Math.min(0.2, progress * 0.2), 'دمج الصوت داخل ملف MP4');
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
  onProgress?.(0.76, 'تحميل أداة الدمج الاحتياطية');
  const ffmpeg = await getFfmpeg(onProgress);
  const videoBytes = new Uint8Array(await videoBlob.arrayBuffer());
  const wavBytes = new Uint8Array(await wavBlob.arrayBuffer());
  await ffmpeg.writeFile('video.mp4', videoBytes);
  await ffmpeg.writeFile('audio.wav', wavBytes);
  await ffmpeg.exec([
    '-i', 'video.mp4',
    '-i', 'audio.wav',
    '-c:v', 'copy',
    '-c:a', 'aac',
    '-b:a', '160k',
    '-colorspace', 'bt709',
    '-color_primaries', 'bt709',
    '-color_trc', 'iec61966-2-1',
    '-color_range', 'pc',
    '-shortest',
    '-movflags', '+faststart',
    'out.mp4',
  ]);
  const data = await ffmpeg.readFile('out.mp4');
  try { await ffmpeg.deleteFile('video.mp4'); } catch (_) {}
  try { await ffmpeg.deleteFile('audio.wav'); } catch (_) {}
  try { await ffmpeg.deleteFile('out.mp4'); } catch (_) {}
  return new Blob([data.buffer], { type: 'video/mp4' });
}

async function encodeFullFfmpeg(canvas, project, wavBlob, onProgress) {
  onProgress?.(0.05, 'المسار الاحتياطي: ترميز الصور ثم FFmpeg');
  const ffmpeg = await getFfmpeg(onProgress);
  const duration = totalDuration(project);
  const frames = Math.max(1, Math.round(duration * FPS));
  for (let i = 0; i < frames; i++) {
    const t = i / FPS;
    await seekSceneMedia(project, t);
    drawFrame(canvas, project, t);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.86));
    const name = `f${String(i).padStart(5, '0')}.jpg`;
    await ffmpeg.writeFile(name, new Uint8Array(await blob.arrayBuffer()));
    if (i % 2 === 0) onProgress?.(0.08 + (i / frames) * 0.6, `حفظ الإطار ${i + 1} من ${frames}`);
  }
  await ffmpeg.writeFile('audio.wav', new Uint8Array(await wavBlob.arrayBuffer()));
  await ffmpeg.exec([
    '-framerate', String(FPS),
    '-i', 'f%05d.jpg',
    '-i', 'audio.wav',
    '-c:v', 'libx264',
    '-pix_fmt', 'yuv420p',
    '-colorspace', 'bt709',
    '-color_primaries', 'bt709',
    '-color_trc', 'iec61966-2-1',
    '-color_range', 'pc',
    '-r', String(FPS),
    '-c:a', 'aac',
    '-b:a', '160k',
    '-shortest',
    '-movflags', '+faststart',
    'out.mp4',
  ]);
  const data = await ffmpeg.readFile('out.mp4');
  for (let i = 0; i < frames; i++) {
    try { await ffmpeg.deleteFile(`f${String(i).padStart(5, '0')}.jpg`); } catch (_) {}
  }
  return new Blob([data.buffer], { type: 'video/mp4' });
}

async function encodeMediaRecorder(canvas, project, audioBuffer, onProgress) {
  onProgress?.(0.02, 'الملاذ الأخير: تسجيل حي — قد ينخفض معدل الإطارات');
  const duration = totalDuration(project);
  const stream = canvas.captureStream(FPS);
  const ctx = new AudioContext({ sampleRate: audioBuffer.sampleRate });
  const dest = ctx.createMediaStreamDestination();
  const src = ctx.createBufferSource();
  src.buffer = audioBuffer;
  src.connect(dest);
  dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
  const mime = ['video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t));
  if (!mime) throw new Error('لا يوجد مسجّل فيديو مدعوم.');
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_000_000 });
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const done = new Promise((resolve, reject) => {
    rec.onstop = resolve;
    rec.onerror = () => reject(new Error('تعذّر التسجيل الحي.'));
  });
  rec.start(200);
  src.start();
  const began = performance.now();
  await new Promise((resolve) => {
    const tick = () => {
      const t = Math.min(duration, (performance.now() - began) / 1000);
      drawFrame(canvas, project, t);
      onProgress?.(t / duration, 'تسجيل حي جارٍ — أبقِ الصفحة مفتوحة');
      if (t >= duration) resolve();
      else requestAnimationFrame(tick);
    };
    tick();
  });
  rec.stop();
  src.stop();
  await done;
  ctx.close();
  stream.getTracks().forEach((t) => t.stop());
  const type = rec.mimeType || mime;
  return { blob: new Blob(chunks, { type }), ext: type.includes('mp4') ? 'mp4' : 'webm', fallback: true };
}

export async function exportProjectMp4(canvas, project, onProgress) {
  await loadFonts();
  onProgress?.(0.01, 'تجهيز الخطوط والصوت');
  const voiced = await ensureProjectVoice(project, onProgress);
  const ready = voiced.project;
  const audioBuffer = await mixProjectAudio(ready, { sampleRate: 48000 });
  const wavBlob = audioBufferToWav(audioBuffer);
  const caps = await detectExportCaps();
  const notes = [];
  if (voiced.synthesized) notes.push(`دُمج تعليق صوتي مولَّد لـ ${voiced.synthesized} مشاهد.`);
  if (voiced.failed) notes.push('تعذّر توليد بعض التعليقات؛ بقيت الموسيقى في تلك المشاهد.');
  if (voiced.fallback) notes.push('تعذّر الصوت الطبيعي في بعض المشاهد؛ استُخدم الصوت الاحتياطي.');
  if (rmsLevel(audioBuffer) < 0.0008) notes.push('المسار الصوتي شبه صامت.');

  try {
    if (caps.webcodecsVideo && caps.webcodecsAac) {
      onProgress?.(0.04, 'تصدير WebCodecs: H.264 + AAC');
      const blob = await encodeAvAacWebCodecs(canvas, ready, caps.videoCodec, audioBuffer, onProgress);
      onProgress?.(1, 'اكتمل التصدير');
      return { blob, ext: 'mp4', method: 'webcodecs', notes };
    }
    if (caps.webcodecsVideo) {
      onProgress?.(0.04, 'ترميز الصورة H.264 ثم دمج AAC');
      const videoOnly = await encodeVideoWebCodecs(canvas, ready, caps.videoCodec, onProgress);
      const blob = await muxWithFfmpeg(videoOnly, wavBlob, onProgress);
      notes.push('رُمِّز الصوت AAC عبر المسار الاحتياطي لأن مشفّر AAC غير متاح في هذا المتصفح.');
      onProgress?.(1, 'اكتمل التصدير');
      return { blob, ext: 'mp4', method: 'webcodecs+ffmpeg', notes };
    }
    const blob = await encodeFullFfmpeg(canvas, ready, wavBlob, onProgress);
    notes.push('استُخدم FFmpeg كاملًا لعدم توفر WebCodecs.');
    onProgress?.(1, 'اكتمل التصدير');
    return { blob, ext: 'mp4', method: 'ffmpeg', notes };
  } catch (err) {
    console.warn('primary export failed', err);
    notes.push(`تعذّر المسار الأساسي: ${err.message || err}`);
    try {
      const rec = await encodeMediaRecorder(canvas, ready, audioBuffer, onProgress);
      notes.push('تنبيه: هذا تسجيل حي وليس تصديرًا إطارًا بإطار. الجودة ومعدل الإطارات قد ينخفضان.');
      return { ...rec, method: 'mediarecorder', notes };
    } catch (err2) {
      throw new Error(`${err.message || err} | ${err2.message || err2}`);
    }
  }
}

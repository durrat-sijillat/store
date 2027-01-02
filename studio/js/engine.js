/** Cinematic canvas renderer: camera, depth, grade, type, transitions. */

import { clamp } from './arabic.js';

export const SIZES = {
  vertical: [1080, 1920],
  square: [1080, 1080],
  wide: [1920, 1080],
};

export const GRADES = {
  gold: {
    name: 'ذهبي دافئ',
    bg0: '#1a1208', bg1: '#0C1E3C', bg2: '#10294E',
    cream: '#FBF8F1', gold: '#C9A24A', gold2: '#B98A2F',
    accent: '#E6C878', ink: '#FBF8F1', mute: '#d9c9a3',
    overlay: 'rgba(185,138,47,0.12)', vignette: 0.55,
  },
  navy: {
    name: 'كحلي فاخر',
    bg0: '#071226', bg1: '#0C1E3C', bg2: '#10294E',
    cream: '#FBF8F1', gold: '#C9A24A', gold2: '#B98A2F',
    accent: '#C9A24A', ink: '#FBF8F1', mute: '#c5d0e0',
    overlay: 'rgba(12,30,60,0.18)', vignette: 0.62,
  },
  teal: {
    name: 'سينمائي تيل-أورانج',
    bg0: '#062026', bg1: '#0b2c34', bg2: '#1a140c',
    cream: '#FBF8F1', gold: '#E0A15A', gold2: '#C47A3A',
    accent: '#3ec6c0', ink: '#FBF8F1', mute: '#cfe8e4',
    overlay: 'rgba(20,90,90,0.16)', vignette: 0.58,
  },
  pearl: {
    name: 'أبيض لؤلؤي',
    bg0: '#FBF8F1', bg1: '#f3ead6', bg2: '#e7dcc4',
    cream: '#0C1E3C', gold: '#B98A2F', gold2: '#8d6a22',
    accent: '#0C1E3C', ink: '#0C1E3C', mute: '#3d4a63',
    overlay: 'rgba(255,255,255,0.08)', vignette: 0.28,
  },
};

const imageCache = new Map();
const videoCache = new Map();
let logoImage = null;
let grainCanvas = null;

export function loadLogo(url) {
  return new Promise((resolve) => {
    const im = new Image();
    im.onload = () => {
      logoImage = im;
      resolve(im);
    };
    im.onerror = () => resolve(null);
    im.src = url;
  });
}

export async function loadFonts() {
  const faces = [
    '700 72px Amiri',
    '400 48px Amiri',
    '700 64px "El Messiri"',
    '600 48px "El Messiri"',
    '700 56px "Reem Kufi"',
    '500 40px Tajawal',
    '700 40px Tajawal',
    '600 42px "Noto Naskh Arabic"',
  ];
  await Promise.all(faces.map((f) => document.fonts.load(f).catch(() => {})));
  await document.fonts.ready;
}

function getImage(url) {
  if (!url) return null;
  if (!imageCache.has(url)) {
    const im = new Image();
    im.src = url;
    imageCache.set(url, im);
  }
  return imageCache.get(url);
}

function getVideo(url) {
  if (!url) return null;
  if (!videoCache.has(url)) {
    const v = document.createElement('video');
    v.src = url;
    v.muted = true;
    v.playsInline = true;
    v.preload = 'auto';
    v.crossOrigin = 'anonymous';
    videoCache.set(url, v);
  }
  return videoCache.get(url);
}

export function sceneAt(project, t) {
  let s = 0;
  const scenes = project.scenes;
  for (let i = 0; i < scenes.length; i++) {
    const x = scenes[i];
    if (t < s + x.duration || i === scenes.length - 1) {
      return { i, scene: x, elapsed: clamp(t - s, 0, x.duration), begin: s };
    }
    s += x.duration;
  }
  return { i: 0, scene: scenes[0], elapsed: 0, begin: 0 };
}

export function totalDuration(project) {
  return project.scenes.reduce((s, x) => s + Number(x.duration || 0), 0);
}

function ease(t) {
  return t * t * (3 - 2 * t);
}

function hash(n) {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
}

function cameraTransform(kind, p, w, h) {
  const e = ease(p);
  if (kind === 'pull-out') return { z: 1.18 - 0.16 * e, x: 0, y: 8 * e, r: 0 };
  if (kind === 'pan') return { z: 1.12, x: (e - 0.5) * w * 0.06, y: 0, r: 0 };
  if (kind === 'orbit') return { z: 1.1 + 0.04 * Math.sin(e * Math.PI), x: Math.sin(e * Math.PI) * w * 0.035, y: Math.cos(e * Math.PI) * 10, r: (e - 0.5) * 0.03 };
  return { z: 1.02 + 0.16 * e, x: 0, y: -10 * e, r: 0 }; // push-in
}

function drawCover(ctx, media, x, y, w, h, zoom, ox, oy) {
  const mw = media.videoWidth || media.naturalWidth || media.width;
  const mh = media.videoHeight || media.naturalHeight || media.height;
  if (!mw || !mh) return;
  const scale = Math.max(w / mw, h / mh) * zoom;
  const dw = mw * scale;
  const dh = mh * scale;
  ctx.drawImage(media, x + (w - dw) / 2 + ox, y + (h - dh) / 2 + oy, dw, dh);
}

function geometricPattern(ctx, w, h, color, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.2;
  const step = Math.min(w, h) / 9;
  for (let y = -step; y < h + step; y += step) {
    for (let x = -step; x < w + step; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, y + step / 2);
      ctx.lineTo(x + step / 2, y);
      ctx.lineTo(x + step, y + step / 2);
      ctx.lineTo(x + step / 2, y + step);
      ctx.closePath();
      ctx.stroke();
    }
  }
  ctx.restore();
}

function bokeh(ctx, w, h, t, gold) {
  ctx.save();
  for (let i = 0; i < 18; i++) {
    const px = hash(i + 2) * w;
    const py = ((hash(i + 9) * h) + t * (12 + i)) % (h + 80) - 40;
    const r = 8 + hash(i + 4) * 28;
    const g = ctx.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, gold + '55');
    g.addColorStop(1, gold + '00');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function lightLeak(ctx, w, h, t, strength) {
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const x = w * (0.15 + 0.7 * ((Math.sin(t * 0.35) + 1) / 2));
  const g = ctx.createRadialGradient(x, h * 0.2, 10, x, h * 0.25, w * 0.55);
  g.addColorStop(0, `rgba(255, 210, 120, ${0.28 * strength})`);
  g.addColorStop(0.45, `rgba(255, 140, 60, ${0.1 * strength})`);
  g.addColorStop(1, 'rgba(255,140,60,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function flare(ctx, w, h, t) {
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const x = w * 0.72;
  const y = h * 0.18 + Math.sin(t * 0.4) * 12;
  const g = ctx.createRadialGradient(x, y, 2, x, y, 90);
  g.addColorStop(0, 'rgba(255,244,210,0.55)');
  g.addColorStop(1, 'rgba(255,244,210,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, 90, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function vignette(ctx, w, h, amount) {
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.72);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(0,0,0,${amount})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function grain(ctx, w, h, frame) {
  if (!grainCanvas) {
    grainCanvas = document.createElement('canvas');
    grainCanvas.width = 160;
    grainCanvas.height = 160;
  }
  const g = grainCanvas.getContext('2d');
  const img = g.createImageData(160, 160);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = hash(frame * 13 + i) * 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = n;
    img.data[i + 3] = 28;
  }
  g.putImageData(img, 0, 0);
  ctx.save();
  ctx.globalAlpha = 0.18;
  ctx.drawImage(grainCanvas, 0, 0, w, h);
  ctx.restore();
}

function wrapLines(ctx, text, width) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > width && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

function drawGoldText(ctx, text, x, y, size, shimmer) {
  ctx.save();
  ctx.font = `700 ${size}px Amiri, "Noto Naskh Arabic", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.direction = 'rtl';
  const safeX = Number.isFinite(x) ? x : 0;
  const safeY = Number.isFinite(y) ? y : 0;
  const phase = Number.isFinite(shimmer) ? shimmer : 0;
  const grad = ctx.createLinearGradient(safeX - 200, safeY, safeX + 200, safeY);
  const shift = clamp((Math.sin(phase) + 1) / 2, 0.08, 0.92);
  grad.addColorStop(0, '#8d6a22');
  grad.addColorStop(shift, '#F3E3B0');
  grad.addColorStop(1, '#C9A24A');
  ctx.fillStyle = grad;
  ctx.shadowColor = 'rgba(201,162,74,0.45)';
  ctx.shadowBlur = 18;
  ctx.fillText(text, safeX, safeY);
  ctx.restore();
}

function drawBody(ctx, text, x, y, width, size, color, maxLines = 3) {
  ctx.save();
  ctx.font = `600 ${size}px "El Messiri", Tajawal, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.direction = 'rtl';
  ctx.fillStyle = color;
  const lines = wrapLines(ctx, text, width).slice(0, maxLines);
  lines.forEach((ln, i) => ctx.fillText(ln, x, y + i * size * 1.45, width));
  ctx.restore();
  return lines.length * size * 1.45;
}

function drawWordsReveal(ctx, text, x, y, width, size, color, progress) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  if (!words.length) return;
  ctx.save();
  ctx.font = `700 ${size}px Amiri, "Noto Naskh Arabic", serif`;
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const shown = Math.max(1, Math.ceil(words.length * clamp(progress * 1.35, 0, 1)));
  const visible = words.slice(0, shown).join(' ');
  ctx.fillStyle = color;
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 12;
  const lines = wrapLines(ctx, visible, width);
  lines.forEach((ln, i) => ctx.fillText(ln, x, y + i * size * 1.25));
  ctx.restore();
}

function drawMaskReveal(ctx, text, x, y, width, size, color, progress) {
  ctx.save();
  ctx.beginPath();
  const h = size * 2.4;
  ctx.rect(x - width / 2, y - h / 2, width * ease(clamp(progress * 1.2, 0, 1)), h);
  ctx.clip();
  drawGoldText(ctx, text, x, y, size, progress * 6);
  ctx.restore();
}

function phoneMockup(ctx, media, cx, cy, scale) {
  const w = 280 * scale;
  const h = 560 * scale;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 40;
  roundRect(ctx, -w / 2, -h / 2, w, h, 36 * scale, '#0b1220');
  ctx.shadowBlur = 0;
  roundRect(ctx, -w / 2 + 10 * scale, -h / 2 + 18 * scale, w - 20 * scale, h - 36 * scale, 24 * scale, '#111827');
  if (media && (media.naturalWidth || media.videoWidth)) {
    ctx.save();
    roundClip(ctx, -w / 2 + 10 * scale, -h / 2 + 18 * scale, w - 20 * scale, h - 36 * scale, 24 * scale);
    drawCover(ctx, media, -w / 2 + 10 * scale, -h / 2 + 18 * scale, w - 20 * scale, h - 36 * scale, 1.02, 0, 0);
    ctx.restore();
  }
  ctx.fillStyle = '#1f2937';
  roundRect(ctx, -28 * scale, -h / 2 + 8 * scale, 56 * scale, 8 * scale, 4, '#1f2937');
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r, fill) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

function roundClip(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.clip();
}

function drawEndCard(ctx, w, h, grade, t, project) {
  ctx.fillStyle = grade.bg1;
  ctx.fillRect(0, 0, w, h);
  geometricPattern(ctx, w, h, grade.gold, 0.12);
  const logo = (project.logo && getImage(project.logo)) || logoImage;
  const size = Math.min(w, h) * 0.34;
  if (logo && logo.complete && logo.naturalWidth) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(w / 2, h * 0.38, size / 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(logo, w / 2 - size / 2, h * 0.38 - size / 2, size, size);
    ctx.restore();
  }
  drawGoldText(ctx, 'دُرّة السجلات', w / 2, h * 0.62, Math.min(w, h) * 0.07, t);
  ctx.save();
  ctx.direction = 'ltr';
  ctx.font = `500 ${Math.min(w, h) * 0.032}px Tajawal, sans-serif`;
  ctx.fillStyle = grade.mute;
  ctx.textAlign = 'center';
  ctx.fillText('durrat-sijillat.com', w / 2, h * 0.69);
  ctx.restore();
}

function drawSceneContent(ctx, project, scene, elapsed, grade, w, h) {
  const p = scene.duration ? elapsed / scene.duration : 0;
  const cam = cameraTransform(scene.camera || 'push-in', p, w, h);
  const vertical = h > w;

  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, grade.bg0);
  bg.addColorStop(0.55, grade.bg1);
  bg.addColorStop(1, grade.bg2);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Depth layers with parallax
  ctx.save();
  ctx.translate(w / 2 + cam.x * 0.35, h / 2 + cam.y * 0.35);
  ctx.rotate(cam.r * 0.4);
  ctx.scale(cam.z * 0.98, cam.z * 0.98);
  ctx.translate(-w / 2, -h / 2);
  geometricPattern(ctx, w, h, grade.gold, grade === GRADES.pearl ? 0.16 : 0.1);
  ctx.restore();

  const mediaUrl = scene.video || scene.image;
  let media = null;
  if (scene.video) media = getVideo(scene.video);
  else if (scene.image) media = getImage(scene.image);

  ctx.save();
  ctx.translate(w / 2 + cam.x, h / 2 + cam.y);
  ctx.rotate(cam.r);
  ctx.scale(cam.z, cam.z);
  ctx.translate(-w / 2, -h / 2);

  if (scene.visual === 'endcard') {
    drawEndCard(ctx, w, h, grade, elapsed, project);
  } else if (scene.visual === 'phone') {
    phoneMockup(ctx, media && (media.complete || media.readyState >= 2) ? media : null, w / 2, h * (vertical ? 0.46 : 0.5), Math.min(w, h) / 720);
  } else if (media && ((media.naturalWidth && media.complete) || media.videoWidth)) {
    ctx.save();
    ctx.filter = 'blur(0.2px)';
    drawCover(ctx, media, 0, 0, w, h, 1.08, cam.x * 0.4, cam.y * 0.4);
    ctx.restore();
    ctx.fillStyle = 'rgba(8,14,28,0.38)';
    ctx.fillRect(0, 0, w, h);
  } else {
    const logo = (project.logo && getImage(project.logo)) || logoImage;
    ctx.save();
    ctx.translate(w / 2, h * 0.46);
    ctx.rotate(cam.r * 0.6);
    // Back depth plate
    ctx.globalAlpha = 0.35;
    roundRect(ctx, -w * 0.30, -h * 0.13, w * 0.60, h * 0.26, 32, grade.bg2);
    ctx.globalAlpha = 1;
    // Mid gold frame
    ctx.strokeStyle = grade.gold;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-w * 0.27, -h * 0.115, w * 0.54, h * 0.23, 28);
    ctx.stroke();
    roundRect(ctx, -w * 0.255, -h * 0.10, w * 0.51, h * 0.20, 24, 'rgba(12,30,60,0.72)');
    if (logo && logo.complete && logo.naturalWidth) {
      const s = Math.min(w, h) * 0.22;
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, s / 2, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(logo, -s / 2, -s / 2, s, s);
      ctx.restore();
    } else {
      ctx.fillStyle = grade.gold;
      ctx.beginPath();
      ctx.moveTo(0, -46);
      ctx.lineTo(46, 0);
      ctx.lineTo(0, 46);
      ctx.lineTo(-46, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();

  // Soft edge DOF: blur a copy, keep the centre sharp.
  const sharp = scratchSafe(ctx.canvas);
  ctx.save();
  ctx.filter = 'blur(12px)';
  ctx.globalAlpha = 0.22;
  ctx.drawImage(sharp, 0, 0);
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(w / 2, h * 0.46, w * 0.36, h * 0.24, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(sharp, 0, 0);
  ctx.restore();

  bokeh(ctx, w, h, elapsed, grade.gold);
  lightLeak(ctx, w, h, elapsed + scene.duration, 1);
  flare(ctx, w, h, elapsed);

  if (scene.visual !== 'endcard') {
    const titleSize = Math.min(w, h) * (vertical ? 0.072 : 0.06);
    const bodySize = Math.min(w, h) * (vertical ? 0.042 : 0.034);
    const titleY = vertical ? h * 0.18 : h * 0.2;
    const reveal = clamp(elapsed / 1.15, 0, 1);
    if (scene.textAnim === 'shimmer') drawGoldText(ctx, scene.title, w / 2, titleY, titleSize, elapsed * 2.2);
    else if (scene.textAnim === 'mask') drawMaskReveal(ctx, scene.title, w / 2, titleY, w * 0.84, titleSize, reveal);
    else drawWordsReveal(ctx, scene.title, w / 2, titleY, w * 0.84, titleSize, grade.ink, reveal);

    const bodyY = vertical ? h * 0.74 : h * 0.76;
    ctx.save();
    ctx.globalAlpha = clamp((elapsed - 0.35) / 0.6, 0, 1);
    drawBody(ctx, scene.text, w / 2, bodyY, w * 0.82, bodySize, grade.cream === '#FBF8F1' ? '#FBF8F1' : grade.ink, vertical ? 3 : 2);
    ctx.restore();
  }

  ctx.fillStyle = grade.overlay;
  ctx.fillRect(0, 0, w, h);
}

function applyTransition(ctx, prevCanvas, nextDrawn, kind, t, w, h) {
  // nextDrawn already on ctx. Mix with previous snapshot.
  const p = ease(clamp(t, 0, 1));
  if (kind === 'dissolve') {
    ctx.save();
    ctx.globalAlpha = 1 - p;
    ctx.drawImage(prevCanvas, 0, 0);
    ctx.restore();
    return;
  }
  if (kind === 'leak') {
    ctx.save();
    ctx.globalAlpha = 1 - p;
    ctx.drawImage(prevCanvas, 0, 0);
    ctx.restore();
    lightLeak(ctx, w, h, p * 4, 1.6 * (1 - Math.abs(p - 0.5) * 2));
    return;
  }
  if (kind === 'zoomblur') {
    ctx.save();
    ctx.globalAlpha = 1 - p;
    ctx.translate(w / 2, h / 2);
    ctx.scale(1 + 0.18 * p, 1 + 0.18 * p);
    ctx.filter = `blur(${10 * p}px)`;
    ctx.drawImage(prevCanvas, -w / 2, -h / 2);
    ctx.restore();
    return;
  }
  if (kind === 'shimmer') {
    ctx.save();
    ctx.globalAlpha = 1 - p;
    ctx.drawImage(prevCanvas, 0, 0);
    ctx.restore();
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const x = -w + p * w * 2;
    const g = ctx.createLinearGradient(x, 0, x + w * 0.35, 0);
    g.addColorStop(0, 'rgba(201,162,74,0)');
    g.addColorStop(0.5, 'rgba(243,227,176,0.55)');
    g.addColorStop(1, 'rgba(201,162,74,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    return;
  }
  // slide with motion blur
  ctx.save();
  ctx.globalAlpha = 1 - p;
  ctx.filter = `blur(${8 * p}px)`;
  ctx.drawImage(prevCanvas, -w * 0.12 * p, 0);
  ctx.restore();
}

const scratch = document.createElement('canvas');
const prevScratch = document.createElement('canvas');
const sharpScratch = document.createElement('canvas');
function scratchSafe(source) {
  sharpScratch.width = source.width;
  sharpScratch.height = source.height;
  sharpScratch.getContext('2d').drawImage(source, 0, 0);
  return sharpScratch;
}

export function drawFrame(canvas, project, time, { preview = false } = {}) {
  const [w, h] = SIZES[project.ratio] || SIZES.vertical;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext('2d');
  const grade = GRADES[project.grade] || GRADES.gold;
  const { i, scene, elapsed, begin } = sceneAt(project, time);
  const transDur = 0.55;
  const inTransition = i > 0 && elapsed < transDur;

  scratch.width = w;
  scratch.height = h;
  const sctx = scratch.getContext('2d');
  drawSceneContent(sctx, project, scene, elapsed, grade, w, h);

  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(scratch, 0, 0);

  if (inTransition) {
    prevScratch.width = w;
    prevScratch.height = h;
    const pctx = prevScratch.getContext('2d');
    const prev = project.scenes[i - 1];
    drawSceneContent(pctx, project, prev, prev.duration, grade, w, h);
    applyTransition(ctx, prevScratch, true, scene.transition || 'dissolve', elapsed / transDur, w, h);
  }

  vignette(ctx, w, h, grade.vignette);
  grain(ctx, w, h, Math.floor(time * 30));

  if (project.letterbox) {
    const bar = Math.round(h * (h > w ? 0.07 : 0.09));
    ctx.fillStyle = '#05070d';
    ctx.fillRect(0, 0, w, bar);
    ctx.fillRect(0, h - bar, w, bar);
  }

  if (preview) {
    // preview-only safe; export stays clean
  }
}

export async function seekSceneMedia(project, time) {
  const { scene, elapsed } = sceneAt(project, time);
  if (scene.video) {
    const v = getVideo(scene.video);
    if (v && v.readyState < 2) {
      await new Promise((resolve) => {
        v.onloadeddata = resolve;
        setTimeout(resolve, 800);
      });
    }
    if (v && Number.isFinite(v.duration) && v.duration > 0) {
      const target = elapsed % v.duration;
      if (Math.abs(v.currentTime - target) > 0.04) {
        await new Promise((resolve) => {
          const done = () => {
            v.removeEventListener('seeked', done);
            resolve();
          };
          v.addEventListener('seeked', done);
          v.currentTime = target;
          setTimeout(done, 250);
        });
      }
    }
  }
  if (scene.image) {
    const im = getImage(scene.image);
    if (im && !im.complete) {
      await new Promise((resolve) => {
        im.onload = resolve;
        im.onerror = resolve;
      });
    }
  }
}

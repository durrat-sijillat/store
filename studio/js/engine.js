/** Luxury cinematic canvas renderer. */

import { clamp } from './arabic.js';

export const SIZES = {
  vertical: [1080, 1920],
  square: [1080, 1080],
  wide: [1920, 1080],
};

export const FALLBACK_SIZES = {
  vertical: [720, 1280],
  square: [720, 720],
  wide: [1280, 720],
};

let renderSize = null;

export function setRenderSize(size) {
  renderSize = Array.isArray(size) && size.length === 2 ? size : null;
}

export function frameSize(project) {
  if (renderSize) return renderSize;
  return SIZES[project?.ratio] || SIZES.vertical;
}

export const GRADES = {
  gold: {
    name: 'ذهبي دافئ',
    bg0: '#030712', bg1: '#071428', bg2: '#0B2244',
    cream: '#FFF8EA', gold: '#F0C75E', gold2: '#D4A017',
    ink: '#FFF8EA', mute: '#F3E2B0', overlay: 'rgba(0,0,0,0)', vignette: 0.26,
  },
  navy: {
    name: 'كحلي فاخر',
    bg0: '#02060F', bg1: '#071428', bg2: '#0C2348',
    cream: '#FFF8EA', gold: '#F0C75E', gold2: '#D4A017',
    ink: '#FFF8EA', mute: '#E4ECF6', overlay: 'rgba(0,0,0,0)', vignette: 0.28,
  },
  teal: {
    name: 'سينمائي تيل-أورانج',
    bg0: '#031418', bg1: '#07262C', bg2: '#1A120C',
    cream: '#FFF8EA', gold: '#F0B45A', gold2: '#D4893A',
    ink: '#FFF8EA', mute: '#E7F4F2', overlay: 'rgba(0,0,0,0)', vignette: 0.26,
  },
  pearl: {
    name: 'أبيض لؤلؤي',
    bg0: '#FFFDF8', bg1: '#F7EEDC', bg2: '#EFE2C8',
    cream: '#0A1730', gold: '#C4922A', gold2: '#8F6818',
    ink: '#0A1730', mute: '#2C3A55', overlay: 'rgba(255,255,255,0.02)', vignette: 0.12,
  },
};

const imageCache = new Map();
const videoCache = new Map();
let logoImage = null;
let grainCanvas = null;

export function loadLogo(url) {
  return loadImage(url).then((im) => { logoImage = im; return im; });
}

export function loadImage(url) {
  return new Promise((resolve) => {
    if (!url) return resolve(null);
    const cached = imageCache.get(url);
    if (cached && cached.complete) return resolve(cached);
    const im = cached || new Image();
    im.onload = () => resolve(im);
    im.onerror = () => resolve(null);
    if (!cached) {
      im.src = url;
      imageCache.set(url, im);
    }
  });
}

export async function loadFonts() {
  const faces = [
    '700 180px Amiri', '700 96px Amiri', '400 64px Amiri',
    '700 72px "El Messiri"', '600 56px "El Messiri"',
    '700 64px "Reem Kufi"', '700 48px Tajawal', '600 48px "Noto Naskh Arabic"',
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

function ease(t) { return t * t * (3 - 2 * t); }
function hash(n) {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
}

function cameraTransform(kind, p, w, h) {
  const e = ease(p);
  if (kind === 'pull-out') return { z: 1.3 - 0.24 * e, x: 6 * e, y: 26 * e, r: -0.012 * e };
  if (kind === 'pan') return { z: 1.18, x: (e - 0.5) * w * 0.15, y: Math.sin(e * Math.PI) * 22, r: (e - 0.5) * 0.018 };
  if (kind === 'orbit') {
    return {
      z: 1.12 + 0.12 * Math.sin(e * Math.PI),
      x: Math.sin(e * Math.PI) * w * 0.09,
      y: Math.cos(e * Math.PI * 0.8) * 32,
      r: (e - 0.5) * 0.055,
    };
  }
  return { z: 1.0 + 0.24 * e, x: -8 * e, y: -30 * e, r: 0.01 * e };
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

function arabesque(ctx, w, h, color, alpha, t) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.4;
  const step = Math.min(w, h) / 7;
  const drift = Math.sin(t * 0.25) * 8;
  for (let y = -step; y < h + step; y += step) {
    for (let x = -step; x < w + step; x += step) {
      const cx = x + step / 2 + drift;
      const cy = y + step / 2;
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (Math.PI / 4) * k;
        const r = k % 2 ? step * 0.18 : step * 0.34;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }
  ctx.restore();
}

function particles(ctx, w, h, t, gold, depth, ox = 0, oy = 0) {
  ctx.save();
  const n = depth === 'far' ? 26 : 16;
  for (let i = 0; i < n; i++) {
    const px = hash(i + 3 + depth.length) * w + ox;
    const py = ((hash(i + 11) * h + t * (depth === 'far' ? 10 : 26)) % (h + 60) - 30) + oy;
    const r = (depth === 'far' ? 3 : 8) + hash(i + 5) * (depth === 'far' ? 7 : 18);
    const g = ctx.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, gold + (depth === 'far' ? '66' : '99'));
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
  const x = w * (0.12 + 0.18 * ((Math.sin(t * 0.35) + 1) / 2));
  const g = ctx.createRadialGradient(x, h * 0.08, 8, x, h * 0.1, w * 0.38);
  g.addColorStop(0, `rgba(255, 214, 130, ${0.08 * strength})`);
  g.addColorStop(1, 'rgba(255,140,60,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function vignette(ctx, w, h, amount) {
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.28, w / 2, h / 2, Math.max(w, h) * 0.74);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(0,0,0,${amount})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

const grainCache = [];

function grain(ctx, w, h, frame) {
  if (!grainCanvas) {
    grainCanvas = document.createElement('canvas');
    grainCanvas.width = 160;
    grainCanvas.height = 160;
  }
  const slot = Math.abs(frame) % 8;
  if (!grainCache[slot]) {
    const tile = document.createElement('canvas');
    tile.width = 160;
    tile.height = 160;
    const g = tile.getContext('2d');
    const img = g.createImageData(160, 160);
    for (let i = 0; i < img.data.length; i += 4) {
      const n = hash(slot * 97 + i) * 255;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = n;
      img.data[i + 3] = 10;
    }
    g.putImageData(img, 0, 0);
    grainCache[slot] = tile;
  }
  ctx.save();
  ctx.globalAlpha = 0.045;
  ctx.drawImage(grainCache[slot], 0, 0, w, h);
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

function roundRect(ctx, x, y, w, h, r, fill) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

function drawGoldText(ctx, text, x, y, size, shimmer) {
  ctx.save();
  ctx.font = `700 ${size}px Amiri, "Noto Naskh Arabic", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.direction = 'rtl';
  const phase = Number.isFinite(shimmer) ? shimmer : 0;
  const grad = ctx.createLinearGradient(x - size * 2, y, x + size * 2, y);
  const shift = clamp((Math.sin(phase) + 1) / 2, 0.08, 0.92);
  grad.addColorStop(0, '#B8860B');
  grad.addColorStop(Math.max(0.02, shift - 0.12), '#F6D56A');
  grad.addColorStop(shift, '#FFF4C4');
  grad.addColorStop(Math.min(0.98, shift + 0.14), '#E8B93A');
  grad.addColorStop(1, '#C8961E');
  ctx.fillStyle = grad;
  ctx.shadowColor = 'rgba(232,185,58,0.35)';
  ctx.shadowBlur = 8;
  ctx.fillText(text, x, y);
  ctx.restore();
}

const glyphScratch = document.createElement('canvas');

/** Highlight only the filled glyph pixels. Never paints a bar on the background. */
function drawGlyphShimmer(ctx, paintMask, x, y, width, height, shimmer) {
  const canvas = ctx.canvas;
  if (glyphScratch.width !== canvas.width || glyphScratch.height !== canvas.height) {
    glyphScratch.width = canvas.width;
    glyphScratch.height = canvas.height;
  }
  const g = glyphScratch.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, glyphScratch.width, glyphScratch.height);
  g.save();
  paintMask(g);
  g.restore();
  g.globalCompositeOperation = 'source-in';
  const phase = Number.isFinite(shimmer) ? shimmer : 0;
  const sweep = ((phase * 0.28) % 1.15) - 0.08;
  const gx = x - width / 2 + sweep * width;
  const band = g.createLinearGradient(gx - 26, y, gx + 26, y);
  band.addColorStop(0, 'rgba(255, 244, 214, 0)');
  band.addColorStop(0.5, 'rgba(255, 248, 230, 0.42)');
  band.addColorStop(1, 'rgba(255, 244, 214, 0)');
  g.fillStyle = band;
  g.fillRect(x - width / 2 - 8, y - height / 2, width + 16, height);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(glyphScratch, 0, 0);
  ctx.restore();
}

function paintHeadlineMask(ctx, lines, x, top, lineH, size) {
  ctx.font = `700 ${size}px Amiri, "Noto Naskh Arabic", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.direction = 'rtl';
  ctx.fillStyle = '#fff';
  lines.forEach((ln, i) => ctx.fillText(ln, x, top + i * lineH));
}

/** Reveal whole Arabic words from the right. Never clips a shaped letter. */
function drawWordReveal(ctx, text, x, y, width, size, progress, shimmer) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  if (!words.length) return;
  const count = progress <= 0 ? 1 : Math.min(words.length, Math.ceil(progress * words.length));
  const visible = words.slice(0, count).join(' ');
  ctx.save();
  ctx.font = `700 ${size}px Amiri, "Noto Naskh Arabic", serif`;
  const lines = wrapLines(ctx, visible, width);
  const lineH = size * 1.18;
  const top = y - ((lines.length - 1) * lineH) / 2;
  lines.forEach((ln, i) => drawGoldText(ctx, ln, x, top + i * lineH, size, shimmer));
  ctx.restore();
  const maskH = Math.max(size * 1.35, lines.length * lineH + size * 0.35);
  drawGlyphShimmer(
    ctx,
    (g) => paintHeadlineMask(g, lines, x, top, lineH, size),
    x,
    y,
    width,
    maskH,
    shimmer
  );
}

function drawCaption(ctx, text, w, h, grade, alpha) {
  if (!text || alpha <= 0.01) return;
  const size = Math.round(h * 0.046);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `700 ${size}px "El Messiri", Tajawal, sans-serif`;
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const lines = wrapLines(ctx, text, w * 0.82).slice(0, 2);
  const boxH = lines.length * size * 1.35 + size * 0.7;
  const boxW = w * 0.86;
  const boxY = h * 0.78;
  roundRect(ctx, (w - boxW) / 2, boxY, boxW, boxH, 28, 'rgba(6,12,24,0.62)');
  ctx.fillStyle = '#FBF8F1';
  lines.forEach((ln, i) => ctx.fillText(ln, w / 2, boxY + size * 0.85 + i * size * 1.35));
  ctx.restore();
}

function strokeIcon(ctx, motif, s, gold, t) {
  ctx.save();
  ctx.strokeStyle = gold;
  ctx.fillStyle = gold;
  ctx.lineWidth = Math.max(3, s * 0.035);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const p = ease(clamp(t / 1.1, 0, 1));
  ctx.globalAlpha = 0.35 + 0.65 * p;
  if (motif === 'check') {
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-s * 0.18, 0.02 * s);
    ctx.lineTo(-s * 0.04, s * 0.16);
    ctx.lineTo(s * 0.22, -s * 0.16);
    ctx.stroke();
  } else if (motif === 'chart') {
    ctx.strokeRect(-s * 0.38, -s * 0.32, s * 0.76, s * 0.64);
    [[-0.22, 0.12], [-0.04, -0.02], [0.16, -0.2]].forEach(([x, y], i) => {
      const bh = s * (0.18 + i * 0.12) * p;
      ctx.fillRect(x * s, s * 0.28 - bh, s * 0.12, bh);
    });
  } else if (motif === 'clock') {
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -s * 0.22);
    ctx.moveTo(0, 0);
    ctx.lineTo(s * 0.16, s * 0.08);
    ctx.stroke();
  } else if (motif === 'gift') {
    ctx.strokeRect(-s * 0.32, -s * 0.08, s * 0.64, s * 0.4);
    ctx.strokeRect(-s * 0.36, -s * 0.22, s * 0.72, s * 0.16);
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.22);
    ctx.lineTo(0, s * 0.32);
    ctx.stroke();
  } else if (motif === 'book') {
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.28);
    ctx.quadraticCurveTo(-s * 0.34, -s * 0.18, -s * 0.34, s * 0.28);
    ctx.quadraticCurveTo(-s * 0.1, s * 0.18, 0, s * 0.3);
    ctx.quadraticCurveTo(s * 0.1, s * 0.18, s * 0.34, s * 0.28);
    ctx.quadraticCurveTo(s * 0.34, -s * 0.18, 0, -s * 0.28);
    ctx.stroke();
  } else if (motif === 'quote') {
    ctx.font = `700 ${s * 0.7}px Amiri, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('❝', 0, 0);
  } else if (motif === 'star') {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 4;
      const r = i % 2 ? s * 0.16 : s * 0.4;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
  } else {
    // documents
    for (let i = 0; i < 3; i++) {
      ctx.save();
      ctx.translate((i - 1) * s * 0.08, (i - 1) * s * 0.06);
      ctx.strokeRect(-s * 0.22, -s * 0.3, s * 0.44, s * 0.58);
      ctx.beginPath();
      ctx.moveTo(-s * 0.12, -s * 0.12);
      ctx.lineTo(s * 0.12, -s * 0.12);
      ctx.moveTo(-s * 0.12, 0);
      ctx.lineTo(s * 0.08, 0);
      ctx.stroke();
      ctx.restore();
    }
  }
  ctx.restore();
}

function glassCard(ctx, x, y, w, h) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 30;
  roundRect(ctx, x, y, w, h, 32, 'rgba(4, 12, 28, 0.94)');
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(240,199,94,0.88)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 32);
  ctx.stroke();
  ctx.restore();
}

function easedSine(t) {
  const s = Math.sin(t);
  return Math.sign(s) * ease(Math.abs(s));
}

function withCardTilt(ctx, cx, cy, elapsed, tilt, draw) {
  const wave = easedSine(elapsed * 0.72);
  const yaw = wave * tilt;
  const pitch = easedSine(elapsed * 0.72 + 0.9) * tilt * 0.38;
  const floatY = easedSine(elapsed * 0.64) * 7.5;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(cx, cy + floatY);
  ctx.transform(1, pitch, yaw, 1 - Math.abs(yaw) * 0.1, 0, 0);
  ctx.translate(-cx, -cy);
  draw();
  ctx.restore();
}

function cardLightSweep(ctx, x, y, w, h, t) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 32);
  ctx.clip();
  const p = ((t * 0.38) % 1.35) - 0.18;
  const gx = x + p * w;
  const g = ctx.createLinearGradient(gx - 50, y, gx + 90, y + h);
  g.addColorStop(0, 'rgba(255,236,190,0)');
  g.addColorStop(0.48, 'rgba(255,244,214,0.2)');
  g.addColorStop(1, 'rgba(255,236,190,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

function drawCounter(ctx, scene, w, h, grade, elapsed) {
  const target = Number(scene.counterTo ?? 3);
  const p = ease(clamp(elapsed / Math.max(0.8, scene.duration * 0.55), 0, 1));
  const value = Math.round(target * p);
  const size = h * 0.22;
  drawGoldText(ctx, String(value), w / 2, h * 0.48, size, elapsed * 2);
  if (scene.counterLabel) {
    ctx.save();
    ctx.font = `600 ${h * 0.036}px "El Messiri", sans-serif`;
    ctx.fillStyle = grade.mute;
    ctx.textAlign = 'center';
    ctx.direction = 'rtl';
    ctx.fillText(scene.counterLabel, w / 2, h * 0.62);
    ctx.restore();
  }
}

function drawEndCard(ctx, w, h, grade, t, project) {
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, grade.bg0);
  bg.addColorStop(1, grade.bg1);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  arabesque(ctx, w, h, grade.gold, 0.16, t);
  particles(ctx, w, h, t, grade.gold, 'far');
  const logo = (project.logo && getImage(project.logo)) || logoImage;
  const size = Math.min(w, h) * 0.42;
  const pulse = 1 + Math.sin(t * 1.4) * 0.015;
  if (logo && logo.complete && logo.naturalWidth) {
    ctx.save();
    ctx.translate(w / 2, h * 0.36);
    ctx.scale(pulse, pulse);
    ctx.beginPath();
    ctx.arc(0, 0, size / 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(logo, -size / 2, -size / 2, size, size);
    ctx.restore();
  }
  ctx.strokeStyle = grade.gold;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w * 0.28, h * 0.58);
  ctx.lineTo(w * 0.72, h * 0.58);
  ctx.stroke();
  drawGoldText(ctx, 'دُرّة السجلات', w / 2, h * 0.66, Math.min(w, h) * 0.078, t);
  ctx.save();
  ctx.direction = 'ltr';
  ctx.font = `600 ${Math.min(w, h) * 0.034}px Tajawal, sans-serif`;
  ctx.fillStyle = grade.mute;
  ctx.textAlign = 'center';
  ctx.fillText('durrat-sijillat.com', w / 2, h * 0.73);
  ctx.restore();
}

function drawSceneContent(ctx, project, scene, elapsed, grade, w, h, { captions = true } = {}) {
  const p = scene.duration ? elapsed / scene.duration : 0;
  const cam = cameraTransform(scene.camera || 'push-in', p, w, h);
  const vertical = h >= w;
  const layout = scene.layout || (scene.visual === 'endcard' ? 'endcard' : scene.visual === 'phone' ? 'phone' : 'hero');

  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, grade.bg0);
  bg.addColorStop(0.55, grade.bg1);
  bg.addColorStop(1, grade.bg2);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const media = scene.video ? getVideo(scene.video) : getImage(scene.image);
  const mediaReady = media && ((media.naturalWidth && media.complete) || media.videoWidth);

  ctx.save();
  ctx.translate(w / 2 + cam.x * 0.16, h / 2 + cam.y * 0.16);
  ctx.rotate(cam.r * 0.25);
  ctx.scale(1.05 + (cam.z - 1) * 0.18, 1.05 + (cam.z - 1) * 0.18);
  ctx.translate(-w / 2, -h / 2);
  if (mediaReady && layout === 'image') {
    drawCover(ctx, media, 0, 0, w, h, 1.16 + p * 0.1, cam.x * 0.35, cam.y * 0.35);
    ctx.fillStyle = 'rgba(8,14,28,0.62)';
    ctx.fillRect(0, 0, w, h);
  }
  arabesque(ctx, w, h, grade.gold, mediaReady ? 0.08 : 0.15, elapsed);
  ctx.restore();

  particles(ctx, w, h, elapsed, grade.gold, 'far', cam.x * 0.32, cam.y * 0.32);

  ctx.save();
  ctx.translate(w / 2 + cam.x, h / 2 + cam.y);
  ctx.rotate(cam.r);
  ctx.scale(cam.z, cam.z);
  ctx.translate(-w / 2, -h / 2);

  if (layout === 'endcard' || scene.visual === 'endcard') {
    drawEndCard(ctx, w, h, grade, elapsed, project);
  } else if (layout === 'counter') {
    const cx = w * 0.16;
    const cy = h * 0.34;
    const cw = w * 0.68;
    const ch = h * 0.32;
    withCardTilt(ctx, w / 2, cy + ch / 2, elapsed, 0.045, () => {
      glassCard(ctx, cx, cy, cw, ch);
      drawCounter(ctx, scene, w, h, grade, elapsed);
      cardLightSweep(ctx, cx, cy, cw, ch, elapsed);
    });
  } else if (layout === 'product' && mediaReady) {
    const cw = w * 0.72;
    const ch = h * 0.38;
    const x = (w - cw) / 2;
    const y = h * 0.32;
    withCardTilt(ctx, w / 2, y + ch / 2, elapsed, 0.07, () => {
      glassCard(ctx, x, y, cw, ch);
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x + 16, y + 16, cw - 32, ch - 32, 22);
      ctx.clip();
      drawCover(ctx, media, x + 16, y + 16, cw - 32, ch - 32, 1.06, cam.x * 0.08, cam.y * 0.08);
      ctx.restore();
      cardLightSweep(ctx, x, y, cw, ch, elapsed);
    });
  } else if (layout === 'phone') {
    const logo = mediaReady ? media : ((project.logo && getImage(project.logo)) || logoImage);
    const x = w * 0.28;
    const y = h * 0.30;
    const cw = w * 0.44;
    const ch = h * 0.40;
    withCardTilt(ctx, w / 2, y + ch / 2, elapsed, 0.06, () => {
      glassCard(ctx, x, y, cw, ch);
      if (logo && (logo.naturalWidth || logo.videoWidth)) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(w * 0.31, h * 0.33, w * 0.38, h * 0.34, 24);
        ctx.clip();
        drawCover(ctx, logo, w * 0.31, h * 0.33, w * 0.38, h * 0.34, 1.04, 0, 0);
        ctx.restore();
      }
      cardLightSweep(ctx, x, y, cw, ch, elapsed);
    });
  } else {
    const motif = scene.motif || 'documents';
    const x = w * 0.18;
    const y = h * 0.34;
    const cw = w * 0.64;
    const ch = h * 0.30;
    withCardTilt(ctx, w / 2, y + ch / 2, elapsed, 0.05, () => {
      glassCard(ctx, x, y, cw, ch);
      ctx.save();
      ctx.translate(w / 2, h * 0.49);
      strokeIcon(ctx, motif, Math.min(w, h) * 0.28, grade.gold, elapsed);
      ctx.restore();
      cardLightSweep(ctx, x, y, cw, ch, elapsed);
    });
  }
  ctx.restore();

  particles(ctx, w, h, elapsed + 2, grade.gold, 'near', cam.x * 1.28, cam.y * 1.22);
  lightLeak(ctx, w, h, elapsed, 0.7);

  if (layout !== 'endcard' && scene.visual !== 'endcard') {
    const titleSize = Math.round((vertical ? h : w) * (vertical ? 0.088 : 0.07));
    const reveal = clamp(elapsed / 1.35, 0, 1);
    ctx.save();
    ctx.translate(cam.x * 0.08, cam.y * 0.06);
    drawWordReveal(ctx, scene.title, w / 2, vertical ? h * 0.18 : h * 0.16, w * 0.86, titleSize, reveal, elapsed * 3.1);
    ctx.restore();
    if (captions) {
      const fadeIn = clamp((elapsed - 0.25) / 0.45, 0, 1);
      const fadeOut = clamp((scene.duration - elapsed) / 0.28, 0, 1);
      drawCaption(ctx, scene.text, w, h, grade, fadeIn * fadeOut);
    }
  }

  if (grade.overlay && grade.overlay !== 'rgba(0,0,0,0)') {
    ctx.fillStyle = grade.overlay;
    ctx.fillRect(0, 0, w, h);
  }
}

function applyTransition(ctx, prevCanvas, kind, t, w, h) {
  const p = ease(clamp(t, 0, 1));
  if (kind === 'dissolve') {
    ctx.save(); ctx.globalAlpha = 1 - p; ctx.drawImage(prevCanvas, 0, 0); ctx.restore();
    return;
  }
  if (kind === 'leak') {
    ctx.save(); ctx.globalAlpha = 1 - p; ctx.drawImage(prevCanvas, 0, 0); ctx.restore();
    lightLeak(ctx, w, h, p * 4, 1.5);
    return;
  }
  if (kind === 'zoomblur') {
    ctx.save();
    ctx.globalAlpha = 1 - p;
    ctx.translate(w / 2, h / 2);
    ctx.scale(1 + 0.16 * p, 1 + 0.16 * p);
    ctx.filter = `blur(${8 * p}px)`;
    ctx.drawImage(prevCanvas, -w / 2, -h / 2);
    ctx.restore();
    return;
  }
  if (kind === 'shimmer') {
    ctx.save(); ctx.globalAlpha = 1 - p; ctx.drawImage(prevCanvas, 0, 0); ctx.restore();
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const x = -w + p * w * 2;
    const g = ctx.createLinearGradient(x, 0, x + w * 0.35, 0);
    g.addColorStop(0, 'rgba(201,162,74,0)');
    g.addColorStop(0.5, 'rgba(243,227,176,0.5)');
    g.addColorStop(1, 'rgba(201,162,74,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    return;
  }
  ctx.save();
  ctx.globalAlpha = 1 - p;
  ctx.filter = `blur(${7 * p}px)`;
  ctx.drawImage(prevCanvas, -w * 0.1 * p, 0);
  ctx.restore();
}

const scratch = document.createElement('canvas');
const prevScratch = document.createElement('canvas');

export function drawFrame(canvas, project, time) {
  const [w, h] = frameSize(project);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const grade = GRADES[project.grade] || GRADES.gold;
  const { i, scene, elapsed } = sceneAt(project, time);
  const transDur = 0.55;

  if (scratch.width !== w || scratch.height !== h) {
    scratch.width = w;
    scratch.height = h;
  }
  drawSceneContent(scratch.getContext('2d'), project, scene, elapsed, grade, w, h);
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(scratch, 0, 0);

  if (i > 0 && elapsed < transDur) {
    if (prevScratch.width !== w || prevScratch.height !== h) {
      prevScratch.width = w;
      prevScratch.height = h;
    }
    const prev = project.scenes[i - 1];
    drawSceneContent(prevScratch.getContext('2d'), project, prev, prev.duration, grade, w, h, { captions: false });
    applyTransition(ctx, prevScratch, scene.transition || 'dissolve', elapsed / transDur, w, h);
  }

  vignette(ctx, w, h, grade.vignette);
  grain(ctx, w, h, Math.floor(time * 30));

  if (project.letterbox) {
    const bar = Math.round(h * (h > w ? 0.065 : 0.09));
    ctx.fillStyle = '#05070d';
    ctx.fillRect(0, 0, w, bar);
    ctx.fillRect(0, h - bar, w, bar);
  }
}

export async function seekSceneMedia(project, time) {
  const { scene, elapsed } = sceneAt(project, time);
  if (scene.video) {
    const v = getVideo(scene.video);
    if (v && v.readyState < 2) {
      await new Promise((resolve) => { v.onloadeddata = resolve; setTimeout(resolve, 800); });
    }
    if (v && Number.isFinite(v.duration) && v.duration > 0) {
      const target = elapsed % v.duration;
      if (Math.abs(v.currentTime - target) > 0.04) {
        await new Promise((resolve) => {
          const done = () => { v.removeEventListener('seeked', done); resolve(); };
          v.addEventListener('seeked', done);
          v.currentTime = target;
          setTimeout(done, 250);
        });
      }
    }
  }
  if (scene.image) await loadImage(scene.image);
  if (project.logo) await loadImage(project.logo);
}

/** Arabic grammar, digits, and bidi helpers for Durra Studio. */

const AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export function toArabicDigits(value) {
  return String(value).replace(/\d/g, (d) => AR_DIGITS[Number(d)]);
}

export function clamp(n, lo, hi) {
  return Math.min(hi, Math.max(lo, n));
}

/** Isolated LTR run so clocks and URLs do not reverse inside RTL UI. */
export function ltr(text) {
  return `\u2066${text}\u2069`;
}

export function formatClock(seconds) {
  const s = Math.max(0, seconds);
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

/**
 * Correct Arabic duration nouns:
 * 1 ثانية واحدة، 2 ثانيتان، 3–10 ثوانٍ، 11+ ثانية.
 */
export function durationLabel(seconds, { digits = 'arabic' } = {}) {
  const n = Math.max(0, Math.round(Number(seconds) || 0));
  const num = digits === 'arabic' ? toArabicDigits(n) : String(n);
  if (n === 0) return 'صفر ثانية';
  if (n === 1) return 'ثانية واحدة';
  if (n === 2) return 'ثانيتان';
  if (n >= 3 && n <= 10) return `${num} ثوانٍ`;
  return `${num} ثانية`;
}

export function sceneCounter(index, total) {
  return `المشهد ${toArabicDigits(index + 1)} من ${toArabicDigits(total)}`;
}

export function sceneChipMeta(index, duration) {
  return `${toArabicDigits(index + 1)} · ${durationLabel(duration)}`;
}

export function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function uid(prefix = 'id') {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-4)}`;
}

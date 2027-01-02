/** Client for durra-ai-scenes. No keys live in the browser. */

import { clamp } from './arabic.js';

export const AI_SCENES_URL = 'https://dspibedzuxtddpbzvxeu.supabase.co/functions/v1/durra-ai-scenes';

const MOTIFS = ['documents', 'check', 'chart', 'clock', 'gift', 'book', 'star', 'quote'];

const ICON_MOTIFS = [
  [/check|صح|نجاح|✅|✔|☑/i, 'check'],
  [/chart|رسم|نتيجة|📊|📈/i, 'chart'],
  [/clock|وقت|ساعة|موعد|⏰|🕐|⏳/i, 'clock'],
  [/gift|عرض|هدية|🎁/i, 'gift'],
  [/book|كتاب|ملزمة|درس|مراجعة|تدريب|📘|📚|📖|📝|✍/i, 'book'],
  [/بحث|🔍/i, 'check'],
  [/star|نجمة|⭐|🌟|✨/i, 'star'],
  [/quote|اقتباس|❝|”/i, 'quote'],
  [/doc|ملف|سجل|📄|📁|🗂/i, 'documents'],
];

export function motifFromIcon(icon) {
  const raw = String(icon || '').trim();
  if (!raw) return null;
  if (MOTIFS.includes(raw)) return raw;
  const hit = ICON_MOTIFS.find(([pattern]) => pattern.test(raw));
  return hit ? hit[1] : null;
}

export function voiceIdFromAi(voice) {
  return voice === 'sara' ? 'ar-SA-ZariyahNeural' : 'ar-SA-HamedNeural';
}

/** Backend rate is a percent such as -8 or "-8%". Studio speed 0.9 equals -8%. */
export function speedFromRate(rate) {
  const n = Number(String(rate ?? '').replace('%', '').replace('+', '').trim());
  if (!Number.isFinite(n)) return 0.9;
  return clamp(1 + n / 80, 0.7, 1.2);
}

export function templateIdForBrand(brand) {
  return brand === 'school' ? 'school-note' : 'store-promo';
}

function wordList(text) {
  return String(text || '').trim().split(/\s+/).filter(Boolean);
}

function limitWords(text, max) {
  const words = wordList(text);
  return words.length <= max ? String(text || '').trim() : words.slice(0, max).join(' ');
}

function wantsShortOnscreen(prompt) {
  const p = String(prompt || '');
  return /(?:3|٣|ثلاث)\s*(?:إلى|الى|-|–)\s*(?:5|٥|خمس)/.test(p) && /كلم/.test(p);
}

function platformNafis(text, prompt) {
  if (!/ناف[ِ]?س/.test(String(prompt || '') + String(text || ''))) return text;
  let s = String(text || '');
  s = s.replace(/منصة\s+ناف[ِ]?س/g, 'منصة نافِس');
  s = s.replace(/(^|\s)ناف[ِ]?س(?=\s|$|[،.])/g, '$1منصة نافِس');
  return s.replace(/منصة\s+منصة\s+نافِس/g, 'منصة نافِس');
}

export function polishAiResult(payload, prompt = '') {
  const result = payload && typeof payload === 'object' ? { ...payload } : { scenes: [] };
  const short = wantsShortOnscreen(prompt);
  const scenes = Array.isArray(result.scenes) ? result.scenes.map((scene) => {
    const heading = platformNafis(scene.heading, prompt);
    const subtext = platformNafis(scene.subtext || '', prompt);
    return {
      ...scene,
      heading: short ? limitWords(heading, 5) : heading,
      subtext: short ? limitWords(subtext, 5) : subtext,
    };
  }) : [];
  if (/1448/.test(prompt)) {
    const blob = `${result.title || ''} ${scenes.map((s) => `${s.heading} ${s.subtext || ''}`).join(' ')}`;
    if (!/1448|١٤٤٨/.test(blob) && scenes[0]) {
      scenes[0] = { ...scenes[0], subtext: `${scenes[0].subtext || ''} 1448هـ`.trim() };
    }
  }
  const end = {
    heading: 'دُرّة السجلات',
    subtext: 'durrat-sijillat.com — تحميل فوري',
    voiceText: scenes[scenes.length - 1]?.voiceText || 'حَمِّلْ الآنَ فَوْرًا',
    seconds: Math.max(3, Number(scenes[scenes.length - 1]?.seconds) || 4),
    icon: 'star',
  };
  if (scenes.length) scenes[scenes.length - 1] = { ...scenes[scenes.length - 1], ...end };
  else scenes.push(end);
  result.scenes = scenes;
  if (result.title) result.title = String(result.title);
  return result;
}

export function scenesFromAi(payload) {
  const scenes = Array.isArray(payload?.scenes) ? payload.scenes : [];
  return scenes.slice(0, 40).map((scene, i) => {
    const heading = String(scene.heading || `مشهد ${i + 1}`).slice(0, 120);
    const subtext = String(scene.subtext || '').slice(0, 400);
    const motif = motifFromIcon(scene.icon);
    return {
      title: heading,
      text: subtext || heading,
      voiceText: String(scene.voiceText || heading).slice(0, 800),
      duration: clamp(Number(scene.seconds) || 5, 2, 20),
      camera: 'push-in',
      transition: 'dissolve',
      textAnim: 'words',
      visual: 'cinematic',
      layout: 'hero',
      motif: motif || 'documents',
      image: null,
      video: null,
      logo: null,
      voiceAudio: null,
      voiceMime: null,
      counterTo: null,
      counterLabel: '',
    };
  });
}

function arabicError(status, body) {
  if (body?.error) return String(body.error);
  if (body?.message && /[\u0600-\u06FF]/.test(body.message)) return String(body.message);
  if (status === 429) return 'طلبات كثيرة الآن. انتظر قليلًا ثم أعد المحاولة.';
  if (status === 404) return 'خدمة تجهيز المشاهد غير متاحة الآن.';
  return 'تعذّر تجهيز المشاهد. حاول مرة أخرى.';
}

export function mockAiScenes(payload) {
  const target = clamp(Number(payload.targetSeconds) || 30, 8, 80);
  const voice = payload.voice === 'hamed' ? 'hamed' : 'sara';
  const school = payload.brand === 'school' || /مدرس|اختبار|ملزمة|طالب/.test(payload.prompt || '');
  const count = target <= 16 ? 3 : 4;
  const each = clamp(Math.round((target / count) * 10) / 10, 2, 20);
  const scenes = [
    { heading: school ? 'ملزمة جاهزة' : 'فخامة التوثيق', subtext: school ? 'للمعلم والطالب' : 'دُرّة السجلات', voiceText: school ? 'مَلْزَمَةٌ جَاهِزَةٌ لِلْمُعَلِّمِ' : 'دُرَّةُ السِّجِلَّاتِ', seconds: each, icon: 'book' },
    { heading: 'واضحة ومرتبة', subtext: 'كل ما تحتاجه في مكان واحد', voiceText: 'كُلُّ مَا تَحْتَاجُهُ فِي مَكَانٍ وَاحِدْ', seconds: each, icon: 'check' },
    { heading: 'ابدأ الآن', subtext: 'durrat-sijillat.com', voiceText: 'زُورُوا دُرَّةَ السِّجِلَّاتِ', seconds: each, icon: 'star' },
  ];
  if (count === 4) {
    scenes.splice(2, 0, { heading: 'وقت أقل', subtext: 'تنظيم يليق بعملك', voiceText: 'تَنْظِيمٌ يَلِيقُ بِعَمَلِكْ', seconds: each, icon: 'clock' });
  }
  return {
    title: school ? 'ملزمة التربوي' : 'دُرّة السجلات',
    voice,
    rate: -8,
    brand: school ? 'school' : 'store',
    totalSeconds: scenes.reduce((sum, scene) => sum + scene.seconds, 0),
    scenes,
  };
}

export async function fetchAiScenes(payload, { mock = false, timeoutMs = 45000 } = {}) {
  if (mock) return polishAiResult(mockAiScenes(payload), payload?.prompt || '');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(AI_SCENES_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: ctrl.signal,
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(arabicError(res.status, body));
      err.status = res.status;
      throw err;
    }
    if (!Array.isArray(body.scenes) || !body.scenes.length) {
      throw new Error('لم تصل مشاهد من الخدمة.');
    }
    return polishAiResult(body, payload?.prompt || '');
  } catch (err) {
    if (err.name === 'AbortError') throw new Error('انتهت مهلة تجهيز المشاهد.');
    if (err.status) throw err;
    throw new Error(err.message && /[\u0600-\u06FF]/.test(err.message) ? err.message : 'تعذّر الاتصال بخدمة تجهيز المشاهد.');
  } finally {
    clearTimeout(timer);
  }
}

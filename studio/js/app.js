import { clamp, durationLabel, sceneCounter, sceneChipMeta, formatClock, ltr, uid, toArabicDigits } from './arabic.js';
import { TEMPLATES, cloneTemplate, defaultProject } from './templates.js';
import { listProjects, loadProject, saveProject, deleteProject, getActiveId, setActiveId } from './storage.js';
import { isAiSceneGenerationEnabled } from './ai-provider.js';
import { speakArabic, stopSpeak, SceneRecorder, blobToDataUrl, speechAvailable } from './voice.js';
import { mixProjectAudio, decodeAudioDataUrl, MOOD_OPTIONS } from './audio.js';
import { distributeDurations, durationFitHint, estimateSpeechEnd, speechEndSeconds } from './duration.js';
import { synthesizeWithFallback, ensureProjectVoice, TTS_VOICE, VOICE_OPTIONS, DEFAULT_VOICE, rateForSpeed } from './tts.js';
import { drawFrame, loadFonts, loadLogo, loadImage, totalDuration, sceneAt, SIZES, GRADES, setRenderSize } from './engine.js';
import { exportProjectMp4, detectExportCaps } from './export.js';
import { fetchAiScenes, scenesFromAi, speedFromRate, templateIdForBrand, voiceIdFromAi } from './ai-scenes.js';

const $ = (id) => document.getElementById(id);
const canvas = $('canvas');

const state = {
  projectId: uid('prj'),
  projectName: 'إعلان دُرّة السجلات',
  project: defaultProject(),
  current: 0,
  position: 0,
  playing: false,
  exporting: false,
  raf: 0,
  startAt: 0,
  previewNodes: null,
  recorder: new SceneRecorder(),
  aiUndo: null,
  aiBusy: false,
  aiSeconds: null,
};

const AI_EXAMPLES = [
  'فيديو ٣٠ ثانية عن ملزمة التربوي العام بصوت سارة',
  'إعلان ١٥ ثانية لمتجر دُرّة السجلات',
  'تنويه مدرسي هادئ لأولياء الأمور',
  'عد تنازلي للاختبار بصوت حامد',
];

function notify(msg) {
  $('status').textContent = msg || '';
}

function confirmDialog(message) {
  return new Promise((resolve) => {
    const dlg = $('confirm');
    $('confirmText').textContent = message;
    dlg.hidden = false;
    const done = (ok) => {
      dlg.hidden = true;
      $('confirmYes').onclick = null;
      $('confirmNo').onclick = null;
      resolve(ok);
    };
    $('confirmYes').onclick = () => done(true);
    $('confirmNo').onclick = () => done(false);
  });
}

function sanitize(raw) {
  const base = defaultProject();
  const p = { ...base, ...(raw || {}) };
  p.title = String(p.title || 'مشروع جديد');
  p.idea = String(p.idea || '').slice(0, 4000);
  p.ratio = SIZES[p.ratio] ? p.ratio : 'vertical';
  p.grade = GRADES[p.grade] ? p.grade : 'gold';
  p.mood = ['promo', 'luxury', 'calm', 'energy', 'inspire'].includes(p.mood) ? p.mood : (p.kind === 'promo' ? 'promo' : 'luxury');
  p.dialect = ['formal', 'saudi', 'egypt'].includes(p.dialect) ? p.dialect : 'formal';
  p.kind = ['promo', 'explainer', 'story'].includes(p.kind) ? p.kind : 'promo';
  p.letterbox = Boolean(p.letterbox);
  p.musicSource = ['procedural', 'upload', 'none'].includes(p.musicSource) ? p.musicSource : 'procedural';
  p.musicVolume = clamp(Number(p.musicVolume ?? 0.32), 0, 1);
  p.voiceVolume = clamp(Number(p.voiceVolume ?? 1), 0, 1.5);
  p.voiceSpeed = clamp(Number(p.voiceSpeed ?? TTS_VOICE.defaultSpeed), 0.7, 1.2);
  p.voice = VOICE_OPTIONS.some(([id]) => id === p.voice) ? p.voice : DEFAULT_VOICE;
  p.musicUpload = typeof p.musicUpload === 'string' && p.musicUpload.startsWith('data:audio/') ? p.musicUpload : null;
  p.logo = typeof p.logo === 'string' && p.logo.startsWith('data:image/') ? p.logo : null;
  const scenes = Array.isArray(p.scenes) ? p.scenes.slice(0, 40) : [];
  p.scenes = (scenes.length ? scenes : base.scenes).map((s, i) => ({
    title: String(s.title || `مشهد ${i + 1}`).slice(0, 120),
    text: String(s.text || '').slice(0, 400),
    voiceText: String(s.voiceText || s.text || '').slice(0, 800),
    duration: clamp(Number(s.duration) || 5, 2, 20),
    camera: ['push-in', 'pull-out', 'pan', 'orbit'].includes(s.camera) ? s.camera : 'push-in',
    transition: ['dissolve', 'leak', 'zoomblur', 'shimmer', 'slide'].includes(s.transition) ? s.transition : 'dissolve',
    textAnim: ['words', 'shimmer', 'mask'].includes(s.textAnim) ? s.textAnim : 'words',
    visual: ['cinematic', 'phone', 'endcard', 'image'].includes(s.visual) ? s.visual : 'cinematic',
    layout: ['hero', 'product', 'counter', 'phone', 'endcard'].includes(s.layout) ? s.layout : (s.visual === 'endcard' ? 'endcard' : 'hero'),
    motif: ['documents', 'check', 'chart', 'clock', 'gift', 'book', 'star', 'quote'].includes(s.motif) ? s.motif : 'documents',
    counterTo: Number.isFinite(Number(s.counterTo)) ? Number(s.counterTo) : null,
    counterLabel: String(s.counterLabel || '').slice(0, 80),
    image: typeof s.image === 'string' && (/^data:image\/(png|jpeg|webp|gif);base64,/.test(s.image) || /^assets\/[A-Za-z0-9_./-]+$/.test(s.image)) ? s.image : null,
    video: typeof s.video === 'string' && s.video.startsWith('data:video/') ? s.video : null,
    logo: typeof s.logo === 'string' && s.logo.startsWith('data:image/') ? s.logo : null,
    voiceAudio: typeof s.voiceAudio === 'string' && s.voiceAudio.startsWith('data:audio/') ? s.voiceAudio : null,
    voiceMime: s.voiceMime || null,
    voiceSource: s.voiceSource === 'tts' ? 'tts' : (s.voiceAudio ? 'user' : null),
    voiceId: typeof s.voiceId === 'string' ? s.voiceId : null,
    voiceRate: typeof s.voiceRate === 'string' ? s.voiceRate : null,
  }));
  return p;
}

function persistable() {
  return {
    id: state.projectId,
    name: state.projectName,
    title: state.project.title,
    updatedAt: Date.now(),
    data: state.project,
  };
}

let saveTimer = 0;
function scheduleSave() {
  $('saved').textContent = 'جارٍ الحفظ…';
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try {
      await saveProject(persistable());
      $('saved').textContent = 'محفوظ على جهازك';
    } catch (e) {
      $('saved').textContent = 'تعذّر الحفظ المحلي';
      notify('مساحة التخزين ممتلئة. صدّر المشروع بصيغة JSON.');
    }
  }, 280);
}

function stopPreviewAudio() {
  if (state.previewNodes) {
    try { state.previewNodes.src.stop(); } catch (_) {}
    try { state.previewNodes.ctx.close(); } catch (_) {}
    state.previewNodes = null;
  }
  stopSpeak();
}

function stop() {
  state.playing = false;
  cancelAnimationFrame(state.raf);
  $('play').textContent = '▶';
  stopPreviewAudio();
}

function updateClock() {
  const total = totalDuration(state.project);
  $('seek').max = String(total);
  $('seek').value = String(Math.min(state.position, total));
  $('clock').textContent = `${ltr(formatClock(state.position))} / ${ltr(formatClock(total))}`;
  $('total').textContent = ltr(formatClock(total));
  document.querySelectorAll('[data-duration]').forEach((btn) => {
    btn.classList.toggle('active', Math.abs(total - Number(btn.dataset.duration)) < 0.05);
  });
}

function setDurationHint(message) {
  const hint = $('durationHint');
  if (!hint) return;
  hint.hidden = !message;
  hint.textContent = message || '';
}

async function measureSceneSpeech(scene) {
  if (scene.voiceAudio) {
    try {
      const decoded = await decodeAudioDataUrl(scene.voiceAudio);
      return speechEndSeconds(decoded);
    } catch (err) {
      console.warn('voice duration failed', err);
    }
  }
  const text = String(scene.voiceText || scene.text || '').trim();
  if (!text) return 0;
  try {
    const made = await synthesizeWithFallback(text, {
      voice: state.project.voice,
      speed: state.project.voiceSpeed,
    });
    const decoded = await decodeBlobSafe(made.blob);
    return speechEndSeconds(decoded);
  } catch (err) {
    console.warn('speech measure fallback', err);
    return estimateSpeechEnd(text);
  }
}

async function decodeBlobSafe(blob) {
  const buf = await blob.arrayBuffer();
  const ctx = new AudioContext();
  try {
    return await ctx.decodeAudioData(buf.slice(0));
  } finally {
    ctx.close();
  }
}

async function applyTotalDuration(target) {
  if (state.exporting) return;
  const goal = Number(target);
  if (!Number.isFinite(goal) || goal <= 0) {
    setDurationHint('أدخل مدة صحيحة بالثواني.');
    return;
  }
  stop();
  notify('جارٍ ضبط مدة الفيديو حسب طول التعليق…');
  setDurationHint('');
  const floors = [];
  for (const scene of state.project.scenes) {
    const speech = await measureSceneSpeech(scene);
    floors.push(speech > 0 ? speech + 0.6 : 2);
  }
  const result = distributeDurations(state.project.scenes, goal, floors);
  if (!result.ok) {
    const hint = durationFitHint(result, state.project.scenes.length);
    setDurationHint(hint);
    notify(hint);
    return;
  }
  state.project.scenes.forEach((scene, i) => {
    scene.duration = result.durations[i];
  });
  state.position = clamp(state.position, 0, totalDuration(state.project));
  state.current = sceneAt(state.project, state.position).i;
  scheduleSave();
  refresh();
  notify(`ضُبطت المدة على ${toArabicDigits(Math.round(result.total))} ثانية.`);
}

function renderTimeline() {
  const el = $('timeline');
  el.replaceChildren();
  state.project.scenes.forEach((s, i) => {
    const b = document.createElement('button');
    b.className = 'scene' + (i === state.current ? ' selected' : '');
    b.type = 'button';
    const thumb = document.createElement('div');
    thumb.className = 'scene-thumb';
    if (s.image) {
      const im = document.createElement('img');
      im.src = s.image;
      im.alt = '';
      thumb.append(im);
    } else thumb.textContent = s.visual === 'endcard' ? '◈' : s.visual === 'phone' ? '▯' : '✧';
    const st = document.createElement('strong');
    st.textContent = s.title;
    const sm = document.createElement('small');
    sm.textContent = sceneChipMeta(i, s.duration);
    b.append(thumb, st, sm);
    b.onclick = () => select(i);
    el.append(b);
  });
}

function field(label, type, value, onChange, options) {
  const wrap = document.createElement('div');
  const l = document.createElement('label');
  l.textContent = label;
  const inp = document.createElement(type);
  if (options) {
    options.forEach(([v, t]) => {
      const o = document.createElement('option');
      o.value = v;
      o.textContent = t;
      inp.append(o);
    });
  }
  inp.value = value;
  inp.addEventListener(type === 'select' ? 'change' : 'input', () => onChange(inp.value, inp));
  wrap.append(l, inp);
  return wrap;
}

function renderEditor() {
  const s = state.project.scenes[state.current];
  $('sceneNum').textContent = sceneCounter(state.current, state.project.scenes.length);
  const el = $('editor');
  el.replaceChildren();
  const change = (k, v) => {
    if (state.exporting) return;
    s[k] = v;
    scheduleSave();
    renderTimeline();
    updateClock();
    drawFrame(canvas, state.project, state.position, { preview: true });
  };
  el.append(
    field('عنوان المشهد', 'input', s.title, (v) => change('title', v)),
    field('النص الظاهر (قصير)', 'textarea', s.text, (v) => change('text', v)),
    field('نص التعليق الصوتي (يقبل التشكيل)', 'textarea', s.voiceText, (v) => change('voiceText', v)),
  );
  const dur = field('مدة المشهد', 'input', s.duration, (v) => {
    if (Number(v) > 0) change('duration', clamp(Number(v), 2, 20));
    $('durHint').textContent = durationLabel(s.duration);
  });
  dur.querySelector('input').type = 'number';
  dur.querySelector('input').min = 2;
  dur.querySelector('input').max = 20;
  const hint = document.createElement('p');
  hint.className = 'hint';
  hint.id = 'durHint';
  hint.textContent = durationLabel(s.duration);
  el.append(dur, hint);
  el.append(
    field('حركة الكاميرا', 'select', s.camera, (v) => change('camera', v), [
      ['push-in', 'اقتراب'], ['pull-out', 'ابتعاد'], ['pan', 'تحريك أفقي'], ['orbit', 'مدار طبقي'],
    ]),
    field('الانتقال', 'select', s.transition, (v) => change('transition', v), [
      ['dissolve', 'ذوبان'], ['leak', 'تسريب ضوء'], ['zoomblur', 'تقريب ضبابي'], ['shimmer', 'لمعان ذهبي'], ['slide', 'انزلاق'],
    ]),
    field('حركة النص', 'select', s.textAnim, (v) => change('textAnim', v), [
      ['words', 'كلمة بعد كلمة'], ['shimmer', 'تذهيب لامع'], ['mask', 'كشف بالقناع'],
    ]),
    field('التكوين', 'select', s.visual, (v) => { change('visual', v); renderEditor(); }, [
      ['cinematic', 'سينمائي'], ['phone', 'إطار هاتف'], ['image', 'صورة كاملة'], ['endcard', 'بطاقة ختام'],
    ]),
  );

  const media = document.createElement('div');
  media.innerHTML = '<label>صورة أو لقطة شاشة</label>';
  const img = document.createElement('input');
  img.type = 'file';
  img.accept = 'image/png,image/jpeg,image/webp';
  img.onchange = async () => {
    const file = img.files[0];
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) return notify('اختر صورة أقل من ٦ ميغابايت.');
    s.image = await blobToDataUrl(file);
    if (s.visual === 'cinematic') s.visual = 'image';
    scheduleSave();
    renderEditor();
    renderTimeline();
    drawFrame(canvas, state.project, state.position, { preview: true });
  };
  media.append(img);
  el.append(media);

  const vid = document.createElement('div');
  vid.innerHTML = '<label>مقطع فيديو قصير (اختياري)</label>';
  const vf = document.createElement('input');
  vf.type = 'file';
  vf.accept = 'video/mp4,video/webm';
  vf.onchange = async () => {
    const file = vf.files[0];
    if (!file) return;
    if (file.size > 12 * 1024 * 1024) return notify('اختر مقطعًا أقل من ١٢ ميغابايت.');
    s.video = await blobToDataUrl(file);
    scheduleSave();
    notify('أُرفق المقطع. سيُستخدم في المعاينة والتصدير.');
  };
  vid.append(vf);
  el.append(vid);

  const voice = document.createElement('div');
  voice.className = 'voice-box';
  const vl = document.createElement('label');
  vl.textContent = 'التعليق الصوتي لهذا المشهد';
  const row = document.createElement('div');
  row.className = 'btn-row';
  const speakBtn = document.createElement('button');
  speakBtn.type = 'button';
  speakBtn.className = 'subtle';
  speakBtn.textContent = 'استمع للنص';
  speakBtn.onclick = async () => {
    try {
      notify('جارٍ توليد الصوت العربي…');
      const made = await synthesizeWithFallback(s.voiceText || s.text, {
        voice: state.project.voice,
        speed: state.project.voiceSpeed,
        onFallback: () => notify('تعذّر الصوت الطبيعي؛ استُخدم الصوت الاحتياطي.'),
      });
      const url = URL.createObjectURL(made.blob);
      const audio = new Audio(url);
      audio.onended = () => URL.revokeObjectURL(url);
      await audio.play();
      notify(made.source === 'azure' ? 'معاينة الصوت المختار لهذا المشهد.' : 'معاينة الصوت الاحتياطي.');
    } catch (e) {
      try {
        speakArabic(s.voiceText || s.text, state.project.dialect);
        notify('تعذّر توليد الصوت؛ استُخدمت قراءة المتصفح للمعاينة فقط.');
      } catch (err) { notify(e.message || err.message); }
    }
  };
  const ttsBtn = document.createElement('button');
  ttsBtn.type = 'button';
  ttsBtn.className = 'subtle';
  ttsBtn.textContent = 'توليد الصوت';
  ttsBtn.onclick = async () => {
    try {
      notify('جارٍ توليد تعليق هذا المشهد…');
      const made = await synthesizeWithFallback(s.voiceText || s.text, {
        voice: state.project.voice,
        speed: state.project.voiceSpeed,
        onFallback: () => notify('تعذّر الصوت الطبيعي؛ استُخدم الصوت الاحتياطي.'),
      });
      s.voiceAudio = await blobToDataUrl(made.blob);
      s.voiceMime = made.mime;
      s.voiceSource = 'tts';
      s.voiceId = made.source === 'piper' ? 'piper' : state.project.voice;
      s.voiceRate = rateForSpeed(state.project.voiceSpeed);
      scheduleSave();
      renderEditor();
      notify('حُفظ التعليق المولَّد وسيُدمج في التصدير.');
    } catch (e) { notify(e.message || 'تعذّر توليد الصوت.'); }
  };
  const recBtn = document.createElement('button');
  recBtn.type = 'button';
  recBtn.className = 'subtle';
  recBtn.textContent = state.recorder.recording ? 'إيقاف التسجيل' : 'تسجيل صوتي';
  recBtn.onclick = async () => {
    try {
      if (state.recorder.recording) {
        const blob = await state.recorder.stop();
        s.voiceAudio = await blobToDataUrl(blob);
        s.voiceMime = blob.type;
        s.voiceSource = 'user';
        s.voiceId = null;
        s.voiceRate = null;
        scheduleSave();
        renderEditor();
        notify('حُفظ تسجيل هذا المشهد وسيُدمج في التصدير.');
      } else {
        await state.recorder.start();
        recBtn.textContent = 'إيقاف التسجيل';
        notify('التسجيل جارٍ… اضغط مرة أخرى للإيقاف.');
      }
    } catch (e) { notify(e.message || 'تعذّر التسجيل.'); }
  };
  const up = document.createElement('input');
  up.type = 'file';
  up.accept = 'audio/*';
  up.onchange = async () => {
    const file = up.files[0];
    if (!file) return;
    s.voiceAudio = await blobToDataUrl(file);
    s.voiceMime = file.type;
    s.voiceSource = 'user';
    s.voiceId = null;
    s.voiceRate = null;
    scheduleSave();
    notify('رُفع تسجيل المشهد.');
    renderEditor();
  };
  row.append(speakBtn, ttsBtn, recBtn);
  voice.append(vl, row, up);
  if (s.voiceAudio) {
    const ok = document.createElement('p');
    ok.className = 'hint';
    ok.textContent = 'يوجد تسجيل محفوظ لهذا المشهد.';
    const clear = document.createElement('button');
    clear.type = 'button';
    clear.className = 'subtle';
    clear.textContent = 'حذف التسجيل';
    clear.onclick = () => { s.voiceAudio = null; s.voiceSource = null; s.voiceId = null; s.voiceRate = null; scheduleSave(); renderEditor(); };
    voice.append(ok, clear);
  } else {
    const miss = document.createElement('p');
    miss.className = 'hint';
    miss.textContent = 'بدون تسجيل، يولّد التصدير التعليق بالصوت المختار. التسجيل ورفع الملف يبقيان متاحين.';
    voice.append(miss);
  }
  el.append(voice);

  const actions = document.createElement('div');
  actions.className = 'sceneActions';
  const mk = (label, fn, cls = 'subtle') => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.textContent = label;
    b.onclick = fn;
    return b;
  };
  actions.append(
    mk('السابق', () => navigate(-1)),
    mk('التالي', () => navigate(1)),
    mk('تحريك لأعلى', () => moveScene(-1)),
    mk('تحريك لأسفل', () => moveScene(1)),
    mk('تكرار', duplicateScene),
    mk('حذف', deleteScene, 'subtle danger'),
  );
  el.append(actions);
}

function navigate(dir) {
  const next = state.current + dir;
  if (next < 0 || next >= state.project.scenes.length) return;
  select(next);
}

function moveScene(dir) {
  const i = state.current;
  const j = i + dir;
  if (j < 0 || j >= state.project.scenes.length) return;
  const arr = state.project.scenes;
  [arr[i], arr[j]] = [arr[j], arr[i]];
  state.current = j;
  scheduleSave();
  select(j);
}

function duplicateScene() {
  if (state.project.scenes.length >= 40) return notify('الحد الأعلى ٤٠ مشهدًا.');
  const copy = JSON.parse(JSON.stringify(state.project.scenes[state.current]));
  copy.title = `${copy.title} — نسخة`;
  state.project.scenes.splice(state.current + 1, 0, copy);
  scheduleSave();
  select(state.current + 1);
}

async function deleteScene() {
  if (state.project.scenes.length === 1) return notify('احتفظ بمشهد واحد على الأقل.');
  if (!(await confirmDialog('حذف هذا المشهد؟'))) return;
  state.project.scenes.splice(state.current, 1);
  state.current = clamp(state.current, 0, state.project.scenes.length - 1);
  scheduleSave();
  select(state.current);
}

function select(i) {
  if (state.exporting) return;
  stop();
  state.current = i;
  state.position = state.project.scenes.slice(0, i).reduce((s, x) => s + x.duration, 0);
  renderTimeline();
  renderEditor();
  updateClock();
  drawFrame(canvas, state.project, state.position, { preview: true });
}

function syncSettings() {
  $('title').value = state.project.title;
  $('idea').value = state.project.idea;
  $('kind').value = state.project.kind;
  $('dialect').value = state.project.dialect;
  $('ratio').value = state.project.ratio;
  $('grade').value = state.project.grade;
  $('mood').value = state.project.mood;
  $('letterbox').checked = Boolean(state.project.letterbox);
  $('musicSource').value = state.project.musicSource || 'procedural';
  $('musicVolume').value = String(state.project.musicVolume ?? 0.32);
  if ($('voiceSpeed')) $('voiceSpeed').value = String(state.project.voiceSpeed ?? TTS_VOICE.defaultSpeed);
  if ($('voice')) $('voice').value = state.project.voice || DEFAULT_VOICE;
  $('projectName').value = state.projectName;
  const [w, h] = SIZES[state.project.ratio];
  canvas.width = w;
  canvas.height = h;
  $('dimensions').textContent = `${w} × ${h}`;
}

function refresh() {
  syncSettings();
  renderTimeline();
  renderEditor();
  updateClock();
  drawFrame(canvas, state.project, state.position, { preview: true });
}

async function playPreview() {
  if (state.exporting) return;
  if (state.playing) { stop(); return; }
  if (state.position >= totalDuration(state.project)) state.position = 0;
  state.playing = true;
  state.startAt = performance.now() - state.position * 1000;
  $('play').textContent = 'Ⅱ';
  try {
    notify('جارٍ تجهيز الصوت للمعاينة…');
    const voiced = await ensureProjectVoice(state.project);
    if (voiced.fallback) notify('تعذّر الصوت الطبيعي؛ استُخدم الصوت الاحتياطي.');
    else notify(voiced.synthesized ? 'اكتمل تجهيز الصوت. المعاينة تعمل الآن.' : 'الصوت جاهز. المعاينة تعمل الآن.');
    const buf = await mixProjectAudio(voiced.project);
    const ctx = new AudioContext();
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start(0, state.position);
    state.previewNodes = { ctx, src };
  } catch (e) {
    console.warn(e);
    notify('تعذّر تشغيل الصوت في المعاينة: ' + (e.message || e));
  }
  const tick = (now) => {
    if (!state.playing) return;
    state.position = clamp((now - state.startAt) / 1000, 0, totalDuration(state.project));
    const at = sceneAt(state.project, state.position);
    if (at.i !== state.current) {
      state.current = at.i;
      renderTimeline();
      renderEditor();
    }
    drawFrame(canvas, state.project, state.position, { preview: true });
    updateClock();
    if (state.position >= totalDuration(state.project)) { stop(); return; }
    state.raf = requestAnimationFrame(tick);
  };
  state.raf = requestAnimationFrame(tick);
}

async function refreshProjectList() {
  const sel = $('projectList');
  const rows = await listProjects();
  sel.replaceChildren();
  rows.forEach((r) => {
    const o = document.createElement('option');
    o.value = r.id;
    o.textContent = r.name || r.title || 'مشروع';
    sel.append(o);
  });
  if (![...sel.options].some((o) => o.value === state.projectId)) {
    const o = document.createElement('option');
    o.value = state.projectId;
    o.textContent = state.projectName;
    sel.append(o);
  }
  sel.value = state.projectId;
}

async function applyTemplate(id) {
  if (!(await confirmDialog('تطبيق هذا القالب يستبدل المشاهد الحالية. هل تريد المتابعة؟'))) return;
  stop();
  state.project = sanitize(cloneTemplate(id));
  state.projectName = state.project.title;
  state.current = 0;
  state.position = 0;
  refresh();
  scheduleSave();
  notify('طُبّق القالب. عدّل النصوص كما تشاء.');
}

function download(blob, name) {
  if (!blob || !blob.size) throw new Error('الملف فارغ ولم يُحفظ.');
  const safe = String(name || 'durra-project').replace(/[\\/:*?"<>|]/g, '-');
  const u = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = u;
  a.download = safe;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.append(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(u);
  }, 4000);
}

function fileName() {
  return (state.projectName || state.project.title || 'durra-video').replace(/[\\/:*?"<>|]/g, '-').slice(0, 80);
}

async function runExport() {
  if (state.exporting) return;
  stop();
  state.exporting = true;
  setRenderSize(null);
  $('exportOverlay').hidden = false;
  $('exportBar').style.width = '0%';
  if ($('exportPct')) $('exportPct').textContent = '0٪';
  try {
    const result = await exportProjectMp4(canvas, state.project, (p, msg) => {
      const pct = Math.round(p * 100);
      $('exportBar').style.width = `${pct}%`;
      $('exportMsg').textContent = msg || '';
      if ($('exportPct')) $('exportPct').textContent = `${pct}٪`;
    });
    download(result.blob, `${fileName()}.${result.ext}`);
    const extra = (result.notes || []).join(' ');
    notify(`اكتمل التصدير (${result.method}). ${extra}`);
    window.__DURRA_EXPORT__ = {
      ok: true,
      method: result.method,
      ext: result.ext,
      size: result.blob.size,
      notes: result.notes || [],
    };
    if (window.__DURRA_EXPORT_BLOB_HOOK__) window.__DURRA_EXPORT_BLOB_HOOK__(result.blob);
  } catch (e) {
    notify('تعذّر التصدير: ' + (e.message || e));
    window.__DURRA_EXPORT__ = { ok: false, error: String(e.message || e) };
  } finally {
    state.exporting = false;
    $('exportOverlay').hidden = true;
    setRenderSize(null);
    const [w, h] = SIZES[state.project.ratio] || SIZES.vertical;
    canvas.width = w;
    canvas.height = h;
    drawFrame(canvas, state.project, state.position, { preview: true });
  }
}

const THEME_KEY = 'durra-studio-theme';

function currentTheme() {
  return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
}

function applyTheme(theme, persist) {
  const next = theme === 'light' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  document.documentElement.style.colorScheme = next;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', next === 'light' ? '#FBF8F1' : '#0C1E3C');
  const toggle = $('themeToggle');
  if (toggle) {
    toggle.textContent = next === 'light' ? '🌙 ليلي' : '☀️ نهاري';
    toggle.setAttribute('aria-pressed', next === 'dark' ? 'true' : 'false');
    toggle.dataset.theme = next;
    toggle.setAttribute('aria-label', next === 'light' ? 'التبديل إلى المظهر الليلي' : 'التبديل إلى المظهر النهاري');
  }
  if (persist) {
    try { localStorage.setItem(THEME_KEY, next); } catch (_) {}
  }
}

function syncUndoButton() {
  if ($('aiUndo')) $('aiUndo').hidden = !state.aiUndo;
}

function openAiSheet() {
  $('aiSheet').hidden = false;
  $('aiPrompt').focus();
}

function closeAiSheet() {
  if (state.aiBusy) return;
  $('aiSheet').hidden = true;
}

function renderAiChips() {
  const examples = $('aiExamples');
  examples.replaceChildren();
  AI_EXAMPLES.forEach((text) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = text;
    btn.onclick = () => { $('aiPrompt').value = text; };
    examples.append(btn);
  });
  const durations = $('aiDurations');
  durations.replaceChildren();
  [['15', '١٥ ثانية'], ['30', '٣٠ ثانية'], ['45', '٤٥ ثانية'], ['60', 'دقيقة']].forEach(([value, label]) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.seconds = value;
    btn.textContent = label;
    btn.onclick = () => {
      state.aiSeconds = state.aiSeconds === Number(value) ? null : Number(value);
      durations.querySelectorAll('button').forEach((b) => b.classList.toggle('active', Number(b.dataset.seconds) === state.aiSeconds));
    };
    durations.append(btn);
  });
}

function showAiPreview(result) {
  const box = $('aiPreview');
  box.hidden = false;
  box.replaceChildren();
  const title = document.createElement('p');
  title.textContent = `العنوان: ${result.title || ''}`;
  box.append(title);
  (result.scenes || []).forEach((scene, i) => {
    const card = document.createElement('article');
    const head = document.createElement('strong');
    head.textContent = `${i + 1}. ${scene.heading || ''}`;
    const sub = document.createElement('span');
    sub.textContent = scene.subtext || '';
    card.append(head, sub);
    box.append(card);
  });
  $('aiApplyRow').hidden = false;
}

function hideAiPreview() {
  if ($('aiPreview')) {
    $('aiPreview').hidden = true;
    $('aiPreview').replaceChildren();
  }
  if ($('aiApplyRow')) $('aiApplyRow').hidden = true;
}

function chooseReplaceMode() {
  return new Promise((resolve) => {
    const done = (mode) => {
      $('aiReplace').onclick = null;
      $('aiAppend').onclick = null;
      $('aiCancelApply').onclick = null;
      resolve(mode);
    };
    $('aiReplace').onclick = () => done('replace');
    $('aiAppend').onclick = () => done('append');
    $('aiCancelApply').onclick = () => done('cancel');
  });
}

function applyAiScenes(result, mode) {
  const mapped = scenesFromAi(result);
  if (!mapped.length) throw new Error('لم تصل مشاهد صالحة.');
  state.aiUndo = {
    project: JSON.parse(JSON.stringify(state.project)),
    projectName: state.projectName,
  };
  if (mode === 'append') {
    const room = 40 - state.project.scenes.length;
    if (room <= 0) throw new Error('بلغت الحد الأقصى للمشاهد.');
    state.project.scenes = state.project.scenes.concat(mapped.slice(0, room));
  } else {
    const look = cloneTemplate(templateIdForBrand(result.brand));
    state.project.grade = look.grade;
    state.project.mood = look.mood;
    state.project.letterbox = look.letterbox;
    state.project.kind = look.kind;
    state.project.dialect = look.dialect;
    state.project.scenes = mapped;
    if (result.title) {
      state.project.title = String(result.title);
      state.projectName = state.project.title;
    }
  }
  state.project.voice = voiceIdFromAi(result.voice);
  state.project.voiceSpeed = speedFromRate(result.rate);
  state.project = sanitize(state.project);
  state.current = 0;
  state.position = 0;
  scheduleSave();
  refresh();
  syncUndoButton();
}

async function prepareAiScenes() {
  if (state.aiBusy || state.exporting) return;
  const prompt = $('aiPrompt').value.trim();
  if (!prompt) {
    $('aiSheetStatus').textContent = 'اكتب طلبك أولًا.';
    return;
  }
  state.aiBusy = true;
  $('aiPrepare').disabled = true;
  $('aiPrepare').textContent = 'جارٍ التجهيز…';
  $('aiSheetStatus').textContent = 'جارٍ تجهيز المشاهد…';
  try {
    const payload = { prompt };
    if (state.aiSeconds) payload.targetSeconds = state.aiSeconds;
    if (/سارة/.test(prompt)) payload.voice = 'sara';
    else if (/حامد/.test(prompt)) payload.voice = 'hamed';
    if (/مدرس|اختبار|ملزمة|طالب|معلم/.test(prompt)) payload.brand = 'school';
    const mock = new URLSearchParams(location.search).has('aiMock');
    const result = await fetchAiScenes(payload, { mock });
    showAiPreview(result);
    $('aiSheetStatus').textContent = 'راجع المشاهد ثم اختر الاستبدال أو الإضافة.';
    state.aiBusy = false;
    $('aiPrepare').disabled = false;
    $('aiPrepare').textContent = 'جهّز المشاهد';
    const mode = await chooseReplaceMode();
    if (mode === 'cancel') {
      hideAiPreview();
      $('aiSheetStatus').textContent = 'أُلغي التطبيق. المشاهد الحالية كما هي.';
      return;
    }
    applyAiScenes(result, mode);
    hideAiPreview();
    $('aiSheet').hidden = true;
    notify(mode === 'append' ? 'أُضيفت المشاهد ويمكن تعديلها. زر تراجع يعيد المشروع السابق.' : 'جُهّزت المشاهد ويمكن تعديلها. زر تراجع يعيد المشروع السابق.');
  } catch (err) {
    const message = err.message || 'تعذّر تجهيز المشاهد.';
    $('aiSheetStatus').textContent = message;
    notify(message);
  } finally {
    state.aiBusy = false;
    $('aiPrepare').disabled = false;
    $('aiPrepare').textContent = 'جهّز المشاهد';
  }
}

function undoAiScenes() {
  if (!state.aiUndo) return;
  state.project = sanitize(state.aiUndo.project);
  state.projectName = state.aiUndo.projectName;
  state.aiUndo = null;
  state.current = 0;
  state.position = 0;
  scheduleSave();
  refresh();
  syncUndoButton();
  notify('أُعيد المشروع السابق.');
}

function bind() {
  applyTheme(currentTheme(), false);
  $('themeToggle').onclick = () => applyTheme(currentTheme() === 'light' ? 'dark' : 'light', true);
  renderAiChips();
  $('aiCommand').onclick = openAiSheet;
  $('aiSheetClose').onclick = closeAiSheet;
  $('aiSheet').addEventListener('click', (event) => {
    if (event.target === $('aiSheet')) closeAiSheet();
  });
  $('aiPrepare').onclick = prepareAiScenes;
  $('aiUndo').onclick = undoAiScenes;
  $('play').onclick = playPreview;
  document.querySelectorAll('[data-duration]').forEach((btn) => {
    btn.onclick = () => applyTotalDuration(Number(btn.dataset.duration));
  });
  $('applyCustomDuration').onclick = () => applyTotalDuration($('customDuration').value);
  $('customDuration').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') applyTotalDuration($('customDuration').value);
  });
  $('seek').oninput = () => {
    if (state.exporting) return;
    stop();
    state.position = Number($('seek').value);
    state.current = sceneAt(state.project, state.position).i;
    renderTimeline();
    renderEditor();
    drawFrame(canvas, state.project, state.position, { preview: true });
    updateClock();
  };
  ['title', 'idea', 'kind', 'dialect', 'ratio', 'grade', 'mood', 'musicSource', 'voice'].forEach((k) => {
    $(k).addEventListener('input', () => {
      state.project[k] = $(k).value;
      if (k === 'ratio') syncSettings();
      scheduleSave();
      drawFrame(canvas, state.project, state.position, { preview: true });
    });
  });
  $('letterbox').onchange = () => {
    state.project.letterbox = $('letterbox').checked;
    scheduleSave();
    drawFrame(canvas, state.project, state.position, { preview: true });
  };
  $('musicVolume').oninput = () => {
    state.project.musicVolume = Number($('musicVolume').value);
    scheduleSave();
  };
  $('voiceSpeed').oninput = () => {
    state.project.voiceSpeed = clamp(Number($('voiceSpeed').value), 0.7, 1.2);
    scheduleSave();
  };
  $('projectName').oninput = () => {
    state.projectName = $('projectName').value.slice(0, 80);
    scheduleSave();
  };
  $('musicFile').onchange = async () => {
    const file = $('musicFile').files[0];
    if (!file) return;
    state.project.musicUpload = await blobToDataUrl(file);
    state.project.musicSource = 'upload';
    $('musicSource').value = 'upload';
    scheduleSave();
    notify('رُفعت موسيقاك وستُمزج مع المشاهد.');
  };
  $('logoFile').onchange = async () => {
    const file = $('logoFile').files[0];
    if (!file) return;
    state.project.logo = await blobToDataUrl(file);
    scheduleSave();
    drawFrame(canvas, state.project, state.position, { preview: true });
  };
  $('add').onclick = () => {
    if (state.project.scenes.length >= 40) return notify('الحد الأعلى ٤٠ مشهدًا.');
    state.project.scenes.push({
      title: 'مشهد جديد', text: 'سطر قصير هنا', voiceText: 'سطر قصير هنا',
      duration: 5, camera: 'push-in', transition: 'dissolve', textAnim: 'words', visual: 'cinematic', layout: 'hero', motif: 'documents',
    });
    scheduleSave();
    select(state.project.scenes.length - 1);
  };
  $('export').onclick = runExport;
  $('saveJson').onclick = () => {
    try {
      const payload = JSON.stringify({ name: state.projectName, project: state.project }, null, 2);
      download(new Blob([payload], { type: 'application/json' }), `${fileName()}.json`);
      notify('حُفظت نسخة المشروع JSON.');
    } catch (e) {
      notify('تعذّر حفظ نسخة المشروع: ' + (e.message || e));
    }
  };
  $('importJson').onchange = async () => {
    try {
      const file = $('importJson').files[0];
      if (!file) return;
      const raw = JSON.parse(await file.text());
      const data = raw.project || raw;
      if (!(await confirmDialog('استيراد هذا الملف يستبدل المشروع الحالي على الشاشة. هل تريد المتابعة؟'))) return;
      stop();
      state.project = sanitize(data);
      state.projectName = String(raw.name || state.project.title);
      state.projectId = uid('prj');
      state.current = 0;
      state.position = 0;
      refresh();
      scheduleSave();
      await refreshProjectList();
      notify('تم استيراد المشروع.');
    } catch (e) {
      notify('تعذّر استيراد المشروع.');
    } finally {
      $('importJson').value = '';
    }
  };
  $('newProject').onclick = async () => {
    if (!(await confirmDialog('إنشاء مشروع جديد؟ سيُحفظ المشروع الحالي في قائمة مشاريعك.'))) return;
    stop();
    await saveProject(persistable());
    state.projectId = uid('prj');
    state.projectName = 'مشروع جديد';
    state.project = sanitize({
      title: 'مشروع جديد', idea: '', kind: 'promo', dialect: 'formal', ratio: 'vertical',
      grade: 'gold', mood: 'promo', letterbox: true, musicSource: 'procedural',
      scenes: [{ title: 'فكرتك هنا', text: 'اكتب سطرًا قصيرًا', voiceText: 'اكتب سطرًا قصيرًا', duration: 5, camera: 'push-in', transition: 'dissolve', textAnim: 'words', visual: 'cinematic', layout: 'hero', motif: 'documents' }],
    });
    state.current = 0;
    state.position = 0;
    refresh();
    scheduleSave();
    await refreshProjectList();
  };
  $('projectList').onchange = async () => {
    const id = $('projectList').value;
    if (id === state.projectId) return;
    await saveProject(persistable());
    const rec = await loadProject(id);
    if (!rec) return;
    stop();
    state.projectId = rec.id;
    state.projectName = rec.name;
    state.project = sanitize(rec.data);
    state.current = 0;
    state.position = 0;
    await setActiveId(id);
    refresh();
  };
  $('applyTemplate').onclick = () => applyTemplate($('template').value);
  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.onclick = () => {
      document.body.dataset.tab = btn.dataset.tab;
      document.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('active', b === btn));
    };
  });
}

async function boot() {
  bind();
  await loadFonts();
  await loadLogo('assets/durra-logo.png');
  await Promise.all([
    'assets/products/p1.webp', 'assets/products/p2.webp', 'assets/products/p3.webp',
    'assets/products/p4.webp', 'assets/products/campaign-phone.jpg', 'assets/products/rukhsa-og.jpg',
  ].map((src) => loadImage(src)));
  try {
    const active = await getActiveId();
    if (active) {
      const rec = await loadProject(active);
      if (rec?.data) {
        const titles = (rec.data.scenes || []).map((s) => s.title).join('|');
        const oldDefault = titles === 'فخامة التوثيق|سجلات جاهزة|منصات ذكية|ابدأ الآن';
        state.projectId = rec.id;
        state.projectName = rec.name || rec.data.title;
        state.project = sanitize(oldDefault ? defaultProject() : rec.data);
      }
    }
  } catch (e) {
    console.warn(e);
  }
  if (!state.project.musicSource) state.project.musicSource = 'procedural';
  refresh();
  await refreshProjectList();
  scheduleSave();
  const caps = await detectExportCaps();
  $('exportHint').textContent = caps.webcodecsVideo
    ? (caps.webcodecsAac ? 'التصدير: MP4 سلس ٣٠ إطارًا (H.264 + AAC).' : 'التصدير: H.264 ثم دمج AAC عبر الأداة الاحتياطية داخل المتصفح.')
    : 'WebCodecs غير متاح؛ سيُستخدم المسار الاحتياطي.';
  notify('التعليق الافتراضي: حامد — صوت رجالي سعودي. التسجيل والرفع يبقيان متاحين.');
  if (!speechAvailable()) notify('قراءة المتصفح غير متاحة؛ سيُستخدم صوت Piper أو التسجيل.');
  if (isAiSceneGenerationEnabled()) $('aiSlot').hidden = false;

  const params = new URLSearchParams(location.search);
  if (params.has('exportTest')) {
    window.__DURRA_READY__ = true;
    if (params.get('exportTest') === 'run') setTimeout(() => runExport(), 400);
  } else {
    window.__DURRA_READY__ = true;
  }
}

window.DurraStudio = {
  getState: () => state,
  exportNow: runExport,
  drawAt: (t) => drawFrame(canvas, state.project, t),
  synthesize: (text, opts) => synthesizeWithFallback(text, { voice: state.project.voice, speed: state.project.voiceSpeed, ...opts }),
  ensureVoice: () => ensureProjectVoice(state.project),
  applyDuration: (seconds) => applyTotalDuration(seconds),
  prepareAi: () => prepareAiScenes(),
  undoAi: () => undoAiScenes(),
};

boot();

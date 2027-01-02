/** Browser speech preview and per-scene microphone recording. */

export function speechAvailable() {
  return typeof speechSynthesis !== 'undefined';
}

export function pickArabicVoice(dialect) {
  if (!speechAvailable()) return null;
  const voices = speechSynthesis.getVoices() || [];
  const want = dialect === 'saudi' ? 'ar-SA' : dialect === 'egypt' ? 'ar-EG' : 'ar';
  return (
    voices.find((v) => v.lang === want) ||
    voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('ar')) ||
    null
  );
}

export function speakArabic(text, dialect, { rate = 0.92 } = {}) {
  if (!speechAvailable()) throw new Error('القراءة الصوتية غير متاحة في هذا المتصفح.');
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(String(text || ''));
  u.lang = dialect === 'saudi' ? 'ar-SA' : dialect === 'egypt' ? 'ar-EG' : 'ar-SA';
  u.rate = rate;
  const voice = pickArabicVoice(dialect);
  if (voice) u.voice = voice;
  speechSynthesis.speak(u);
  return u;
}

export function stopSpeak() {
  if (speechAvailable()) speechSynthesis.cancel();
}

export class SceneRecorder {
  constructor() {
    this.media = null;
    this.chunks = [];
    this.stream = null;
  }

  get recording() {
    return Boolean(this.media && this.media.state === 'recording');
  }

  async start() {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('التسجيل من الميكروفون غير مدعوم في هذا المتصفح.');
    }
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find(
      (t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t)
    );
    this.chunks = [];
    this.media = mime ? new MediaRecorder(this.stream, { mimeType: mime }) : new MediaRecorder(this.stream);
    this.media.ondataavailable = (e) => {
      if (e.data && e.data.size) this.chunks.push(e.data);
    };
    this.media.start();
  }

  stop() {
    return new Promise((resolve, reject) => {
      if (!this.media) return reject(new Error('لا يوجد تسجيل جارٍ.'));
      this.media.onstop = () => {
        const type = this.media.mimeType || 'audio/webm';
        const blob = new Blob(this.chunks, { type });
        this.cleanup();
        resolve(blob);
      };
      this.media.onerror = () => {
        this.cleanup();
        reject(new Error('تعذّر إكمال التسجيل.'));
      };
      this.media.stop();
    });
  }

  cleanup() {
    if (this.stream) this.stream.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.media = null;
    this.chunks = [];
  }
}

export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

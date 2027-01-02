# دُرّة ستوديو

أداة ثابتة عامة على [https://go.durrat-sijillat.com/studio/](https://go.durrat-sijillat.com/studio/).

- تعمل داخل المتصفح بلا خادم وبلا تسجيل دخول.
- القوالب السينمائية مجانية. خانة توليد المشاهد بالذكاء الاصطناعي موجودة في `js/ai-provider.js` ومعطّلة.
- التصدير الأساسي: WebCodecs إطارًا بإطار بمعدل ٣٠، ثم MP4 ‏(H.264 + AAC).
- إن غاب مشفّر AAC يُدمج الصوت عبر `@ffmpeg/core@0.12.10` (رخصة GPL-2.0).
- آخر ملاذ: MediaRecorder مع تنبيه واضح.
- التعليق الصوتي: Piper `ar_JO-clartts-medium` (CC BY 4.0) عبر `onnxruntime-web@1.20.1` و`piper-wasm`. النموذج يُحمَّل عند أول توليد. التسجيل والرفع بديلان.

النسبة المطلوبة للصوت: Piper Arabic voice ar_JO-clartts (medium), clartts dataset ([clartts.com](https://www.clartts.com/)), CC BY 4.0.

المشاريع تُحفظ محليًا في IndexedDB ويمكن تصديرها واستيرادها كملف JSON.

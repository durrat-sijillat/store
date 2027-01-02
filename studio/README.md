# دُرّة ستوديو

أداة ثابتة عامة على [https://go.durrat-sijillat.com/studio/](https://go.durrat-sijillat.com/studio/).

- تعمل داخل المتصفح بلا تسجيل دخول. الصور والتسجيلات تبقى محلية. نص التعليق يُرسل لخدمة التوليد الصوتي.
- القوالب السينمائية مجانية. خانة توليد المشاهد بالذكاء الاصطناعي موجودة في `js/ai-provider.js` ومعطّلة.
- التصدير الأساسي: WebCodecs إطارًا بإطار بمعدل ٣٠، ثم MP4 ‏(H.264 + AAC).
- إن غاب مشفّر AAC يُدمج الصوت عبر `@ffmpeg/core@0.12.10` (رخصة GPL-2.0).
- آخر ملاذ: MediaRecorder مع تنبيه واضح.
- التعليق الصوتي الافتراضي: Microsoft Azure AI Speech، حامد `ar-SA-HamedNeural` أو سارة `ar-SA-ZariyahNeural`، عبر وسيط الأداة. السرعة ٠٫٩ تُرسل كنسبة `-8%`.
- الصوت الاحتياطي عند انقطاع الاتصال: Piper `ar_JO-clartts-medium` (CC BY 4.0) عبر `onnxruntime-web@1.20.1` و`piper-wasm`. التسجيل والرفع يبقيان لهما الأولوية.
- أزرار المدة توزّع ١٥ أو ٣٠ أو ٤٥ ثانية أو دقيقة على المشاهد حسب طول سطر التعليق، مع حد ٢–٢٠ ثانية لكل مشهد ودون قطع الكلام.

النسبة المطلوبة للصوت الاحتياطي: Piper Arabic voice ar_JO-clartts (medium), clartts dataset ([clartts.com](https://www.clartts.com/)), CC BY 4.0.

المشاريع تُحفظ محليًا في IndexedDB ويمكن تصديرها واستيرادها كملف JSON.

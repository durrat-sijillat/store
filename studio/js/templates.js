/** Ready cinematic templates with real Arabic copy. No freelance document numbers. */

const scene = ( partial ) => ({
  camera: 'push-in',
  transition: 'dissolve',
  textAnim: 'words',
  visual: 'cinematic',
  image: null,
  video: null,
  logo: null,
  voiceAudio: null,
  voiceMime: null,
  ...partial,
});

export const TEMPLATES = [
  {
    id: 'store-promo',
    name: 'ترويج المتجر',
    blurb: 'دُرّة السجلات — فخامة التوثيق الرقمي',
    project: {
      title: 'دُرّة السجلات',
      idea: 'ترويج متجر دُرّة السجلات للسجلات المدرسية والمنصات التعليمية.',
      kind: 'promo',
      dialect: 'formal',
      ratio: 'vertical',
      grade: 'gold',
      mood: 'luxury',
      letterbox: true,
      scenes: [
        scene({ title: 'فخامة التوثيق', text: 'دُرّة السجلات', voiceText: 'دُرَّةُ السِّجِلَّات. فَخَامَةُ التَّوْثِيقِ الرَّقْمِيّ.', duration: 5, camera: 'push-in', textAnim: 'shimmer', visual: 'cinematic' }),
        scene({ title: 'سجلات جاهزة', text: 'سجلات مدرسية جاهزة', voiceText: 'سِجِلَّاتٌ مَدْرَسِيَّةٌ جَاهِزَةٌ لِلْمُعَلِّمِ وَالْمَدْرَسَة.', duration: 5, camera: 'pan', transition: 'leak', visual: 'cinematic' }),
        scene({ title: 'منصات ذكية', text: 'منصات تختصر وقتك', voiceText: 'مَنَصَّاتٌ تَعْلِيمِيَّةٌ تَخْتَصِرُ وَقْتَكَ.', duration: 5, camera: 'orbit', transition: 'shimmer', textAnim: 'mask' }),
        scene({ title: 'ابدأ الآن', text: 'durrat-sijillat.com', voiceText: 'زُورُوا دُرَّةَ السِّجِلَّات.', duration: 5, camera: 'pull-out', transition: 'dissolve', visual: 'endcard', textAnim: 'shimmer' }),
      ],
    },
  },
  {
    id: 'product-ad',
    name: 'إعلان منتج',
    blurb: 'منصة أو ملف رقمي بهوية فاخرة',
    project: {
      title: 'إعلان منتج دُرّة',
      idea: 'إعلان قصير لمنتج رقمي من دُرّة السجلات.',
      kind: 'promo',
      dialect: 'saudi',
      ratio: 'vertical',
      grade: 'navy',
      mood: 'inspire',
      letterbox: true,
      scenes: [
        scene({ title: 'وقت أقل', text: 'خلّ الإنجاز أهدأ', voiceText: 'تَبْغَى تُنْجِز بِدُون تَشَتُّت؟', duration: 4, camera: 'push-in' }),
        scene({ title: 'ملف جاهز', text: 'افتح وعدّل مباشرة', voiceText: 'مَلَفٌّ جَاهِز، تَفْتَحُهُ وَتُعَدِّلُهُ مُبَاشَرَة.', duration: 5, camera: 'pan', transition: 'slide', visual: 'phone' }),
        scene({ title: 'نتيجة أوضح', text: 'تنظيم يليق بعملك', voiceText: 'تَنْظِيمٌ يَلِيقُ بِعَمَلِك.', duration: 5, camera: 'orbit', transition: 'zoomblur', textAnim: 'mask' }),
        scene({ title: 'دُرّة السجلات', text: 'durrat-sijillat.com', voiceText: 'دُرَّةُ السِّجِلَّات.', duration: 4, visual: 'endcard', camera: 'pull-out', textAnim: 'shimmer' }),
      ],
    },
  },
  {
    id: 'school-note',
    name: 'إعلان مدرسي',
    blurb: 'تنويه هادئ لأولياء الأمور',
    project: {
      title: 'تنويه مدرسي',
      idea: 'إعلان مدرسي قصير لأولياء الأمور.',
      kind: 'story',
      dialect: 'formal',
      ratio: 'vertical',
      grade: 'pearl',
      mood: 'calm',
      letterbox: false,
      scenes: [
        scene({ title: 'أولياء الأمور', text: 'تنويه لطيف هذا الأسبوع', voiceText: 'أَوْلِيَاءَ الأُمُورِ الْكِرَام، تَنْوِيهٌ لَطِيف.', duration: 5, camera: 'push-in', textAnim: 'mask' }),
        scene({ title: 'الموعد', text: 'الحضور في الموعد', voiceText: 'نَرْجُو الْحُضُورَ فِي الْمَوْعِدِ الْمُحَدَّد.', duration: 5, camera: 'pan', transition: 'dissolve' }),
        scene({ title: 'معًا', text: 'شاكرين تعاونكم', voiceText: 'شَاكِرِينَ تَعَاوُنَكُمُ الدَّائِم.', duration: 5, camera: 'pull-out', transition: 'shimmer', visual: 'endcard' }),
      ],
    },
  },
  {
    id: 'tips',
    name: 'نصيحة تعليمية',
    blurb: 'ثلاث ومضات قصيرة للمعلم',
    project: {
      title: 'ومضة للمعلم',
      idea: 'نصيحة تعليمية قصيرة بإيقاع هادئ.',
      kind: 'explainer',
      dialect: 'formal',
      ratio: 'vertical',
      grade: 'teal',
      mood: 'inspire',
      letterbox: true,
      scenes: [
        scene({ title: 'قبل الحصة', text: 'حدّد هدفًا واحدًا', voiceText: 'قَبْلَ الْحِصَّة: حَدِّدْ هَدَفًا وَاحِدًا.', duration: 5, camera: 'push-in' }),
        scene({ title: 'أثناء الشرح', text: 'مثال ثم تدريب', voiceText: 'اثْنِ الْمِثَالَ بِتَدْرِيبٍ قَصِير.', duration: 5, camera: 'pan', transition: 'slide', textAnim: 'words' }),
        scene({ title: 'بعد الحصة', text: 'راجع في دقيقة', voiceText: 'بَعْدَ الْحِصَّة: رَاجِعْ فِي دَقِيقَة.', duration: 5, camera: 'orbit', transition: 'leak' }),
        scene({ title: 'دُرّة السجلات', text: 'أدوات تعينك', voiceText: 'دُرَّةُ السِّجِلَّات تُعِينُكَ عَلَى التَّنْظِيم.', duration: 4, visual: 'endcard', textAnim: 'shimmer' }),
      ],
    },
  },
  {
    id: 'exam-countdown',
    name: 'عدّ تنازلي للاختبار',
    blurb: 'إيقاع هادئ قبل يوم الاختبار',
    project: {
      title: 'قبل الاختبار',
      idea: 'تذكير هادئ بالاستعداد للاختبار.',
      kind: 'explainer',
      dialect: 'formal',
      ratio: 'vertical',
      grade: 'navy',
      mood: 'energy',
      letterbox: true,
      scenes: [
        scene({ title: 'ثلاثة أيام', text: 'راجع الملخص فقط', voiceText: 'بَقِيَتْ ثَلَاثَةُ أَيَّام. رَاجِعِ الْمُلَخَّص.', duration: 4, camera: 'push-in', textAnim: 'shimmer' }),
        scene({ title: 'ليلة الاختبار', text: 'نم مبكرًا بهدوء', voiceText: 'لَيْلَةَ الاخْتِبَار: نَمْ مُبَكِّرًا.', duration: 4, camera: 'pan', transition: 'dissolve' }),
        scene({ title: 'صباح الغد', text: 'ثقة وخطوة ثابتة', voiceText: 'صَبَاحَ الْغَد: ثِقَةٌ وَخُطْوَةٌ ثَابِتَة.', duration: 5, camera: 'orbit', transition: 'zoomblur', textAnim: 'mask' }),
        scene({ title: 'بالتوفيق', text: 'دُرّة السجلات', voiceText: 'بِالتَّوْفِيق.', duration: 4, visual: 'endcard', camera: 'pull-out' }),
      ],
    },
  },
  {
    id: 'offer',
    name: 'عرض خاص',
    blurb: 'بطاقة عرض بلا أسعار مختلقة',
    project: {
      title: 'عرض دُرّة',
      idea: 'بطاقة عرض أنيقة دون اختلاق أسعار.',
      kind: 'promo',
      dialect: 'saudi',
      ratio: 'vertical',
      grade: 'gold',
      mood: 'luxury',
      letterbox: true,
      scenes: [
        scene({ title: 'لفترة محدودة', text: 'عرض يستحق النظر', voiceText: 'عَرْضٌ يَسْتَحِقُّ النَّظَر.', duration: 4, camera: 'push-in', textAnim: 'shimmer' }),
        scene({ title: 'اختر ما يناسبك', text: 'ملفات ومنصات جاهزة', voiceText: 'مَلَفَّاتٌ وَمَنَصَّاتٌ جَاهِزَة.', duration: 5, camera: 'pan', transition: 'leak' }),
        scene({ title: 'اطلب الآن', text: 'durrat-sijillat.com', voiceText: 'اطْلُبِ الآن مِنْ دُرَّةِ السِّجِلَّات.', duration: 5, visual: 'endcard', camera: 'pull-out', textAnim: 'mask' }),
      ],
    },
  },
  {
    id: 'testimonial',
    name: 'شهادة عميل',
    blurb: 'اقتباس هادئ بإطار فاخر',
    project: {
      title: 'قالوا عن دُرّة',
      idea: 'شهادة قصيرة بأسلوب سينمائي.',
      kind: 'story',
      dialect: 'formal',
      ratio: 'vertical',
      grade: 'pearl',
      mood: 'calm',
      letterbox: true,
      scenes: [
        scene({ title: 'من الميدان', text: '«وفّرت عليّ ساعات»', voiceText: 'قَالَتْ مُعَلِّمَة: وَفَّرَتْ عَلَيَّ سَاعَات.', duration: 5, camera: 'push-in', textAnim: 'mask' }),
        scene({ title: 'الأثر', text: 'تنظيم أوضح للفصل', voiceText: 'صَارَ التَّنْظِيمُ أَوْضَحَ فِي الْفَصْل.', duration: 5, camera: 'orbit', transition: 'shimmer' }),
        scene({ title: 'دُرّة السجلات', text: 'فخامة التوثيق', voiceText: 'دُرَّةُ السِّجِلَّات.', duration: 4, visual: 'endcard', textAnim: 'shimmer' }),
      ],
    },
  },
];

export function cloneTemplate(id) {
  const t = TEMPLATES.find((x) => x.id === id) || TEMPLATES[0];
  return JSON.parse(JSON.stringify(t.project));
}

export function defaultProject() {
  return cloneTemplate('store-promo');
}

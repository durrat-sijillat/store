/** Rich default templates. Product art is bundled from the public store catalog. */

const P = {
  health: 'assets/products/p1.webp',
  student: 'assets/products/p2.webp',
  activity: 'assets/products/p3.webp',
  science: 'assets/products/p4.webp',
  phone: 'assets/products/campaign-phone.jpg',
  rukhsa: 'assets/products/rukhsa-og.jpg',
};

const scene = (partial) => ({
  camera: 'push-in',
  transition: 'dissolve',
  textAnim: 'words',
  visual: 'cinematic',
  layout: 'hero',
  motif: 'documents',
  image: null,
  video: null,
  logo: null,
  voiceAudio: null,
  voiceMime: null,
  counterTo: null,
  counterLabel: '',
  ...partial,
});

export const TEMPLATES = [
  {
    id: 'store-promo',
    name: 'ترويج المتجر',
    blurb: 'دُرّة السجلات — فخامة التوثيق الرقمي',
    project: {
      title: 'دُرّة السجلات', idea: 'ترويج متجر دُرّة السجلات.', kind: 'promo', dialect: 'formal',
      ratio: 'vertical', grade: 'gold', mood: 'promo', letterbox: true,
      scenes: [
        scene({ title: 'فخامة التوثيق', text: 'دُرّة السجلات', voiceText: 'دُرَّةُ السِّجِلَّاتِ فَخَامَةُ التَّوْثِيقْ', duration: 5, layout: 'hero', motif: 'star', camera: 'push-in' }),
        scene({ title: 'سجلات مدرسية جاهزة', text: 'سجلات مدرسية جاهزة', voiceText: 'سِجِلَّاتٌ مَدْرَسِيَّةٌ جَاهِزَةْ', duration: 5, layout: 'product', image: P.health, motif: 'documents', camera: 'pan', transition: 'leak' }),
        scene({ title: 'منصات ذكية', text: 'منصات تختصر وقتك', voiceText: 'مَنَصَّاتٌ ذَكِيَّةٌ تَخْتَصِرُ وَقْتَكْ', duration: 5, layout: 'phone', image: P.phone, motif: 'chart', camera: 'orbit', transition: 'shimmer' }),
        scene({ title: 'ابدأ الآن', text: 'durrat-sijillat.com', voiceText: 'زُورُوا دُرَّةَ السِّجِلَّاتِ', duration: 5, visual: 'endcard', layout: 'endcard', camera: 'pull-out', transition: 'dissolve' }),
      ],
    },
  },
  {
    id: 'product-ad',
    name: 'إعلان منتج',
    blurb: 'منتج حقيقي من المتجر',
    project: {
      title: 'إعلان منتج دُرّة', idea: 'إعلان قصير لمنتج رقمي.', kind: 'promo', dialect: 'saudi',
      ratio: 'vertical', grade: 'navy', mood: 'promo', letterbox: true,
      scenes: [
        scene({ title: 'وقت أقل', text: 'خلّ الإنجاز أهدأ', voiceText: 'أَنْجِزْ بِهُدُوءٍ وَوُضُوحْ', duration: 4, layout: 'hero', motif: 'clock', camera: 'push-in' }),
        scene({ title: 'ملف جاهز', text: 'افتح وعدّل مباشرة', voiceText: 'مَلَفٌّ جَاهِزٌ لِلتَّعْدِيلْ', duration: 5, layout: 'product', image: P.activity, camera: 'pan', transition: 'slide' }),
        scene({ title: 'نتيجة أوضح', text: 'تنظيم يليق بعملك', voiceText: 'تَنْظِيمٌ يَلِيقُ بِعَمَلِكْ', duration: 5, layout: 'hero', motif: 'check', image: P.student, camera: 'orbit', transition: 'zoomblur' }),
        scene({ title: 'دُرّة السجلات', text: 'durrat-sijillat.com', voiceText: 'دُرَّةُ السِّجِلَّاتِ الآنْ', duration: 4, visual: 'endcard', layout: 'endcard', camera: 'pull-out' }),
      ],
    },
  },
  {
    id: 'school-note',
    name: 'إعلان مدرسي',
    blurb: 'تنويه هادئ لأولياء الأمور',
    project: {
      title: 'تنويه مدرسي', idea: 'إعلان مدرسي قصير.', kind: 'story', dialect: 'formal',
      ratio: 'vertical', grade: 'pearl', mood: 'calm', letterbox: false,
      scenes: [
        scene({ title: 'أولياء الأمور', text: 'تنويه لطيف هذا الأسبوع', voiceText: 'تَنْوِيهٌ لَطِيفٌ هَذَا الأُسْبُوعَ', duration: 5, layout: 'hero', motif: 'book', camera: 'push-in' }),
        scene({ title: 'الموعد', text: 'الحضور في الموعد', voiceText: 'الْحُضُورُ فِي الْمَوْعِدِ', duration: 5, layout: 'counter', counterTo: 1, counterLabel: 'موعد واحد واضح', motif: 'clock', camera: 'pan' }),
        scene({ title: 'معًا', text: 'شاكرين تعاونكم', voiceText: 'شَاكِرِينَ تَعَاوُنَكُمُ الدَّائِمَ', duration: 5, visual: 'endcard', layout: 'endcard', camera: 'pull-out', transition: 'shimmer' }),
      ],
    },
  },
  {
    id: 'tips',
    name: 'نصيحة تعليمية',
    blurb: 'ثلاث ومضات قصيرة للمعلم',
    project: {
      title: 'ومضة للمعلم', idea: 'نصيحة تعليمية قصيرة.', kind: 'explainer', dialect: 'formal',
      ratio: 'vertical', grade: 'teal', mood: 'inspire', letterbox: true,
      scenes: [
        scene({ title: 'قبل الحصة', text: 'حدّد هدفًا واحدًا', voiceText: 'حَدِّدْ هَدَفًا وَاحِدًا', duration: 5, layout: 'hero', motif: 'check', camera: 'push-in' }),
        scene({ title: 'أثناء الشرح', text: 'مثال ثم تدريب', voiceText: 'مِثَالٌ ثُمَّ تَدْرِيبٌ قَصِيرٌ', duration: 5, layout: 'product', image: P.science, motif: 'book', camera: 'pan', transition: 'slide' }),
        scene({ title: 'بعد الحصة', text: 'راجع في دقيقة', voiceText: 'رَاجِعْ فِي دَقِيقَةٍ', duration: 5, layout: 'counter', counterTo: 1, counterLabel: 'دقيقة مراجعة', motif: 'clock', camera: 'orbit', transition: 'leak' }),
        scene({ title: 'دُرّة السجلات', text: 'أدوات تعينك', voiceText: 'أَدَوَاتٌ تُعِينُكَ عَلَى التَّنْظِيمِ', duration: 4, visual: 'endcard', layout: 'endcard' }),
      ],
    },
  },
  {
    id: 'exam-countdown',
    name: 'عدّ تنازلي للاختبار',
    blurb: 'إيقاع هادئ قبل يوم الاختبار',
    project: {
      title: 'قبل الاختبار', idea: 'تذكير هادئ بالاستعداد للاختبار.', kind: 'explainer', dialect: 'formal',
      ratio: 'vertical', grade: 'navy', mood: 'energy', letterbox: true,
      scenes: [
        scene({ title: 'ثلاثة أيام', text: 'راجع الملخص فقط', voiceText: 'بَقِيَتْ ثَلَاثَةُ أَيَّامٍ', duration: 4, layout: 'counter', counterTo: 3, counterLabel: 'أيام حتى الاختبار', camera: 'push-in' }),
        scene({ title: 'ليلة الاختبار', text: 'نم مبكرًا بهدوء', voiceText: 'نَمْ مُبَكِّرًا بِهُدُوءٍ', duration: 4, layout: 'hero', motif: 'clock', camera: 'pan', transition: 'dissolve' }),
        scene({ title: 'صباح الغد', text: 'ثقة وخطوة ثابتة', voiceText: 'ثِقَةٌ وَخُطْوَةٌ ثَابِتَةٌ', duration: 5, layout: 'product', image: P.rukhsa, motif: 'check', camera: 'orbit', transition: 'zoomblur' }),
        scene({ title: 'بالتوفيق', text: 'دُرّة السجلات', voiceText: 'بِالتَّوْفِيقِ يَا أَبْطَالُ', duration: 4, visual: 'endcard', layout: 'endcard', camera: 'pull-out' }),
      ],
    },
  },
  {
    id: 'offer',
    name: 'عرض خاص',
    blurb: 'بطاقة عرض بلا أسعار مختلقة',
    project: {
      title: 'عرض دُرّة', idea: 'بطاقة عرض أنيقة.', kind: 'promo', dialect: 'saudi',
      ratio: 'vertical', grade: 'gold', mood: 'promo', letterbox: true,
      scenes: [
        scene({ title: 'لفترة محدودة', text: 'عرض يستحق النظر', voiceText: 'عَرْضٌ يَسْتَحِقُّ النَّظَرْ', duration: 4, layout: 'hero', motif: 'gift', camera: 'push-in' }),
        scene({ title: 'اختر ما يناسبك', text: 'ملفات ومنصات جاهزة', voiceText: 'مَلَفَّاتٌ وَمَنَصَّاتٌ جَاهِزَةْ', duration: 5, layout: 'product', image: P.health, camera: 'pan', transition: 'leak' }),
        scene({ title: 'اطلب الآن', text: 'durrat-sijillat.com', voiceText: 'اُطْلُبِ الآنَ مِنْ دُرَّةِ السِّجِلَّاتِ', duration: 5, visual: 'endcard', layout: 'endcard', camera: 'pull-out' }),
      ],
    },
  },
  {
    id: 'testimonial',
    name: 'شهادة عميل',
    blurb: 'اقتباس هادئ بإطار فاخر',
    project: {
      title: 'قالوا عن دُرّة', idea: 'شهادة قصيرة.', kind: 'story', dialect: 'formal',
      ratio: 'vertical', grade: 'pearl', mood: 'calm', letterbox: true,
      scenes: [
        scene({ title: 'من الميدان', text: '«وفّرت عليّ ساعات»', voiceText: 'وَفَّرَتْ عَلَيَّ سَاعَاتٍ', duration: 5, layout: 'hero', motif: 'quote', camera: 'push-in' }),
        scene({ title: 'الأثر', text: 'تنظيم أوضح للفصل', voiceText: 'تَنْظِيمٌ أَوْضَحُ لِلْفَصْلِ', duration: 5, layout: 'product', image: P.student, motif: 'chart', camera: 'orbit', transition: 'shimmer' }),
        scene({ title: 'دُرّة السجلات', text: 'فخامة التوثيق', voiceText: 'دُرَّةُ السِّجِلَّاتِ فَخَامَةُ التَّوْثِيقْ', duration: 4, visual: 'endcard', layout: 'endcard' }),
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

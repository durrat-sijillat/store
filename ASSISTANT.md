# مساعد التسوق — دُرّة السجلات

ودجت ثابتة في الصفحة الرئيسية (`index.html`) تساعد الزائر يوصل للمنتج المناسب بكم ضغطة. تقرأ كتالوج `#catalog-data` نفسه، فأي منتج يُضاف للكتالوج يظهر في البحث والمسارات تلقائياً.

## التجربة قبل الإطلاق

المساعد **مخفي عن الزوار**. يظهر فقط إذا:

1. فُتح الرابط مع `?assistant=1`، مثل:
   `https://go.durrat-sijillat.com/?assistant=1`
2. أو سبق تفعيله في نفس المتصفح (يُحفظ في `localStorage` بالمفتاح `durra-assistant`).

لإخفائه مرة أخرى من نفس المتصفح: `?assistant=0`.

## تشغيله لكل الزوار

في `assistant.js` غيّر سطراً واحداً:

```js
var ASSISTANT_PUBLIC = false;
```

إلى:

```js
var ASSISTANT_PUBLIC = true;
```

ثم انشر `main` كالمعتاد (GitHub Pages).

## التتبع

الموقع حالياً بلا أداة تحليلات، لذلك لم تُضف أي خدمة خارجية. إذا أُضيف لاحقاً Google Analytics (`gtag`) أو `dataLayer` أو Plausible، المساعد يرسل تلقائياً:

- `assistant_open`
- `assistant_choice`
- `assistant_product_click`

بدون أي مفاتيح أو خدمات مدفوعة.

## الملفات

- `assistant.js` — المنطق، العلم، البحث العربي، المسارات
- `assistant.css` — الواجهة (كريمي / كحلي / ذهبي، عربي RTL)

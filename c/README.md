# صفحات الحملات — Campaign landing pages

صفحات هبوط خفيفة لكل عميل، تُبنى من ملف إعداد واحد بدون إطار عمل.  
Lightweight per-client landing pages rendered from one JSON config, with no framework.

التجربة الأولى لمتجر دُرّة السجلات:  
Pilot page: [https://go.durrat-sijillat.com/c/exams/](https://go.durrat-sijillat.com/c/exams/)

لا تُضف صفحات الحملات إلى قائمة الموقع أو إلى `sitemap.xml`. الصفحات تستخدم `noindex`.  
Do not add campaign pages to site navigation or `sitemap.xml`. Pages are `noindex`.

---

## كيف تنشئ صفحة عميل جديدة

1. انسخ مجلد القالب إلى مسار العميل:

```bash
cp -R c/_template c/client-slug
```

2. عدّل `c/client-slug/config.json`:
   - `slug` واسم المتجر والشعار
   - `theme` و`layout` واختياريًا `accent`
   - العنوان والنقاط والصور والمنتجات الحقيقية مع الأسعار المؤكدة
   - رابط الدعوة ورقم واتساب والرسالة الجاهزة
   - اترك `offerText` و`endDate` فارغين إن لم يوجد عرض أو تاريخ انتهاء حقيقي

3. حدّث وسوم المشاركة في `c/client-slug/index.html`:
   - `title` و`description`
   - `canonical` و`og:url` إلى `https://go.durrat-sijillat.com/c/client-slug/`
   - `og:image` و`twitter:image` بصورة حقيقية (منتج أو شعار)، وليس صورة بديلة

4. عاين الصفحة محليًا ثم على الرابط:

`https://go.durrat-sijillat.com/c/client-slug/`

5. لمعاينة المظهر مع العميل افتح:

`https://go.durrat-sijillat.com/c/client-slug/?pick=1`

اللوحة تظهر فقط مع `?pick=1`. الزائر العادي لا يراها.

---

## How to create a new client page

1. Copy the template folder:

```bash
cp -R c/_template c/client-slug
```

2. Edit `c/client-slug/config.json` with the store name, logo, real products, prices, CTA, and WhatsApp details. Keep `offerText` and `endDate` empty unless the offer and deadline are real.

3. Update share tags in `c/client-slug/index.html` (`title`, canonical/`og:url`, and a real `og:image`).

4. Open ` /c/client-slug/ ` after publishing. Use `?pick=1` only when choosing the look with the client.

---

## المظهر الجاهز — Theme presets

العميل يختار ثيمًا جاهزًا. لا يوجد محرر حر حتى تبقى كل صفحة متناسقة.

| `theme` | الوصف | Description |
|---|---|---|
| `luxury` | كريمي / كحلي / ذهبي — الافتراضي | Cream, navy, gold (default) |
| `dark` | داكن أنيق | Dark elegant |
| `clean` | أبيض بسيط | Clean white minimal |
| `fresh` | تجزئة مشرقة | Fresh bright retail |
| `soft` | ناعم أنثوي | Soft feminine |
| `sporty` | رياضي جريء | Bold sporty |

كل ثيم يضبط الألوان، نقش الخلفية، شكل البطاقات، استدارة الزوايا، شكل الأزرار، وخط العناوين.

Each preset sets colors, background pattern, card style, corner radius, button style, and heading font.

### التخطيط — Layout

| `layout` | المعنى |
|---|---|
| `hero-first` | الواجهة ثم المنتجات (افتراضي للحملات من تيك توك) |
| `products-first` | المنتجات تظهر مباشرة بعد عنوان مختصر |
| `offer-first` | شريط العرض/العنوان أولًا ثم المنتجات |

### لون التمييز — Accent

`accent` اختياري، مثل لون شعار العميل: `"accent": "#0F6F8C"`.  
اتركه فارغًا لاستخدام لون الثيم.

بعد المعاينة اضغط **نسخ الإعدادات** والصق المقطع في `config.json`:

```json
{
  "theme": "luxury",
  "layout": "hero-first"
}
```

---

## حقول الإعداد — Config fields

- `storeName`, `logo`, `theme`, `layout`, `accent`
- `hero.headline`, `hero.subline`, `points`
- `banners[]` صور حقيقية
- `video.mp4` و`video.poster` اختياريان؛ اتركهما فارغين إن لم يوجد فيديو
- `products[]`: `title`, `image`, `price`, `url`, و`oldPrice` اختياري
- `cta.label`, `cta.url`
- `whatsapp.number`, `whatsapp.message`
- `offerText` اختياري
- `endDate` اختياري (تاريخ حقيقي). العدّاد يظهر فقط عند وجود تاريخ

لا تخترع أسعارًا. إذا تعذر تأكيد السعر من المتجر، احذف البطاقة.  
Never invent prices. Drop a card if the live price cannot be confirmed.

---

## التتبع — Tracking

كل رابط صادر إلى متجر سلة يحمل:

`utm_source=campaign_page&utm_medium=landing&utm_campaign=<slug>`

أحداث GA4 (مع `campaign_slug`):

- `campaign_view`
- `campaign_product_click` (+ `product_name`)
- `campaign_cta_click`
- `campaign_whatsapp_click`

---

## الملفات — Files

- `c/campaign.css` — الأنماط والثيمات
- `c/campaign.js` — قراءة الإعداد، الرسم، التتبع، ولوحة `?pick=1`
- `c/_template/` — نقطة البداية لعميل جديد
- `c/exams/` — حملة الاختبارات المركزية والنهائية ف1
- `c/assets/durra-logo.png` — شعار دُرّة السجلات

/* دُرّة السجلات — مساعد تسوق ثابت بلا خادم.
   العلم: المساعد مخفي إلا مع ?assistant=1 (يُحفظ في المتصفح).
   للتفعيل للجميع: غيّر ASSISTANT_PUBLIC إلى true في السطر التالي. */
(function () {
  "use strict";

  var ASSISTANT_PUBLIC = true;
  var STORE_KEY = "durra-assistant";
  var WA = "https://wa.me/966566498424";
  var MAX_CARDS = 6;

  function qsFlag() {
    try {
      var q = new URLSearchParams(location.search);
      if (q.get("assistant") === "1") {
        try { localStorage.setItem(STORE_KEY, "1"); } catch (e) {}
        return true;
      }
      if (q.get("assistant") === "0") {
        try { localStorage.removeItem(STORE_KEY); } catch (e) {}
        return false;
      }
      return localStorage.getItem(STORE_KEY) === "1";
    } catch (e) {
      return false;
    }
  }

  if (!ASSISTANT_PUBLIC && !qsFlag()) return;

  function track(name, payload) {
    try {
      if (typeof window.gtag === "function") window.gtag("event", name, payload || {});
      else if (window.dataLayer && typeof window.dataLayer.push === "function") {
        window.dataLayer.push(Object.assign({ event: name }, payload || {}));
      } else if (typeof window.plausible === "function") {
        window.plausible(name, { props: payload || {} });
      }
    } catch (e) {}
  }

  function norm(s) {
    return String(s || "")
      .toLowerCase()
      .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
      .replace(/[أإآٱ]/g, "ا")
      .replace(/ة/g, "ه")
      .replace(/ى/g, "ي")
      .replace(/ؤ/g, "و")
      .replace(/ئ/g, "ي")
      .replace(/[^\u0600-\u06FFa-z0-9]+/g, " ")
      .trim();
  }

  var STOP = { في: 1, من: 1, عن: 1, علي: 1, ابي: 1, ابغي: 1, ابيه: 1, ابحث: 1 };
  var SYN = {
    اعمال: "عمل", عمل: "عمل",
    مشاريع: "مشروع", مشروع: "مشروع",
    نماذج: "نموذج", نموذج: "نموذج",
    خطابات: "خطاب", خطاب: "خطاب",
    سجلات: "سجل", سجل: "سجل",
    اختبارات: "اختبار", اختبار: "اختبار",
    عقود: "عقد", عقد: "عقد",
    ملازم: "ملزمه", ملزمه: "ملزمه",
    سيره: "cv", cv: "cv"
  };
  var CAMP_URL = "https://durrat-sijillat.com/-/c921636025?utm_source=showcase&utm_medium=assistant";
  var PICK_URL = "/c/exams/?pick=1";

  function stemToken(t) {
    t = String(t || "");
    if (t.charAt(0) === "و" && t.length - 1 >= 3) t = t.slice(1);
    var prefs = ["بال", "فال", "لل", "ال"];
    for (var i = 0; i < prefs.length; i++) {
      var p = prefs[i];
      if (t.indexOf(p) === 0 && t.length - p.length >= 3) {
        t = t.slice(p.length);
        break;
      }
    }
    return SYN[t] || t;
  }

  function tokensOf(s) {
    return norm(s).split(" ").filter(Boolean).map(stemToken).filter(function (t) {
      return t && !STOP[t];
    });
  }

  function tokenHit(token, bag) {
    if (!token) return false;
    if (bag.indexOf(token) >= 0) return true;
    if (token.length < 4) return false;
    for (var i = 0; i < bag.length; i++) {
      if (bag[i].length >= 4 && (bag[i].indexOf(token) === 0 || token.indexOf(bag[i]) === 0)) return true;
    }
    return false;
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function fmt(n) {
    return (Math.round(Number(n) * 100) / 100).toLocaleString("en-US");
  }

  function safeText(s) {
    return String(s || "").replace(/FL-\d+/gi, "").replace(/وثيقه?\s*عمل\s*حر/g, "").trim();
  }

  var catalogEl = document.getElementById("catalog-data");
  if (!catalogEl) return;
  var products;
  try {
    products = JSON.parse(catalogEl.textContent).products || [];
  } catch (e) {
    return;
  }

  products.forEach(function (p) {
    p.n = safeText(p.n);
    p._s = norm([p.n, p.c, p.k || "", p.d || ""].join(" "));
    p._n = norm(p.n);
    p._toks = tokensOf([p.n, p.c, p.k || "", p.d || ""].join(" "));
    p._ntoks = tokensOf(p.n);
  });

  var PATHS = [
    { id: "teacher", label: "معلم / معلمة", q: "وش تحتاج في عملك التعليمي؟" },
    { id: "student", label: "طالب أو ولي أمر", q: "لأي مرحلة تبحث؟" },
    { id: "letters", label: "خطابات ومعاريض", q: "وش نوع الخطاب أو المعروض؟" },
    { id: "platforms", label: "منصات تعليمية", q: "أي منصة تناسبك؟" },
    { id: "business", label: "أعمال ومشاريع", q: "وش نوع الخدمة أو النموذج؟" },
    { id: "design", label: "تصميم وتطوير", q: "وش تبغى نصمم أو نطور؟" },
    { id: "court", label: "مذكرات قضائية", q: "تبغى خدمة تنسيق ولا قالب جاهز؟" }
  ];

  function has(n, words) {
    for (var i = 0; i < words.length; i++) if (n.indexOf(norm(words[i])) >= 0) return true;
    return false;
  }

  function audiences(p) {
    var n = p._s;
    var c = p.c;
    var a = {};
    function add(id) { a[id] = 1; }

    if (c === "السجلات" || c === "تنفيذ الاستراتيجيات" || c === "الأداء الوظيفي" || c === "البرامج" || c === "حسب الطلب" || c === "الباقات والبرامج" || c === "الخدمات التعليمية" || c === "نافس المتوسط") add("teacher");
    if (c === "الملازم" || c === "الاختبارات المركزية" || c === "القدرات" || c === "التحصيلي" || c === "تدريبات موهبة" || c === "نافس المتوسط") add("student");
    if (c === "الإنجليزي") {
      if (has(n, ["معلم", "كفايات"])) add("teacher");
      else if (has(n, ["اشتراك", "متقن"])) add("platforms");
      else add("student");
    }
    if (c === "خطابات ومعاريض" || c === "المعاملات الحكومية") add("letters");
    if ((c === "خدمات الأفراد" || c === "نماذج الأعمال والمشاريع") && has(n, ["خطاب", "معروض", "معاريض"])) add("letters");
    if (c === "المنصات والتطبيقات المدرسية" || c === "منصات نافس" || has(p._n, ["منصه", "اشتراك"])) add("platforms");
    if (c === "نماذج الأعمال والمشاريع" || c === "السيرة الذاتية" || c === "خدمات الأفراد" || c === "منتجات أخرى") add("business");
    if (c === "خدمات التصميم والتطوير حسب الطلب" || has(n, ["تصميم متجر", "تصميم وتطوير", "موشن"])) add("design");
    if (c === "خدمات مكتبية" || (c === "الكتابة والصياغة" && has(n, ["صحيف", "لائح", "مذكر", "دعو", "ناجز"]))) add("court");
    if (c === "الكتابة والصياغة" && has(n, ["بحث"])) { add("teacher"); add("student"); }
    if (c === "الخدمات التعليمية" && has(n, ["طالب"])) add("student");
    if (!Object.keys(a).length) add("business");
    return a;
  }

  function stageOf(p) {
    var n = p._s;
    if (p.c === "تدريبات موهبة" || has(n, ["موهبه"])) return "موهبة";
    if (has(n, ["متوسط"])) return "متوسط";
    if (p.c === "القدرات" || p.c === "التحصيلي" || has(n, ["ثانوي", "تحصيلي", "قدرات", "toefl", "ielts", "step", "duolingo"])) return "ثانوي وقدرات";
    if (p.c === "الملازم" || p.c === "الاختبارات المركزية" || has(n, ["ابتدائي"])) return "ابتدائي";
    return "";
  }

  function gradeOf(p) {
    var n = p._s;
    var pairs = [
      ["ثالث متوسط", "الثالث المتوسط"],
      ["ثاني متوسط", "الثاني المتوسط"],
      ["اول متوسط", "الأول المتوسط"],
      ["سادس", "السادس الابتدائي"],
      ["خامس", "الخامس الابتدائي"],
      ["رابع", "الرابع الابتدائي"],
      ["ثالث", "الثالث الابتدائي"],
      ["ثاني", "الثاني الابتدائي"],
      ["اول", "الأول الابتدائي"]
    ];
    if (has(n, ["متوسط"])) {
      if (has(n, ["ثالث"])) return "الثالث المتوسط";
      if (has(n, ["ثاني"])) return "الثاني المتوسط";
      if (has(n, ["اول", "أول"])) return "الأول المتوسط";
    }
    for (var i = 0; i < pairs.length; i++) {
      if (n.indexOf(norm(pairs[i][0])) >= 0) return pairs[i][1];
    }
    return "";
  }

  function subjectOf(p) {
    var n = p._s;
    if (has(n, ["رياضيات"])) return "الرياضيات";
    if (has(n, ["علوم"])) return "العلوم";
    if (has(n, ["لغتي", "لغه عربي", "عربي"])) return "لغتي";
    if (has(n, ["انجليزي", "english", "super goal", "top goal", "we can", "mega goal"])) return "الإنجليزي";
    if (has(n, ["فيزياء"])) return "الفيزياء";
    if (has(n, ["كيمياء"])) return "الكيمياء";
    if (has(n, ["احياء"])) return "الأحياء";
    return "";
  }

  function kindOf(p) {
    var c = p.c, n = p._s;
    if (c === "السجلات" || has(p._n, ["سجل"])) return "سجلات وملفات";
    if (c === "تنفيذ الاستراتيجيات" || has(n, ["استراتيجيه"])) return "استراتيجيات تدريس";
    if (c === "الأداء الوظيفي" || has(n, ["اداء وظيفي", "ملف الانجاز"])) return "الأداء الوظيفي";
    if (c === "البرامج" || has(n, ["برنامج "])) return "برامج مدرسية";
    if (c === "الباقات والبرامج" || c === "نافس المتوسط" || c === "منصات نافس" || has(n, ["نافس"])) return "نافس وخطط مدرسية";
    if (c === "الملازم") return "ملازم مراجعة";
    if (c === "الاختبارات المركزية") return "اختبارات مركزية";
    if (c === "تدريبات موهبة") return "تدريبات موهبة";
    if (c === "القدرات" || c === "التحصيلي") return "قدرات وتحصيلي";
    if (c === "خطابات ومعاريض") return has(n, ["حسب طلبك"]) ? "كتابة حسب الطلب" : "نماذج معاريض جاهزة";
    if (c === "المعاملات الحكومية") return "معاملات حكومية";
    if (has(n, ["خطاب"])) return "خطابات رسمية";
    if (c === "المنصات والتطبيقات المدرسية" || c === "منصات نافس" || has(p._n, ["منصه", "اشتراك"])) return "منصات واشتراكات";
    if (c === "السيرة الذاتية") return "سيرة ذاتية";
    if (c === "خدمات الأفراد") return "خدمات الأفراد";
    if (c === "نماذج الأعمال والمشاريع" || c === "منتجات أخرى") return "نماذج أعمال";
    if (c === "خدمات التصميم والتطوير حسب الطلب") return "تصميم وتطوير";
    if (c === "خدمات مكتبية") return "خدمة تنسيق قضائي";
    if (c === "الكتابة والصياغة") return "قوالب وكتابة";
    if (c === "الخدمات التعليمية") return "خدمات تعليمية";
    if (c === "حسب الطلب") return "ملفات حسب الطلب";
    if (c === "الإنجليزي") return "إنجليزي";
    return c;
  }

  products.forEach(function (p) {
    p._aud = audiences(p);
    p._stage = stageOf(p);
    p._grade = gradeOf(p);
    p._subj = subjectOf(p);
    p._kind = kindOf(p);
  });

  function uniq(list) {
    var seen = {}, out = [];
    list.forEach(function (x) {
      if (!x || seen[x]) return;
      seen[x] = 1;
      out.push(x);
    });
    return out;
  }

  function filterBy(list, fn) {
    return list.filter(fn);
  }

  function rank(list) {
    return list.slice().sort(function (a, b) {
      var as = a.b && a.b > a.p ? 1 : 0;
      var bs = b.b && b.b > b.p ? 1 : 0;
      if (bs !== as) return bs - as;
      var ap = /باقه|حزمه|حقيبه/.test(a._n) ? 1 : 0;
      var bp = /باقه|حزمه|حقيبه/.test(b._n) ? 1 : 0;
      if (bp !== ap) return bp - ap;
      return (a.p || 0) - (b.p || 0);
    });
  }

  function searchAll(q) {
    var terms = tokensOf(q);
    if (!terms.length) return [];
    var scored = [];
    products.forEach(function (p) {
      var matched = 0;
      var nameHits = 0;
      terms.forEach(function (t) {
        var inAll = tokenHit(t, p._toks) || p._s.indexOf(t) >= 0;
        var inName = tokenHit(t, p._ntoks) || p._n.indexOf(t) >= 0;
        if (inAll || inName) matched++;
        if (inName) nameHits++;
      });
      if (!matched) return;
      var score = matched * 12 + nameHits * 5;
      if (matched === terms.length) score += 8;
      if (p._n.indexOf(norm(q)) >= 0) score += 6;
      scored.push({ p: p, score: score });
    });
    scored.sort(function (a, b) { return b.score - a.score || a.p.p - b.p.p; });
    return scored.map(function (x) { return x.p; });
  }

  function sameTokens(a, b) {
    if (a.length !== b.length || !a.length) return false;
    var aa = a.slice().sort().join(" ");
    var bb = b.slice().sort().join(" ");
    return aa === bb;
  }

  function containsAll(hay, needles) {
    return needles.every(function (t) { return hay.indexOf(t) >= 0; });
  }

  function isCampaignQuery(q) {
    var n = norm(q);
    var toks = tokensOf(q);
    if (toks.indexOf("اعلان") >= 0) return true;
    if (n.indexOf("صفحه حمله") >= 0 || n.indexOf("صفحه هبوط") >= 0) return true;
    if (n.indexOf("تسويق متجر") >= 0) return true;
    if (toks.indexOf("حمله") >= 0 && (toks.indexOf("صفحه") >= 0 || toks.indexOf("اعلان") >= 0 || toks.length <= 2)) return true;
    return false;
  }

  function routeQuery(q) {
    var qt = tokensOf(q);
    if (!qt.length) return null;
    var i, path, cat, kind;
    for (i = 0; i < PATHS.length; i++) {
      path = PATHS[i];
      if (sameTokens(qt, tokensOf(path.label)) || sameTokens(qt, tokensOf(path.label.replace("/", " ")))) {
        return { type: "path", id: path.id };
      }
    }
    var cats = uniq(products.map(function (p) { return p.c; }));
    for (i = 0; i < cats.length; i++) {
      cat = cats[i];
      var ct = tokensOf(cat);
      if (sameTokens(qt, ct) || (qt.length >= 2 && containsAll(ct, qt) && qt.length >= ct.length - 1)) {
        return { type: "category", id: cat };
      }
    }
    var kinds = uniq(products.map(function (p) { return p._kind; }));
    for (i = 0; i < kinds.length; i++) {
      kind = kinds[i];
      if (sameTokens(qt, tokensOf(kind))) return { type: "kind", id: kind };
    }
    return null;
  }

  var state = {
    open: false,
    stack: [],
    pool: products.slice(),
    asked: {},
    mode: "guide",
    shown: MAX_CARDS,
    route: null
  };

  var root, fab, panel, body, input;

  function el(html) {
    var d = document.createElement("div");
    d.innerHTML = html;
    return d.firstElementChild;
  }

  function renderCampaignCard() {
    return '<div class="dsa-cards"><article class="dsa-card dsa-campaign">'
      + "<div><h3>صفحة حملة إعلانية لمتجرك</h3>"
      + '<p class="dsa-empty">اختر تصميمك من 6 تصاميم فاخرة — من 149 ريال</p>'
      + '<a class="dsa-buy" href="' + CAMP_URL + '" target="_blank" rel="noopener" data-id="campaign-pages">عرض الخدمة</a> '
      + '<a class="dsa-buy" href="' + PICK_URL + '" data-id="campaign-pick">جرّب التصاميم</a>'
      + "</div></article></div>";
  }

  function renderCards(list, note) {
    var ranked = state.mode === "search" ? list : rank(list);
    var show = ranked.slice(0, state.shown || MAX_CARDS);
    var html = "";
    if (note) html += '<p class="dsa-msg">' + esc(note) + "</p>";
    if (!show.length) {
      html += '<p class="dsa-empty">ما لقيت نتائج مطابقة. جرّب كلمة ثانية أو اختر مسار من البداية.</p>';
    } else {
      html += '<div class="dsa-cards">';
      show.forEach(function (p) {
        var disc = p.b && p.b > p.p;
        html += '<article class="dsa-card">'
          + '<img src="' + esc(p.img) + '" alt="" loading="lazy" decoding="async">'
          + "<div><h3>" + esc(safeText(p.n)) + "</h3>"
          + '<div class="dsa-price"><span class="now">' + fmt(p.p) + " ر.س</span>"
          + (disc ? '<span class="was">' + fmt(p.b) + " ر.س</span>" : "")
          + "</div>"
          + '<a class="dsa-buy" href="' + esc(p.u) + '" target="_blank" rel="noopener" data-id="' + esc(p.id) + '">عرض المنتج</a>'
          + "</div></article>";
      });
      html += "</div>";
      if (ranked.length > show.length) {
        html += '<button type="button" class="dsa-more" data-more="1">عرض المزيد</button>';
      }
    }
    return html;
  }

  function choiceButtons(items) {
    return '<div class="dsa-choices">' + items.map(function (it) {
      return '<button type="button" class="dsa-choice" data-val="' + esc(it.id) + '">' + esc(it.label) + "</button>";
    }).join("") + "</div>";
  }

  function currentPath() {
    return state.stack[0] && state.stack[0].path;
  }

  function orderedVals(pool, getter, order) {
    var vals = uniq(pool.map(getter)).filter(Boolean);
    if (order && order.length) {
      vals.sort(function (a, b) {
        var ia = order.indexOf(a); if (ia < 0) ia = 99;
        var ib = order.indexOf(b); if (ib < 0) ib = 99;
        return ia - ib;
      });
    }
    return vals;
  }

  function questionFrom(pool, key, q, getter, order) {
    var vals = orderedVals(pool, getter, order);
    if (vals.length < 2) return null;
    return { key: key, q: q, options: vals.map(function (v) { return { id: v, label: v }; }) };
  }

  function nextQuestion() {
    var pool = state.pool;
    if (pool.length <= MAX_CARDS) return null;
    if (state.stack.length >= 3) return null;
    var path = currentPath();
    var q = null;

    if (path === "student") {
      if (!state.asked.stage) q = questionFrom(pool, "stage", "لأي مرحلة تبحث؟", function (p) { return p._stage; }, ["ابتدائي", "متوسط", "ثانوي وقدرات", "موهبة"]);
      if (!q && !state.asked.grade) q = questionFrom(pool, "grade", "أي صف؟", function (p) { return p._grade; }, ["الأول الابتدائي", "الثاني الابتدائي", "الثالث الابتدائي", "الرابع الابتدائي", "الخامس الابتدائي", "السادس الابتدائي", "الأول المتوسط", "الثاني المتوسط", "الثالث المتوسط"]);
      if (!q && !state.asked.kind) q = questionFrom(pool, "kind", "وش النوع اللي تبيه؟", function (p) { return p._kind; }, ["ملازم مراجعة", "اختبارات مركزية", "نافس وخطط مدرسية", "تدريبات موهبة", "قدرات وتحصيلي", "إنجليزي"]);
      if (!q && !state.asked.subject) q = questionFrom(pool, "subject", "أي مادة؟", function (p) { return p._subj; }, ["الرياضيات", "العلوم", "لغتي", "الإنجليزي"]);
      return q;
    }

    if (path === "letters") {
      if (!state.asked.kind) q = questionFrom(pool, "kind", "وش نوع الخطاب أو المعروض؟", function (p) { return p._kind; }, ["نماذج معاريض جاهزة", "كتابة حسب الطلب", "معاملات حكومية", "خطابات رسمية"]);
      return q;
    }

    if (path === "court") {
      if (!state.asked.kind) q = questionFrom(pool, "kind", "تبغى خدمة تنسيق ولا قالب جاهز؟", function (p) { return p._kind; }, ["خدمة تنسيق قضائي", "قوالب وكتابة"]);
      return q;
    }

    if (path === "teacher") {
      if (!state.asked.kind) q = questionFrom(pool, "kind", "وش تحتاج في عملك التعليمي؟", function (p) { return p._kind; }, ["سجلات وملفات", "استراتيجيات تدريس", "الأداء الوظيفي", "برامج مدرسية", "نافس وخطط مدرسية", "خدمات تعليمية", "منصات واشتراكات", "ملفات حسب الطلب", "قوالب وكتابة", "إنجليزي"]);
      return q;
    }

    if (path === "platforms") {
      if (!state.asked.kind) {
        return {
          key: "kind",
          q: "أي منصة تناسبك؟",
          options: [
            { id: "platforms-students", label: "منصات الطلاب والمعلمين" },
            { id: "platforms-school", label: "منصات الإدارة والمدرسة" },
            { id: "platforms-roles", label: "منصات الأدوار" },
            { id: "نافس وخطط مدرسية", label: "نافس وخطط مدرسية" }
          ]
        };
      }
      return q;
    }

    if (path === "business") {
      if (!state.asked.kind) q = questionFrom(pool, "kind", "وش نوع الخدمة أو النموذج؟", function (p) { return p._kind; }, ["نماذج أعمال", "سيرة ذاتية", "خدمات الأفراد", "خطابات رسمية", "تصميم وتطوير"]);
      return q;
    }

    if (!state.asked.kind) q = questionFrom(pool, "kind", "وش النوع اللي تبيه؟", function (p) { return p._kind; });
    return q;
  }

  function paint() {
    var html = "";
    if (state.stack.length) {
      html += '<button type="button" class="dsa-back" data-back="1">→ رجوع</button>';
    }

    if (state.mode === "search") {
      var q = input.value.trim();
      html += '<div class="dsa-msg">نتائج البحث عن «' + esc(q) + "»</div>";
      if (isCampaignQuery(q)) {
        html += '<div class="dsa-msg">خدمة صفحات الحملات والهبوط لمتجرك:</div>';
        html += renderCampaignCard();
        body.innerHTML = html;
        return;
      }
      if (state.route && state.route.type === "path") {
        var path = PATHS.filter(function (p) { return p.id === state.route.id; })[0];
        html += '<div class="dsa-msg">' + esc(path ? path.q : "وش النوع اللي تبيه؟") + "</div>";
        var kinds = uniq(state.pool.map(function (p) { return p._kind; })).filter(Boolean);
        if (kinds.length >= 2 && state.pool.length > MAX_CARDS) {
          html += choiceButtons(kinds.map(function (k) { return { id: k, label: k }; }));
          body.dataset.facet = "kind";
        } else {
          html += renderCards(state.pool, "هذي أقرب المنتجات:");
        }
        body.innerHTML = html;
        return;
      }
      var found = state.route ? state.pool : searchAll(q);
      html += renderCards(found, found.length ? "هذي أقرب المنتجات لاسمك:" : "");
      body.innerHTML = html;
      return;
    }

    if (!state.stack.length) {
      html += '<div class="dsa-msg">وش تدوّر عليه؟ اختر الأقرب لك، وأوصلك للمنتج المناسب بسرعة.</div>';
      html += choiceButtons(PATHS.map(function (p) { return { id: p.id, label: p.label }; }));
      body.innerHTML = html;
      return;
    }

    var nq = nextQuestion();
    if (!nq) {
      html += '<div class="dsa-msg">هذي أقرب المنتجات حسب اختيارك:</div>';
      html += renderCards(state.pool);
      body.innerHTML = html;
      return;
    }

    html += '<div class="dsa-msg">' + esc(nq.q) + "</div>";
    html += choiceButtons(nq.options);
    body.dataset.facet = nq.key;
    body.innerHTML = html;
  }

  function resetGuide() {
    state.mode = "guide";
    state.stack = [];
    state.pool = products.slice();
    state.asked = {};
    state.shown = MAX_CARDS;
    state.route = null;
    if (input) input.value = "";
    paint();
  }

  function openPanel() {
    state.open = true;
    panel.classList.add("open");
    fab.setAttribute("aria-expanded", "true");
    track("assistant_open", { products: products.length });
    paint();
    setTimeout(function () { input.focus(); }, 50);
  }

  function closePanel() {
    state.open = false;
    panel.classList.remove("open");
    fab.setAttribute("aria-expanded", "false");
  }

  function openPlatformsSection(hash) {
    hash = hash || "#platforms";
    closePanel();
    if (location.hash !== hash) location.hash = hash;
    else if (window.__DURRA__ && typeof window.__DURRA__.restorePlatformScroll === "function") {
      window.__DURRA__.restorePlatformScroll(false);
    }
  }

  function applyChoice(val) {
    track("assistant_choice", { value: val, depth: state.stack.length });
    if (val === "platforms" || val === "منصات واشتراكات") {
      openPlatformsSection("#platforms");
      return;
    }
    if (val === "platforms-students" || val === "platforms-school" || val === "platforms-roles") {
      openPlatformsSection("#" + val);
      return;
    }
    if (!state.stack.length) {
      var path = PATHS.filter(function (p) { return p.id === val; })[0];
      if (!path) return;
      state.stack.push({ path: val, label: path.label });
      state.pool = products.filter(function (p) { return p._aud[val]; });
      state.asked = {};
      paint();
      return;
    }
    var facet = body.dataset.facet;
    if (!facet) return;
    state.asked[facet] = val;
    state.stack.push({ facet: facet, value: val });
    state.pool = state.pool.filter(function (p) {
      if (facet === "kind") return p._kind === val;
      if (facet === "stage") return p._stage === val;
      if (facet === "grade") return p._grade === val;
      if (facet === "subject") return p._subj === val;
      return true;
    });
    paint();
  }

  function goBack() {
    if (!state.stack.length) return;
    var last = state.stack.pop();
    if (last.facet) delete state.asked[last.facet];
    if (!state.stack.length) {
      state.pool = products.slice();
      state.asked = {};
    } else {
      var path = state.stack[0].path;
      var pool = products.filter(function (p) { return p._aud[path]; });
      state.stack.slice(1).forEach(function (step) {
        pool = pool.filter(function (p) {
          if (step.facet === "kind") return p._kind === step.value;
          if (step.facet === "stage") return p._stage === step.value;
          if (step.facet === "grade") return p._grade === step.value;
          if (step.facet === "subject") return p._subj === step.value;
          return true;
        });
      });
      state.pool = pool;
    }
    paint();
  }

  function mount() {
    root = document.createElement("div");
    root.className = "dsa-root";
    root.setAttribute("dir", "rtl");
    root.innerHTML = ''
      + '<button type="button" class="dsa-fab" aria-label="افتح مساعد التسوق" aria-expanded="false" aria-controls="dsaPanel">'
      + '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 6h14v9H8l-3 3z"/><path d="M9 10h6M9 13h4"/></svg>'
      + "</button>"
      + '<section class="dsa-panel" id="dsaPanel" role="dialog" aria-modal="true" aria-label="مساعد التسوق">'
      + '<div class="dsa-hd"><div class="dsa-mark" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3l2.2 4.6 5 .7-3.6 3.5.9 5.1L12 14.8 7.5 17l.9-5.1L4.8 8.3l5-.7z"/></svg></div>'
      + "<div><b>مساعد دُرّة</b><span>يوصلك للمنتج المناسب</span></div>"
      + '<div class="dsa-tools">'
      + '<button type="button" class="dsa-icon" data-reset="1" aria-label="البداية">↺</button>'
      + '<button type="button" class="dsa-icon" data-close="1" aria-label="إغلاق">×</button>'
      + "</div></div>"
      + '<div class="dsa-search"><input type="search" placeholder="ابحث: معروض، سجل المعلم، اختبارات ثالث متوسط" autocomplete="off" enterkeyhint="search" aria-label="بحث في كل المنتجات"></div>'
      + '<div class="dsa-body"></div>'
      + '<div class="dsa-foot"><a class="dsa-wa" href="' + WA + '" target="_blank" rel="noopener">ما لقيت اللي تبغاه؟ كلمنا واتساب</a></div>'
      + "</section>";
    document.body.appendChild(root);

    fab = root.querySelector(".dsa-fab");
    panel = root.querySelector(".dsa-panel");
    body = root.querySelector(".dsa-body");
    input = root.querySelector(".dsa-search input");
    fab.addEventListener("click", function () {
      if (state.open) closePanel();
      else openPanel();
    });
    root.querySelector("[data-close]").addEventListener("click", closePanel);
    root.querySelector("[data-reset]").addEventListener("click", resetGuide);
    body.addEventListener("click", function (e) {
      var back = e.target.closest("[data-back]");
      if (back) { goBack(); return; }
      var more = e.target.closest("[data-more]");
      if (more) {
        state.shown = (state.shown || MAX_CARDS) + MAX_CARDS;
        paint();
        return;
      }
      var btn = e.target.closest(".dsa-choice");
      if (btn) { applyChoice(btn.getAttribute("data-val")); return; }
      var buy = e.target.closest(".dsa-buy");
      if (buy) track("assistant_product_click", { id: buy.getAttribute("data-id") });
    });
    input.addEventListener("input", function () {
      var q = input.value.trim();
      state.shown = MAX_CARDS;
      state.route = null;
      if (!q) { state.mode = "guide"; state.stack = []; state.pool = products.slice(); paint(); return; }
      state.mode = "search";
      var routed = isCampaignQuery(q) ? null : routeQuery(q);
      state.route = routed;
      if (routed && routed.type === "path") {
        if (routed.id === "platforms") {
          openPlatformsSection("#platforms");
          return;
        }
        state.stack = [{ path: routed.id, label: routed.id }];
        state.pool = products.filter(function (p) { return p._aud[routed.id]; });
        state.asked = {};
      } else if (routed && routed.type === "category") {
        state.stack = [];
        state.pool = products.filter(function (p) { return p.c === routed.id; });
      } else if (routed && routed.type === "kind") {
        if (routed.id === "منصات واشتراكات") {
          openPlatformsSection("#platforms");
          return;
        }
        state.stack = [];
        state.pool = products.filter(function (p) { return p._kind === routed.id; });
      } else {
        state.stack = [];
        state.pool = products.slice();
      }
      paint();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && state.open) closePanel();
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();

  window.__DURRA_ASSISTANT__ = {
    count: products.length,
    public: ASSISTANT_PUBLIC,
    search: searchAll,
    paths: PATHS.map(function (p) { return p.id; }),
    coverage: function () {
      var by = {};
      PATHS.forEach(function (path) { by[path.id] = products.filter(function (p) { return p._aud[path.id]; }).length; });
      var uncovered = products.filter(function (p) { return !PATHS.some(function (path) { return p._aud[path.id]; }); }).map(function (p) { return p.id + " " + p.n; });
      return { by: by, uncovered: uncovered };
    }
  };
})();

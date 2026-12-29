(function () {
  'use strict';

  var SALLA_HOST = /(^|\.)durrat-sijillat\.com$/i;
  var THEMES = {
    luxury: { label: 'فاخر — كريمي وكحلي وذهبي', card: 'split' },
    dark: { label: 'داكن أنيق', card: 'split' },
    clean: { label: 'أبيض بسيط', card: 'outline' },
    fresh: { label: 'تجزئة مشرقة', card: 'stack' },
    soft: { label: 'ناعم أنثوي', card: 'stack' },
    sporty: { label: 'رياضي جريء', card: 'outline' }
  };
  var LAYOUTS = {
    'hero-first': 'الواجهة أولاً',
    'products-first': 'المنتجات أولاً',
    'offer-first': 'العرض أولاً'
  };

  var state = {
    cfg: null,
    slug: 'campaign',
    theme: 'luxury',
    layout: 'hero-first',
    accent: '',
    trackedView: false,
    boundClicks: false
  };

  function $(id) { return document.getElementById(id); }

  function slugFromPath() {
    var parts = location.pathname.replace(/\/+$/, '').split('/').filter(Boolean);
    var i = parts.lastIndexOf('c');
    if (i >= 0 && parts[i + 1] && parts[i + 1] !== 'assets' && parts[i + 1].indexOf('.') === -1) {
      return parts[i + 1];
    }
    return parts[parts.length - 1] || 'campaign';
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function isPickMode() {
    return /(?:\?|&)pick=1(?:&|$)/.test(location.search);
  }

  function isHex(v) {
    return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(String(v || '').trim());
  }

  function isSallaUrl(href) {
    try {
      var u = new URL(href, location.href);
      return SALLA_HOST.test(u.hostname);
    } catch (e) {
      return false;
    }
  }

  function withUtm(href, utm) {
    if (!href || !isSallaUrl(href)) return href;
    try {
      var u = new URL(href, location.href);
      u.searchParams.set('utm_source', utm.source);
      u.searchParams.set('utm_medium', utm.medium);
      u.searchParams.set('utm_campaign', utm.campaign);
      return u.toString();
    } catch (e) {
      return href;
    }
  }

  function track(name, slug, extra) {
    var payload = { campaign_slug: slug };
    if (extra) {
      Object.keys(extra).forEach(function (k) { payload[k] = extra[k]; });
    }
    if (typeof window.gtag === 'function') {
      window.gtag('event', name, payload);
    }
  }

  function applyLook(theme, layout, accent) {
    var name = THEMES[theme] ? theme : 'luxury';
    var lay = LAYOUTS[layout] ? layout : 'hero-first';
    var root = document.documentElement;
    root.setAttribute('data-theme', name);
    root.setAttribute('data-layout', lay);
    root.setAttribute('data-card', THEMES[name].card);
    root.style.removeProperty('--accent');
    root.style.removeProperty('--accent2');
    if (isHex(accent)) {
      root.style.setProperty('--accent', accent.trim());
      root.style.setProperty('--accent2', accent.trim());
    }
    var themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      var primary = getComputedStyle(root).getPropertyValue('--primary').trim();
      if (primary) themeMeta.setAttribute('content', primary);
    }
    state.theme = name;
    state.layout = lay;
    state.accent = isHex(accent) ? accent.trim() : '';
  }

  function setText(id, value) {
    var el = $(id);
    if (el) el.textContent = value || '';
  }

  function formatPrice(n) {
    if (n == null || n === '') return '';
    var num = Number(n);
    if (!isFinite(num)) return String(n);
    return num + ' ريال';
  }

  function waLink(number, message) {
    var n = String(number || '').replace(/[^\d]/g, '');
    var url = 'https://wa.me/' + n;
    if (message) url += '?text=' + encodeURIComponent(message);
    return url;
  }

  function startCountdown(endDate) {
    var box = $('countdown');
    if (!box) return;
    if (!endDate) {
      box.classList.remove('on');
      box.hidden = true;
      return;
    }
    var end = new Date(endDate);
    if (isNaN(end.getTime())) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    box.classList.add('on');
    function tick() {
      var diff = end.getTime() - Date.now();
      if (diff <= 0) {
        box.hidden = true;
        box.classList.remove('on');
        return;
      }
      var sec = Math.floor(diff / 1000);
      var days = Math.floor(sec / 86400); sec -= days * 86400;
      var hours = Math.floor(sec / 3600); sec -= hours * 3600;
      var mins = Math.floor(sec / 60); sec -= mins * 60;
      setText('cdDays', String(days));
      setText('cdHours', String(hours));
      setText('cdMins', String(mins));
      setText('cdSecs', String(sec));
      setTimeout(tick, 1000);
    }
    tick();
  }

  function syncOfferBand(cfg) {
    var offerBand = $('offerBand');
    if (!offerBand) return;
    var hasOffer = !!(cfg && cfg.offerText);
    var hasEnd = !!(cfg && cfg.endDate);
    offerBand.hidden = !(hasOffer || hasEnd || state.layout === 'offer-first');
  }

  function settingsSnippet() {
    var out = {
      theme: state.theme,
      layout: state.layout
    };
    if (state.accent) out.accent = state.accent;
    return JSON.stringify(out, null, 2);
  }

  function bindPicker() {
    if (!isPickMode()) return;
    document.body.classList.add('picking');
    var toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'pick-toggle show';
    toggle.id = 'pickToggle';
    toggle.textContent = 'اختيار المظهر';
    var panel = document.createElement('aside');
    panel.className = 'pick-panel open';
    panel.id = 'pickPanel';
    panel.setAttribute('aria-label', 'اختيار مظهر صفحة الحملة');
    var themeOpts = Object.keys(THEMES).map(function (k) {
      return '<option value="' + k + '">' + THEMES[k].label + '</option>';
    }).join('');
    var layoutOpts = Object.keys(LAYOUTS).map(function (k) {
      return '<option value="' + k + '">' + LAYOUTS[k] + '</option>';
    }).join('');
    panel.innerHTML =
      '<h2>معاينة المظهر للعميل</h2>' +
      '<label for="pickTheme">الثيم</label>' +
      '<select id="pickTheme">' + themeOpts + '</select>' +
      '<label for="pickLayout">التخطيط</label>' +
      '<select id="pickLayout">' + layoutOpts + '</select>' +
      '<label for="pickAccentText">لون التمييز (اختياري)</label>' +
      '<div class="pick-row">' +
        '<input id="pickAccent" type="color" value="#B98A2F">' +
        '<input id="pickAccentText" type="text" placeholder="#B98A2F" maxlength="7">' +
      '</div>' +
      '<button type="button" class="btn btn-gold" id="pickCopy">نسخ الإعدادات</button>' +
      '<textarea id="pickSnippet" readonly></textarea>';
    document.body.appendChild(panel);
    document.body.appendChild(toggle);

    var themeSel = $('pickTheme');
    var layoutSel = $('pickLayout');
    var accentColor = $('pickAccent');
    var accentText = $('pickAccentText');
    var snippet = $('pickSnippet');

    function syncPanel() {
      themeSel.value = state.theme;
      layoutSel.value = state.layout;
      accentText.value = state.accent || '';
      if (state.accent) accentColor.value = state.accent.length === 4
        ? '#' + state.accent[1] + state.accent[1] + state.accent[2] + state.accent[2] + state.accent[3] + state.accent[3]
        : state.accent;
      snippet.value = settingsSnippet();
    }

    function live() {
      applyLook(themeSel.value, layoutSel.value, accentText.value);
      syncOfferBand(state.cfg);
      snippet.value = settingsSnippet();
    }

    themeSel.addEventListener('change', live);
    layoutSel.addEventListener('change', live);
    accentColor.addEventListener('input', function () {
      accentText.value = accentColor.value;
      live();
    });
    accentText.addEventListener('input', live);
    $('pickCopy').addEventListener('click', function () {
      var text = settingsSnippet();
      snippet.value = text;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).catch(function () { snippet.select(); });
      } else {
        snippet.select();
      }
      $('pickCopy').textContent = 'تم النسخ';
      setTimeout(function () { $('pickCopy').textContent = 'نسخ الإعدادات'; }, 1400);
    });
    toggle.addEventListener('click', function () {
      panel.classList.toggle('open');
    });
    syncPanel();
  }

  function bindClicks() {
    if (state.boundClicks) return;
    state.boundClicks = true;
    document.addEventListener('click', function (ev) {
      var a = ev.target.closest('a');
      if (!a) return;
      if (a.hasAttribute('data-cta')) {
        track('campaign_cta_click', state.slug);
        return;
      }
      if (a.hasAttribute('data-wa')) {
        track('campaign_whatsapp_click', state.slug);
        return;
      }
      var card = a.closest('[data-product-name]');
      if (card) {
        track('campaign_product_click', state.slug, { product_name: card.getAttribute('data-product-name') });
      }
    });
  }

  function render(cfg, slug) {
    var utm = {
      source: (cfg.utm && cfg.utm.source) || 'campaign_page',
      medium: (cfg.utm && cfg.utm.medium) || 'landing',
      campaign: (cfg.utm && cfg.utm.campaign) || slug
    };

    var theme = cfg.theme || 'luxury';
    var layout = cfg.layout || 'hero-first';
    var accent = cfg.accent || '';
    if (isPickMode()) {
      var q = new URLSearchParams(location.search);
      if (q.get('theme')) theme = q.get('theme');
      if (q.get('layout')) layout = q.get('layout');
      if (q.get('accent')) accent = q.get('accent');
    }
    applyLook(theme, layout, accent);
    syncOfferBand(cfg);

    var storeName = cfg.storeName || '';
    var logo = cfg.logo || '../assets/durra-logo.png';
    document.title = (cfg.seo && cfg.seo.title) || ((cfg.hero && cfg.hero.headline) ? cfg.hero.headline + ' | ' + storeName : storeName);

    document.querySelectorAll('[data-logo]').forEach(function (img) {
      img.src = logo;
      img.alt = 'شعار ' + storeName;
    });
    document.querySelectorAll('[data-store-name]').forEach(function (el) {
      el.textContent = storeName;
    });
    setText('storeTagline', cfg.storeTagline || '');
    setText('heroHeadline', cfg.hero && cfg.hero.headline);
    setText('heroSubline', cfg.hero && cfg.hero.subline);
    setText('offerHeadline', cfg.hero && cfg.hero.headline);
    setText('productsNote', cfg.productsNote || '');

    var points = $('points');
    if (points) {
      var list = (cfg.points || []).filter(Boolean);
      points.innerHTML = list.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('');
      points.hidden = !list.length;
    }

    var ctaUrl = withUtm((cfg.cta && cfg.cta.url) || '#', utm);
    var ctaLabel = (cfg.cta && cfg.cta.label) || 'تسوق الآن';
    document.querySelectorAll('[data-cta]').forEach(function (a) {
      a.href = ctaUrl;
      a.textContent = ctaLabel;
    });

    var wa = cfg.whatsapp || {};
    var waHref = wa.number ? waLink(wa.number, wa.message) : '';
    document.querySelectorAll('[data-wa]').forEach(function (a) {
      if (!waHref) {
        a.hidden = true;
        return;
      }
      a.hidden = false;
      a.href = waHref;
      if (a.hasAttribute('data-wa-label')) a.textContent = wa.label || 'واتساب';
    });

    var banners = $('banners');
    var bannerTrack = $('bannerTrack');
    var bannerList = (cfg.banners || []).filter(function (b) { return b && (b.src || b); });
    if (banners && bannerTrack) {
      if (!bannerList.length) {
        banners.hidden = true;
      } else {
        banners.hidden = false;
        bannerTrack.innerHTML = bannerList.map(function (b) {
          var src = typeof b === 'string' ? b : b.src;
          var alt = typeof b === 'string' ? storeName : (b.alt || storeName);
          return '<img src="' + esc(src) + '" alt="' + esc(alt) + '" loading="eager" width="600" height="600">';
        }).join('');
      }
    }

    var videoSec = $('videoSec');
    var videoEl = $('campaignVideo');
    var video = cfg.video || {};
    if (videoSec && videoEl) {
      if (video.mp4) {
        videoSec.hidden = false;
        videoEl.src = video.mp4;
        if (video.poster) videoEl.setAttribute('poster', video.poster);
      } else {
        videoSec.hidden = true;
        videoEl.removeAttribute('src');
      }
    }

    var offer = $('offer');
    var offerBand = $('offerBand');
    var hasOffer = !!(cfg.offerText);
    if (offer) {
      if (hasOffer) {
        offer.hidden = false;
        offer.textContent = cfg.offerText;
      } else {
        offer.hidden = true;
        offer.textContent = '';
      }
    }
    startCountdown(cfg.endDate || '');
    syncOfferBand(cfg);

    var grid = $('productGrid');
    if (grid) {
      var products = (cfg.products || []).filter(function (p) {
        return p && p.title && p.url && p.image && p.price != null && p.price !== '';
      });
      grid.innerHTML = products.map(function (p) {
        var href = withUtm(p.url, utm);
        var old = (p.oldPrice != null && p.oldPrice !== '') ? '<span class="was">' + esc(formatPrice(p.oldPrice)) + '</span>' : '';
        return (
          '<a class="card" href="' + esc(href) + '" target="_blank" rel="noopener" data-product-name="' + esc(p.title) + '">' +
            '<span class="thumb"><img src="' + esc(p.image) + '" alt="' + esc(p.title) + '" loading="eager" width="300" height="300"></span>' +
            '<span class="body">' +
              '<h3>' + esc(p.title) + '</h3>' +
              '<span class="price"><span class="now">' + esc(formatPrice(p.price)) + '</span>' + old + '</span>' +
              '<span class="buy">عرض المنتج</span>' +
            '</span>' +
          '</a>'
        );
      }).join('');
    }

    document.querySelectorAll('a[href]').forEach(function (a) {
      var href = a.getAttribute('href');
      if (isSallaUrl(href)) a.setAttribute('href', withUtm(href, utm));
    });

    document.body.classList.add('ready');
    if (!state.trackedView) {
      state.trackedView = true;
      track('campaign_view', slug);
    }
    bindClicks();
    bindPicker();
  }

  function fail(msg) {
    var main = $('app');
    if (main) main.innerHTML = '<p class="err">' + esc(msg) + '</p>';
  }

  state.slug = slugFromPath();
  fetch('./config.json', { credentials: 'same-origin' })
    .then(function (res) {
      if (!res.ok) throw new Error('تعذر تحميل إعداد الحملة');
      return res.json();
    })
    .then(function (cfg) {
      state.cfg = cfg;
      if (cfg.slug) state.slug = cfg.slug;
      render(cfg, state.slug);
    })
    .catch(function () {
      fail('تعذر عرض صفحة الحملة حالياً.');
    });
})();

/* ==========================================================================
   Історичні легенди Дмитрушок — інтерактив публічної частини
   ========================================================================== */
(function () {
  'use strict';

  document.documentElement.classList.add('js');

  var $ = function (sel, ctx) { return (ctx || document).querySelector(sel); };
  var $$ = function (sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); };

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function pluralUk(n, one, few, many) {
    var abs = Math.abs(Number(n)) % 100;
    var last = abs % 10;
    if (abs > 10 && abs < 20) return many;
    if (last === 1) return one;
    if (last >= 2 && last <= 4) return few;
    return many;
  }

  /* ---------- Тост ---------- */
  var toastEl = null;
  var toastTimer = null;
  function showToast(message, isError) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'toast';
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = message;
    toastEl.classList.toggle('is-error', !!isError);
    toastEl.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('is-visible'); }, 2600);
  }

  /* ---------- Шапка: тінь при прокручуванні ---------- */
  var header = $('#siteHeader');
  var toTop = $('#toTop');
  var readProgress = $('#readProgress');
  var postArticle = $('.post-article');

  function onScroll() {
    var y = window.pageYOffset || document.documentElement.scrollTop || 0;
    if (header) header.classList.toggle('is-scrolled', y > 8);
    if (toTop) toTop.hidden = y < 620;
    if (readProgress && postArticle) {
      var rect = postArticle.getBoundingClientRect();
      var total = rect.height - window.innerHeight;
      var progress = total > 0 ? (-rect.top) / total : (rect.top < 0 ? 1 : 0);
      progress = Math.max(0, Math.min(1, progress));
      readProgress.style.width = (progress * 100).toFixed(2) + '%';
    }
  }
  var ticking = false;
  window.addEventListener('scroll', function () {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(function () { onScroll(); ticking = false; });
  }, { passive: true });
  window.addEventListener('resize', onScroll);
  onScroll();

  if (toTop) {
    toTop.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  /* ---------- Мобільна навігація ---------- */
  var navToggle = $('#navToggle');
  var siteNav = $('#siteNav');
  var navBackdrop = $('#navBackdrop');

  function setNav(open) {
    if (!siteNav || !navToggle) return;
    siteNav.classList.toggle('is-open', open);
    navToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    navToggle.setAttribute('aria-label', open ? 'Закрити меню' : 'Відкрити меню');
    if (navBackdrop) navBackdrop.hidden = !open;
    document.body.classList.toggle('no-scroll', open);
    if (open) closeSearch();
  }
  function closeNav() { setNav(false); }

  if (navToggle && siteNav) {
    navToggle.addEventListener('click', function () {
      setNav(!siteNav.classList.contains('is-open'));
    });
    if (navBackdrop) navBackdrop.addEventListener('click', closeNav);
    $$('.nav-link', siteNav).forEach(function (link) {
      link.addEventListener('click', function () {
        closeNav();
      });
    });
    window.addEventListener('resize', function () {
      if (window.innerWidth > 960) closeNav();
    });
  }

  /* ---------- Пошук у шапці ---------- */
  var searchToggle = $('#searchToggle');
  var searchDrawer = $('#searchDrawer');
  var searchInput = $('#headerSearchInput');

  function closeSearch() {
    if (!searchDrawer || !searchToggle) return;
    if (searchDrawer.hidden) return;
    searchDrawer.hidden = true;
    searchToggle.setAttribute('aria-expanded', 'false');
  }
  if (searchToggle && searchDrawer) {
    searchToggle.addEventListener('click', function () {
      var willOpen = searchDrawer.hidden;
      if (willOpen) {
        closeNav();
        searchDrawer.hidden = false;
        searchToggle.setAttribute('aria-expanded', 'true');
        if (searchInput) setTimeout(function () { searchInput.focus(); }, 60);
      } else {
        closeSearch();
      }
    });
  }

  /* ---------- Копіювання посилання та Web Share ---------- */
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        ok ? resolve() : reject(new Error('copy failed'));
      } catch (err) { reject(err); }
    });
  }
  $$('[data-copy-url]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var url = btn.getAttribute('data-copy-url') || window.location.href;
      var label = $('.share-btn-text', btn);
      copyText(url).then(function () {
        showToast('Посилання скопійовано');
        if (label) {
          var original = label.getAttribute('data-original') || label.textContent;
          label.setAttribute('data-original', original);
          label.textContent = 'Скопійовано!';
          setTimeout(function () { label.textContent = original; }, 2200);
        }
      }).catch(function () {
        showToast('Не вдалося скопіювати. Скопіюйте адресу з рядка браузера.', true);
      });
    });
  });

  if (navigator.share) {
    $$('[data-native-share]').forEach(function (btn) {
      btn.hidden = false;
      btn.addEventListener('click', function () {
        navigator.share({
          title: btn.getAttribute('data-share-title') || document.title,
          url: btn.getAttribute('data-share-url') || window.location.href
        }).catch(function () {});
      });
    });
  }

  /* ---------- Анімація появи ---------- */
  var revealItems = $$('.reveal');
  if (revealItems.length) {
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            io.unobserve(entry.target);
          }
        });
      }, { rootMargin: '0px 0px -36px 0px', threshold: 0.06 });
      revealItems.forEach(function (el) { io.observe(el); });
    } else {
      revealItems.forEach(function (el) { el.classList.add('is-visible'); });
    }
  }

  /* ======================================================================
     Клієнтський пошук на сторінці /poshuk/
     ====================================================================== */
  var searchRoot = $('#searchResultsRoot');
  if (searchRoot) {
    var searchForm = $('#searchPageForm');
    var searchPageInput = $('#searchPageInput');
    var searchHelpBlock = $('#searchHelpBlock');
    var searchDynamic = $('#searchDynamicResults');
    var indexUrl = searchRoot.getAttribute('data-index-url');
    var logoUrl = searchRoot.getAttribute('data-logo-url');
    var storiesUrl = searchRoot.getAttribute('data-stories-url');
    var searchPageUrl = searchRoot.getAttribute('data-search-url');
    var searchIndexCache = null;

    function loadSearchIndex() {
      if (searchIndexCache) return Promise.resolve(searchIndexCache);
      return fetch(indexUrl)
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(function (data) { searchIndexCache = Array.isArray(data) ? data : []; return searchIndexCache; });
    }

    function scorePost(item, terms) {
      var title = (item.title || '').toLowerCase();
      var cat = (item.category_name || '').toLowerCase();
      var author = (item.author_name || '').toLowerCase();
      var excerpt = (item.excerpt || '').toLowerCase();
      var body = (item.text || '').toLowerCase();
      var total = 0;
      for (var i = 0; i < terms.length; i++) {
        var t = terms[i];
        var s = 0;
        if (title.indexOf(t) !== -1) s += 10;
        if (cat.indexOf(t) !== -1) s += 5;
        if (author.indexOf(t) !== -1) s += 4;
        if (excerpt.indexOf(t) !== -1) s += 3;
        if (body.indexOf(t) !== -1) s += 1;
        if (s === 0) return 0;
        total += s;
      }
      return total;
    }

    function renderCardHtml(p) {
      var coverHtml = p.cover
        ? '<img src="' + escapeHtml(p.cover) + '" alt="" loading="lazy" decoding="async" width="640" height="420">'
        : '<span class="post-card-placeholder"><img src="' + escapeHtml(logoUrl) + '" width="56" height="56" alt=""></span>';
      var catHtml = p.category_name ? '<span class="post-card-cat">' + escapeHtml(p.category_name) + '</span>' : '';
      var playHtml = p.video_count ? '<span class="post-card-play" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22"><path fill="currentColor" d="M8 5.5v13l11-6.5-11-6.5Z"/></svg></span>' : '';
      var mediaMeta = '';
      if (p.photo_count) {
        mediaMeta = '<span class="dot" aria-hidden="true"></span><span>' + p.photo_count + ' ' + pluralUk(p.photo_count, 'світлина', 'світлини', 'світлин') + '</span>';
      } else if (p.video_count) {
        mediaMeta = '<span class="dot" aria-hidden="true"></span><span>Відео</span>';
      }
      return [
        '<article class="post-card reveal is-visible">',
        '<a class="post-card-media' + (p.cover ? '' : ' is-empty') + '" href="' + escapeHtml(p.url) + '" tabindex="-1" aria-hidden="true">',
        coverHtml, catHtml, playHtml, '</a>',
        '<div class="post-card-body">',
        '<div class="post-card-meta"><time datetime="' + escapeHtml(p.published_at) + '">' + escapeHtml(p.date_label) + '</time>' + mediaMeta + '</div>',
        '<h3 class="post-card-title"><a href="' + escapeHtml(p.url) + '">' + escapeHtml(p.title) + '</a></h3>',
        '<p class="post-card-excerpt">' + escapeHtml(p.excerpt) + '</p>',
        '<div class="post-card-foot">',
        '<a class="link-more" href="' + escapeHtml(p.url) + '" aria-label="Читати: ' + escapeHtml(p.title) + '">Читати <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></svg></a>',
        (p.author_name && p.author_name !== 'Архів села') ? '<span class="post-card-author">' + escapeHtml(p.author_name) + '</span>' : '',
        '</div></div></article>'
      ].join('');
    }

    function runSearch(rawQuery, pushHistory) {
      var q = String(rawQuery || '').trim().slice(0, 80);
      if (searchPageInput && searchPageInput.value !== q) searchPageInput.value = q;
      if (searchInput && searchInput.value !== q) searchInput.value = q;
      if (pushHistory && window.history && window.history.replaceState) {
        var nextUrl = q ? (searchPageUrl + '?q=' + encodeURIComponent(q)) : searchPageUrl;
        window.history.replaceState(null, '', nextUrl);
      }
      if (!q) {
        if (searchHelpBlock) searchHelpBlock.hidden = false;
        if (searchDynamic) { searchDynamic.hidden = true; searchDynamic.innerHTML = ''; }
        return;
      }
      if (searchHelpBlock) searchHelpBlock.hidden = true;
      if (searchDynamic) searchDynamic.hidden = false;
      if (q.length < 2) {
        searchDynamic.innerHTML = '<div class="empty-state"><img src="' + escapeHtml(logoUrl) + '" width="56" height="56" alt=""><h2>Введіть хоча б два символи</h2><p>Короткі запити дають забагато збігів. Уточніть, будь ласка, пошукове слово.</p></div>';
        return;
      }
      var terms = q.toLowerCase().split(/\s+/).filter(Boolean);
      loadSearchIndex().then(function (items) {
        var matches = [];
        for (var i = 0; i < items.length; i++) {
          var score = scorePost(items[i], terms);
          if (score > 0) matches.push({ score: score, item: items[i] });
        }
        matches.sort(function (a, b) {
          if (b.score !== a.score) return b.score - a.score;
          return String(b.item.published_at).localeCompare(String(a.item.published_at));
        });
        var summary = '<div class="search-summary"><p>За запитом <strong>«' + escapeHtml(q) + '»</strong> знайдено <strong>' + matches.length + '</strong> ' + pluralUk(matches.length, 'публікацію', 'публікації', 'публікацій') + '.</p><a class="link-inline" href="' + escapeHtml(searchPageUrl) + '" id="searchResetLink">Скинути пошук</a></div>';
        if (matches.length) {
          searchDynamic.innerHTML = summary + '<div class="post-grid archive-grid">' + matches.map(function (m) { return renderCardHtml(m.item); }).join('') + '</div>';
        } else {
          searchDynamic.innerHTML = summary + '<div class="empty-state"><img src="' + escapeHtml(logoUrl) + '" width="56" height="56" alt=""><h2>Нічого не знайдено</h2><p>Спробуйте коротший запит або інше слово. Наприклад, «храм», «школа», «хор» чи «вулиця».</p><a class="btn btn-green" href="' + escapeHtml(storiesUrl) + '">Переглянути всі історії</a></div>';
        }
        var reset = $('#searchResetLink', searchDynamic);
        if (reset) {
          reset.addEventListener('click', function (e) {
            e.preventDefault();
            runSearch('', true);
            if (searchPageInput) searchPageInput.focus();
          });
        }
      }).catch(function () {
        searchDynamic.innerHTML = '<div class="empty-state"><h2>Не вдалося завантажити індекс пошуку</h2><p>Оновіть сторінку або перейдіть до <a class="link-inline" href="' + escapeHtml(storiesUrl) + '">усіх історій</a>.</p></div>';
      });
    }

    if (searchForm && searchPageInput) {
      searchForm.addEventListener('submit', function (e) {
        e.preventDefault();
        runSearch(searchPageInput.value, true);
      });
      var debounceTimer = null;
      searchPageInput.addEventListener('input', function () {
        clearTimeout(debounceTimer);
        var val = searchPageInput.value;
        debounceTimer = setTimeout(function () { runSearch(val, true); }, 180);
      });
    }
    $$('[data-search-chip]').forEach(function (chip) {
      chip.addEventListener('click', function (e) {
        e.preventDefault();
        runSearch(chip.getAttribute('data-search-chip'), true);
      });
    });

    var params = new URLSearchParams(window.location.search);
    var initQ = params.get('q');
    if (initQ) runSearch(initQ, false);
  }

  /* ======================================================================
     Лайтбокс
     ====================================================================== */
  var triggers = $$('[data-lightbox]');
  var lb = null;
  var lbImg, lbCaption, lbCounter, lbPrev, lbNext, lbClose, lbFigure, lbStage;
  var lbItems = [];
  var lbIndex = 0;
  var lbLastFocus = null;
  var touchStartX = 0, touchStartY = 0;

  function lbIsOpen() { return !!lb && lb.classList.contains('is-open'); }

  function buildLightbox() {
    lb = document.createElement('div');
    lb.className = 'lightbox';
    lb.setAttribute('role', 'dialog');
    lb.setAttribute('aria-modal', 'true');
    lb.setAttribute('aria-label', 'Перегляд світлин');
    lb.hidden = true;
    lb.innerHTML = [
      '<button class="lightbox-close" type="button" aria-label="Закрити перегляд">',
      '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
      '</button>',
      '<div class="lightbox-stage">',
      '<button class="lightbox-nav lightbox-prev" type="button" aria-label="Попередня світлина">',
      '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
      '</button>',
      '<div class="lightbox-spinner" aria-hidden="true"></div>',
      '<figure class="lightbox-figure">',
      '<img class="lightbox-img" alt="" decoding="async">',
      '<figcaption class="lightbox-caption" aria-live="polite"></figcaption>',
      '</figure>',
      '<button class="lightbox-nav lightbox-next" type="button" aria-label="Наступна світлина">',
      '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
      '</button>',
      '</div>',
      '<div class="lightbox-bar">',
      '<span class="lightbox-counter" aria-hidden="true"></span>',
      '<span class="lightbox-hint">← → гортати · Esc закрити</span>',
      '</div>'
    ].join('');
    document.body.appendChild(lb);

    lbImg = $('.lightbox-img', lb);
    lbCaption = $('.lightbox-caption', lb);
    lbCounter = $('.lightbox-counter', lb);
    lbPrev = $('.lightbox-prev', lb);
    lbNext = $('.lightbox-next', lb);
    lbClose = $('.lightbox-close', lb);
    lbFigure = $('.lightbox-figure', lb);
    lbStage = $('.lightbox-stage', lb);

    lbClose.addEventListener('click', closeLightbox);
    lbPrev.addEventListener('click', function () { goLightbox(-1); });
    lbNext.addEventListener('click', function () { goLightbox(1); });
    lbStage.addEventListener('click', function (e) {
      if (e.target === lbStage) closeLightbox();
    });
    lb.addEventListener('click', function (e) {
      if (e.target === lb) closeLightbox();
    });

    lbFigure.addEventListener('touchstart', function (e) {
      if (!e.touches || e.touches.length !== 1) return;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    }, { passive: true });
    lbFigure.addEventListener('touchend', function (e) {
      if (!e.changedTouches || !e.changedTouches.length) return;
      var dx = e.changedTouches[0].clientX - touchStartX;
      var dy = e.changedTouches[0].clientY - touchStartY;
      if (Math.abs(dx) > 46 && Math.abs(dx) > Math.abs(dy) * 1.3) {
        goLightbox(dx < 0 ? 1 : -1);
      }
    }, { passive: true });

    lbImg.addEventListener('load', function () {
      lbImg.classList.add('is-loaded');
      lb.classList.remove('is-loading');
    });
    lbImg.addEventListener('error', function () {
      lbImg.classList.remove('is-loaded');
      lb.classList.remove('is-loading');
    });
  }

  function renderLightbox() {
    var item = lbItems[lbIndex];
    if (!item) return;
    var full = item.getAttribute('data-full') || item.getAttribute('href');
    var title = item.getAttribute('data-title') || '';
    var caption = item.getAttribute('data-caption') || '';
    var post = item.getAttribute('data-post') || '';
    var imgEl = item.querySelector('img');
    var alt = (imgEl && imgEl.getAttribute('alt')) || title || 'Світлина з архіву';

    lbImg.classList.remove('is-loaded');
    lb.classList.add('is-loading');
    lbImg.alt = alt;
    var pre = new Image();
    pre.onload = function () {
      if (lbItems[lbIndex] !== item) return;
      lbImg.src = full;
      lbImg.classList.add('is-loaded');
      lb.classList.remove('is-loading');
    };
    pre.onerror = function () { lb.classList.remove('is-loading'); };
    pre.src = full;
    if (pre.complete && pre.naturalWidth) {
      lbImg.src = full;
      lbImg.classList.add('is-loaded');
      lb.classList.remove('is-loading');
    }

    var html = '';
    if (title) html += '<strong>' + escapeHtml(title) + '</strong>';
    if (caption) html += escapeHtml(caption);
    if (post) html += (html ? '<br>' : '') + '<a href="' + escapeHtml(post) + '">Переглянути публікацію →</a>';
    lbCaption.innerHTML = html;

    lbCounter.textContent = (lbIndex + 1) + ' / ' + lbItems.length;
    var many = lbItems.length > 1;
    lbPrev.hidden = !many;
    lbNext.hidden = !many;

    if (many) {
      [lbIndex - 1, lbIndex + 1].forEach(function (i) {
        var n = lbItems[(i + lbItems.length) % lbItems.length];
        if (!n) return;
        var src = n.getAttribute('data-full') || n.getAttribute('href');
        if (src) { var im = new Image(); im.src = src; }
      });
    }
  }

  function goLightbox(step) {
    if (!lbItems.length) return;
    lbIndex = (lbIndex + step + lbItems.length) % lbItems.length;
    renderLightbox();
  }

  function openLightbox(item) {
    if (!lb) buildLightbox();
    lbItems = triggers.filter(function (el) { return !el.hidden && el.offsetParent !== null; });
    if (!lbItems.length) lbItems = triggers;
    lbIndex = Math.max(0, lbItems.indexOf(item));
    lbLastFocus = item;
    lb.hidden = false;
    document.body.classList.add('lightbox-open');
    renderLightbox();
    requestAnimationFrame(function () { lb.classList.add('is-open'); });
    setTimeout(function () { lbClose.focus(); }, 40);
  }

  function closeLightbox() {
    if (!lb || lb.hidden) return;
    lb.classList.remove('is-open');
    document.body.classList.remove('lightbox-open');
    setTimeout(function () {
      if (lb && !lb.classList.contains('is-open')) {
        lb.hidden = true;
        lbImg.removeAttribute('src');
      }
    }, 220);
    if (lbLastFocus && typeof lbLastFocus.focus === 'function') lbLastFocus.focus();
  }

  triggers.forEach(function (el) {
    el.addEventListener('click', function (e) {
      e.preventDefault();
      openLightbox(el);
    });
  });

  /* ---------- Клавіатура ---------- */
  document.addEventListener('keydown', function (e) {
    // Прихований перехід в адмінпанель: Ctrl + Shift + E (англ.) / У (укр.)
    if (!e.repeat && (e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey) {
      var k = e.key ? e.key.toLowerCase() : '';
      if (e.code === 'KeyE' || k === 'e' || k === 'у') {
        e.preventDefault();
        var baseMeta = document.querySelector('meta[name="site-base"]');
        var base = baseMeta ? (baseMeta.getAttribute('content') || '') : '';
        window.location.href = base + '/admin/';
        return;
      }
    }
    if (e.key === 'Escape') {
      if (lbIsOpen()) closeLightbox();
      if (searchDrawer && !searchDrawer.hidden) { closeSearch(); if (searchToggle) searchToggle.focus(); }
      if (siteNav && siteNav.classList.contains('is-open')) { closeNav(); if (navToggle) navToggle.focus(); }
      return;
    }
    if (!lbIsOpen()) return;
    if (e.key === 'ArrowLeft') { e.preventDefault(); goLightbox(-1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); goLightbox(1); }
    else if (e.key === 'Tab') {
      var focusables = $$('button:not([hidden]), a[href]', lb).filter(function (el) { return el.offsetParent !== null; });
      if (!focusables.length) return;
      var first = focusables[0], last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  /* ---------- Випадкова історія ---------- */
  $$('[data-random-post]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var idxUrl = btn.getAttribute('data-random-post');
      if (!idxUrl) return;
      btn.disabled = true;
      fetch(idxUrl)
        .then(function (r) { return r.json(); })
        .then(function (items) {
          if (!Array.isArray(items) || !items.length) return;
          var cur = window.location.pathname;
          var pool = items.filter(function (it) { return it.url !== cur; });
          if (!pool.length) pool = items;
          var pick = pool[Math.floor(Math.random() * pool.length)];
          if (pick && pick.url) window.location.href = pick.url;
        })
        .catch(function () { btn.disabled = false; });
    });
  });

  /* ---------- Клік поза відкритим пошуком ---------- */
  document.addEventListener('click', function (e) {
    if (!searchDrawer || searchDrawer.hidden) return;
    if (searchDrawer.contains(e.target) || (searchToggle && searchToggle.contains(e.target))) return;
    closeSearch();
  });
})();

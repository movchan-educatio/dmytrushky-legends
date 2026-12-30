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
     Пошуковий рушій (українська морфологія, нечіткий пошук, підсвічування)
     ====================================================================== */
  var sharedIndexPromise = null;

  function getIndexUrl() {
    var rootEl = $('#searchResultsRoot');
    if (rootEl && rootEl.getAttribute('data-index-url')) return rootEl.getAttribute('data-index-url');
    if (searchDrawer && searchDrawer.getAttribute('data-index-url')) return searchDrawer.getAttribute('data-index-url');
    var baseMeta = $('meta[name="site-base"]');
    var base = baseMeta ? (baseMeta.getAttribute('content') || '') : '';
    return base + '/search-index.json';
  }

  function loadSharedSearchIndex() {
    if (sharedIndexPromise) return sharedIndexPromise;
    sharedIndexPromise = fetch(getIndexUrl())
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (data) {
        var list = Array.isArray(data) ? data : [];
        return list.map(prepareSearchItem);
      })
      .catch(function (err) {
        sharedIndexPromise = null;
        throw err;
      });
    return sharedIndexPromise;
  }

  function normText(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/[’'`ʼ]/g, '')
      .replace(/ґ/g, 'г')
      .replace(/ё/g, 'е')
      .replace(/[-–—]/g, ' ')
      .replace(/[^a-zа-яіїє0-9\s]/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  var UK_ENDINGS = [
    'івського', 'івському', 'івським', 'івських', 'івська', 'івське', 'івські', 'івський',
    'ського', 'ському', 'ським', 'ських', 'ська', 'ське', 'ські', 'ський',
    'ами', 'ями', 'ові', 'еві', 'єві', 'ого', 'его', 'ому', 'ему', 'ими', 'іми',
    'ою', 'ею', 'єю', 'ов', 'ев', 'ів', 'їв', 'ей', 'ам', 'ям', 'ах', 'ях',
    'ий', 'ій', 'им', 'ім', 'их', 'іх', 'ої', 'ій', 'ок', 'ка', 'ки', 'ку', 'кі',
    'ти', 'ть', 'ся', 'сь', 'а', 'я', 'у', 'ю', 'о', 'е', 'є', 'и', 'і', 'ї', 'й', 'ь'
  ];

  function stemUk(word) {
    var w = normText(word);
    if (w.length <= 3) return w;
    for (var i = 0; i < UK_ENDINGS.length; i++) {
      var suf = UK_ENDINGS[i];
      if (w.length - suf.length >= 3 && w.slice(-suf.length) === suf) {
        return w.slice(0, -suf.length);
      }
    }
    return w;
  }

  function editDistanceMax1(a, b) {
    var la = a.length, lb = b.length;
    if (Math.abs(la - lb) > 1) return false;
    if (a === b) return true;
    var i = 0, j = 0, edits = 0;
    while (i < la && j < lb) {
      if (a.charAt(i) === b.charAt(j)) { i++; j++; continue; }
      edits++;
      if (edits > 1) return false;
      if (la > lb) i++;
      else if (lb > la) j++;
      else { i++; j++; }
    }
    if (i < la || j < lb) edits++;
    return edits <= 1;
  }

  function tokenizeField(raw) {
    var norm = normText(raw);
    if (!norm) return { norm: '', words: [], stems: [] };
    var words = norm.split(' ');
    var stems = words.map(stemUk);
    return { norm: norm, words: words, stems: stems };
  }

  function prepareSearchItem(item) {
    var titleF = tokenizeField(item.title);
    var catF = tokenizeField(item.category_name);
    var authorF = tokenizeField((item.author_name || '') + ' ' + (item.shared_author || ''));
    var excerptF = tokenizeField(item.excerpt);
    var capF = tokenizeField(item.captions || '');
    var bodyF = tokenizeField(item.text || '');
    var dateF = tokenizeField(item.date_label || '');
    return Object.assign({}, item, {
      _f: {
        title: titleF,
        cat: catF,
        author: authorF,
        excerpt: excerptF,
        cap: capF,
        body: bodyF,
        date: dateF
      }
    });
  }

  function fieldTermScore(field, term, stem, weight) {
    if (!field || !field.norm) return 0;
    if (field.norm.indexOf(term) !== -1) return weight;
    if (stem.length >= 3) {
      for (var i = 0; i < field.words.length; i++) {
        var w = field.words[i];
        var st = field.stems[i];
        if (w.indexOf(stem) === 0 || st === stem) return weight * 0.85;
      }
    }
    if (term.length >= 5) {
      for (var j = 0; j < field.words.length; j++) {
        var w2 = field.words[j];
        if (w2.length >= 4 && editDistanceMax1(term, w2)) return weight * 0.5;
        if (stem.length >= 4 && field.stems[j].length >= 4 && editDistanceMax1(stem, field.stems[j])) return weight * 0.45;
      }
    }
    return 0;
  }

  function searchItems(items, rawQuery) {
    var qNorm = normText(rawQuery);
    if (!qNorm || qNorm.length < 2) return { matches: [], terms: [], stems: [], partial: false };
    var terms = qNorm.split(' ').filter(function (w) { return w.length >= 2; });
    if (!terms.length) terms = [qNorm];
    var stems = terms.map(stemUk);

    var fullMatches = [];
    var partialMatches = [];

    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var f = it._f;
      var matchedCount = 0;
      var totalScore = 0;

      // Бонус за точну фразу
      if (terms.length > 1) {
        if (f.title.norm.indexOf(qNorm) !== -1) totalScore += 30;
        else if (f.body.norm.indexOf(qNorm) !== -1) totalScore += 12;
      }

      for (var tIdx = 0; tIdx < terms.length; tIdx++) {
        var t = terms[tIdx];
        var st = stems[tIdx];
        var s = 0;
        s += fieldTermScore(f.title, t, st, 16);
        s += fieldTermScore(f.cat, t, st, 8);
        s += fieldTermScore(f.author, t, st, 7);
        s += fieldTermScore(f.excerpt, t, st, 5);
        s += fieldTermScore(f.cap, t, st, 4);
        s += fieldTermScore(f.date, t, st, 4);
        s += fieldTermScore(f.body, t, st, 2.5);
        if (s > 0) {
          matchedCount++;
          totalScore += s;
        }
      }

      if (matchedCount === terms.length && totalScore > 0) {
        fullMatches.push({ score: totalScore, item: it });
      } else if (matchedCount > 0 && terms.length > 1) {
        partialMatches.push({ score: totalScore * (matchedCount / terms.length), item: it });
      }
    }

    var sortFn = function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return String(b.item.published_at).localeCompare(String(a.item.published_at));
    };
    fullMatches.sort(sortFn);
    if (fullMatches.length) {
      return { matches: fullMatches, terms: terms, stems: stems, partial: false };
    }
    partialMatches.sort(sortFn);
    return { matches: partialMatches, terms: terms, stems: stems, partial: partialMatches.length > 0 };
  }

  function highlightMatches(rawText, terms, stems) {
    var text = String(rawText || '');
    if (!text) return '';
    var needles = [];
    terms.concat(stems).forEach(function (w) {
      if (w && w.length >= 3 && needles.indexOf(w) === -1) needles.push(w);
    });
    if (!needles.length && terms.length) needles = terms.slice();
    if (!needles.length) return escapeHtml(text);

    // Підсвічуємо слова, які починаються на корінь або містять запит (незалежно від апострофа)
    var wordRe = /[A-Za-zА-Яа-яІіЇїЄєҐґ0-9’'`ʼ]+/g;
    var out = '';
    var last = 0;
    var m;
    while ((m = wordRe.exec(text)) !== null) {
      out += escapeHtml(text.slice(last, m.index));
      var origWord = m[0];
      var nw = normText(origWord);
      var hit = false;
      for (var i = 0; i < needles.length; i++) {
        var n = needles[i];
        if (nw.indexOf(n) !== -1 || (n.length >= 5 && nw.length >= 4 && editDistanceMax1(n, nw))) {
          hit = true;
          break;
        }
      }
      out += hit ? ('<mark class="search-hl">' + escapeHtml(origWord) + '</mark>') : escapeHtml(origWord);
      last = m.index + origWord.length;
    }
    out += escapeHtml(text.slice(last));
    return out;
  }

  function buildSnippet(item, terms, stems) {
    var excerpt = item.excerpt || '';
    var excerptNorm = normText(excerpt);
    var inExcerpt = terms.some(function (t, i) {
      var st = stems[i] || t;
      return excerptNorm.indexOf(t) !== -1 || (st.length >= 3 && excerptNorm.indexOf(st) !== -1);
    });
    if (inExcerpt || !item.text) {
      return highlightMatches(excerpt || (item.text || '').slice(0, 190), terms, stems);
    }

    // Шукаємо місце першого збігу в тексті статті або підписах до фото
    var haystack = item.text + (item.captions ? ' · ' + item.captions : '');
    var wordRe = /[A-Za-zА-Яа-яІіЇїЄєҐґ0-9’'`ʼ]+/g;
    var hitPos = -1;
    var m;
    while ((m = wordRe.exec(haystack)) !== null) {
      var nw = normText(m[0]);
      for (var i = 0; i < terms.length; i++) {
        var t = terms[i], st = stems[i] || t;
        if (nw.indexOf(t) !== -1 || (st.length >= 3 && nw.indexOf(st) === 0)) {
          hitPos = m.index;
          break;
        }
      }
      if (hitPos !== -1) break;
    }
    if (hitPos === -1) return highlightMatches(excerpt, terms, stems);

    var start = Math.max(0, hitPos - 65);
    var end = Math.min(haystack.length, hitPos + 145);
    if (start > 0) {
      var sp = haystack.indexOf(' ', start);
      if (sp !== -1 && sp < hitPos) start = sp + 1;
    }
    if (end < haystack.length) {
      var spEnd = haystack.lastIndexOf(' ', end);
      if (spEnd > hitPos) end = spEnd;
    }
    var frag = (start > 0 ? '…' : '') + haystack.slice(start, end).trim() + (end < haystack.length ? '…' : '');
    return highlightMatches(frag, terms, stems);
  }

  /* ---------- Живий пошук у шапці ---------- */
  var headerSearchLive = $('#headerSearchLive');
  if (searchDrawer && searchInput && headerSearchLive) {
    var liveTimer = null;
    var liveSelected = -1;
    var headerLogoUrl = searchDrawer.getAttribute('data-logo-url') || '';
    var headerSearchUrl = searchDrawer.getAttribute('data-search-url') || '/poshuk/';

    function renderHeaderLive(rawQuery) {
      var q = String(rawQuery || '').trim();
      liveSelected = -1;
      if (q.length < 2) {
        headerSearchLive.hidden = true;
        headerSearchLive.innerHTML = '';
        return;
      }
      loadSharedSearchIndex().then(function (items) {
        if (searchInput.value.trim() !== q) return;
        var res = searchItems(items, q);
        headerSearchLive.hidden = false;
        if (!res.matches.length) {
          headerSearchLive.innerHTML = '<div class="search-live-empty">За запитом «' + escapeHtml(q) + '» нічого не знайдено. Спробуйте інше слово, наприклад: храм, школа, вулиця, хор.</div>';
          return;
        }
        var top = res.matches.slice(0, 6);
        var listHtml = top.map(function (m) {
          var p = m.item;
          var thumb = p.cover
            ? '<span class="search-live-thumb"><img src="' + escapeHtml(p.cover) + '" alt="" width="64" height="48"></span>'
            : '<span class="search-live-thumb is-empty"><img src="' + escapeHtml(headerLogoUrl) + '" alt="" width="32" height="32"></span>';
          var meta = [p.category_name, p.date_label].filter(Boolean).join(' · ');
          return '<a class="search-live-item" href="' + escapeHtml(p.url) + '">'
            + thumb
            + '<span class="search-live-body">'
            + (meta ? '<span class="search-live-meta">' + escapeHtml(meta) + '</span>' : '')
            + '<div class="search-live-title">' + highlightMatches(p.title, res.terms, res.stems) + '</div>'
            + '<div class="search-live-snippet">' + buildSnippet(p, res.terms, res.stems) + '</div>'
            + '</span></a>';
        }).join('');
        var allHref = headerSearchUrl + '?q=' + encodeURIComponent(q);
        var countLabel = 'Знайдено ' + res.matches.length + ' ' + pluralUk(res.matches.length, 'запис', 'записи', 'записів');
        headerSearchLive.innerHTML = '<div class="search-live-list">' + listHtml + '</div>'
          + '<div class="search-live-foot"><span>' + countLabel + '</span><a class="link-more" href="' + escapeHtml(allHref) + '">Усі результати →</a></div>';
      }).catch(function () {
        headerSearchLive.hidden = true;
      });
    }

    searchInput.addEventListener('input', function () {
      clearTimeout(liveTimer);
      var val = searchInput.value;
      liveTimer = setTimeout(function () { renderHeaderLive(val); }, 110);
    });
    searchInput.addEventListener('focus', function () {
      loadSharedSearchIndex().catch(function () {});
      if (searchInput.value.trim().length >= 2) renderHeaderLive(searchInput.value);
    });
    searchInput.addEventListener('keydown', function (e) {
      if (headerSearchLive.hidden) return;
      var links = $$('.search-live-item', headerSearchLive);
      if (!links.length) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        liveSelected = (liveSelected + 1) % links.length;
        links.forEach(function (a, i) { a.classList.toggle('is-selected', i === liveSelected); });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        liveSelected = (liveSelected - 1 + links.length) % links.length;
        links.forEach(function (a, i) { a.classList.toggle('is-selected', i === liveSelected); });
      } else if (e.key === 'Enter' && liveSelected >= 0 && links[liveSelected]) {
        e.preventDefault();
        window.location.href = links[liveSelected].getAttribute('href');
      }
    });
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
    var logoUrl = searchRoot.getAttribute('data-logo-url');
    var storiesUrl = searchRoot.getAttribute('data-stories-url');
    var searchPageUrl = searchRoot.getAttribute('data-search-url');

    function renderCardHtml(p, terms, stems) {
      var coverHtml = p.cover
        ? '<img src="' + escapeHtml(p.cover) + '" alt="" loading="lazy" decoding="async" width="640" height="420">'
        : '<span class="post-card-placeholder"><img src="' + escapeHtml(logoUrl) + '" width="56" height="56" alt=""></span>';
      var catHtml = p.category_name ? '<span class="post-card-cat">' + escapeHtml(p.category_name) + '</span>' : '';
      var playHtml = p.video_count ? '<span class="post-card-play" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20"><path fill="currentColor" d="M8 5.5v13l11-6.5-11-6.5Z"/></svg></span>' : '';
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
        '<h3 class="post-card-title"><a href="' + escapeHtml(p.url) + '">' + highlightMatches(p.title, terms, stems) + '</a></h3>',
        '<p class="post-card-excerpt">' + buildSnippet(p, terms, stems) + '</p>',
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
        searchDynamic.innerHTML = '<div class="empty-state"><img src="' + escapeHtml(logoUrl) + '" width="56" height="56" alt=""><h2>Введіть хоча б два символи</h2><p>Уточніть пошукове слово — наприклад, «храм», «школа» або прізвище.</p></div>';
        return;
      }
      loadSharedSearchIndex().then(function (items) {
        var res = searchItems(items, q);
        var partialNote = res.partial ? ' (частковий збіг)' : '';
        var summary = '<div class="search-summary"><p>За запитом <strong>«' + escapeHtml(q) + '»</strong> знайдено <strong>' + res.matches.length + '</strong> ' + pluralUk(res.matches.length, 'запис', 'записи', 'записів') + partialNote + '.</p><a class="link-inline" href="' + escapeHtml(searchPageUrl) + '" id="searchResetLink">Скинути пошук</a></div>';
        if (res.matches.length) {
          searchDynamic.innerHTML = summary + '<div class="post-grid archive-grid">' + res.matches.map(function (m) { return renderCardHtml(m.item, res.terms, res.stems); }).join('') + '</div>';
        } else {
          searchDynamic.innerHTML = summary + '<div class="empty-state"><img src="' + escapeHtml(logoUrl) + '" width="56" height="56" alt=""><h2>Нічого не знайдено</h2><p>Спробуйте інше слово або форму запиту — наприклад, «храм», «школа», «хор» чи «вулиця».</p><a class="btn btn-green" href="' + escapeHtml(storiesUrl) + '">Переглянути всі історії</a></div>';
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
        debounceTimer = setTimeout(function () { runSearch(val, true); }, 140);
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

  /* ---------- Лічильник унікальних відвідувачів ---------- */
  (function initUniqueVisitorCounter() {
    var wraps = $$('[data-visitor-wrap]');
    if (!wraps.length) return;

    var nsMeta = document.querySelector('meta[name="visitor-counter-ns"]');
    var ns = (nsMeta && nsMeta.getAttribute('content') ? nsMeta.getAttribute('content').trim() : '') || 'movchan-educatio-dmytrushky-legends';
    var key = 'unique-visitors';
    var lsFlag = 'dmytrushky_uv_v1';
    var cookieFlag = 'dmytrushky_uv_v1';
    var cacheKey = 'dmytrushky_uv_val_v1';

    function formatUkNum(n) {
      try { return Number(n).toLocaleString('uk-UA'); } catch (e) { return String(n); }
    }

    function renderCount(val) {
      var n = Math.max(0, Math.floor(Number(val) || 0));
      var formatted = formatUkNum(n);
      var verb = pluralUk(n, 'сайт відвідав', 'сайт відвідали', 'сайт відвідали');
      var word = pluralUk(n, 'унікальний відвідувач', 'унікальні відвідувачі', 'унікальних відвідувачів');
      wraps.forEach(function (wrap) {
        var cEl = wrap.querySelector('[data-visitor-count]');
        var vEl = wrap.querySelector('[data-visitor-verb]');
        var wEl = wrap.querySelector('[data-visitor-word]');
        if (cEl) cEl.textContent = formatted;
        if (vEl) vEl.textContent = verb;
        if (wEl) wEl.textContent = word;
        wrap.hidden = false;
      });
    }

    function hasCookie(name) {
      return document.cookie.split(';').some(function (part) {
        return part.trim().indexOf(name + '=') === 0;
      });
    }

    function isCounted() {
      var lsOk = false;
      try { lsOk = window.localStorage && localStorage.getItem(lsFlag) === '1'; } catch (e) {}
      return lsOk || hasCookie(cookieFlag);
    }

    function markCounted() {
      try { if (window.localStorage) localStorage.setItem(lsFlag, '1'); } catch (e) {}
      try { document.cookie = cookieFlag + '=1; path=/; max-age=31536000; SameSite=Lax'; } catch (e) {}
    }

    // Миттєво показуємо кешоване значення з поточної сесії, щоб не мигало при переходах
    try {
      var cached = window.sessionStorage && sessionStorage.getItem(cacheKey);
      if (cached !== null && cached !== '' && !isNaN(Number(cached))) {
        renderCount(Number(cached));
      }
    } catch (e) {}

    var host = window.location.hostname || '';
    var isLocal = window.location.protocol === 'file:' || host === 'localhost' || host === '127.0.0.1' || host === '::1';
    var alreadyVisited = isCounted();
    var action = (!isLocal && !alreadyVisited) ? 'hit' : 'get';
    var endpoint = 'https://abacus.jasoncameron.dev/' + action + '/' + encodeURIComponent(ns) + '/' + encodeURIComponent(key);

    fetch(endpoint, { method: 'GET', mode: 'cors', cache: 'no-store' })
      .then(function (resp) {
        if (resp.status === 404 && action === 'get') return { value: 0 };
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        return resp.json();
      })
      .then(function (data) {
        if (!data || typeof data.value !== 'number') return;
        if (action === 'hit') markCounted();
        try { if (window.sessionStorage) sessionStorage.setItem(cacheKey, String(data.value)); } catch (e) {}
        renderCount(data.value);
      })
      .catch(function () {
        // Якщо сервіс тимчасово недоступний — блок залишається акуратно прихованим (або показує кеш сесії)
      });
  })();
})();

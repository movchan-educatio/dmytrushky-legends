/* ==========================================================================
   Історичні легенди Дмитрушок — Адмінпанель через GitHub API
   Повністю статична CMS для GitHub Pages: публікації, фото, відео, SEO.
   ========================================================================== */
(function () {
  'use strict';

  var CFG = Object.assign({
    owner: 'movchan-educatio',
    repo: 'dmytrushky-legends',
    branch: 'main',
    basePath: '',
    siteUrl: '',
    visitorCounterNamespace: 'movchan-educatio-dmytrushky-legends',
    dataPath: 'content/data.json',
    mediaDir: 'public/uploads/media'
  }, window.__ADMIN_CONFIG__ || {});

  var STORAGE_KEY = 'dmytrushky_gh_auth_v1';
  var root = document.getElementById('adminApp');
  var previewCache = Object.create(null);

  var state = {
    token: '',
    remember: true,
    owner: CFG.owner,
    repo: CFG.repo,
    branch: CFG.branch,
    user: null,
    data: null,
    headSha: '',
    loading: false,
    busy: false,
    flash: null,
    filterStatus: 'all',
    filterQuery: '',
    uniqueVisitors: null,
    deployStatus: null, // { kind: 'running'|'success'|'error', text, url }
    deployTimer: null,
    // Стан редактора
    editorPostId: null,
    editorMedia: [],
    deletedMediaPaths: [],
    pendingPhotos: [],
    pendingVideo: null,
    pendingPoster: null
  };

  /* ======================================================================
     Утиліти
     ====================================================================== */
  function u(p) {
    if (!p) return CFG.basePath ? CFG.basePath + '/' : '/';
    if (/^(https?:|blob:|data:)/i.test(p)) return p;
    var clean = p.charAt(0) === '/' ? p : '/' + p;
    return (CFG.basePath || '') + clean;
  }

  function rawMediaUrl(siteRelPath) {
    if (!siteRelPath) return '';
    if (previewCache[siteRelPath]) return previewCache[siteRelPath];
    var clean = siteRelPath.charAt(0) === '/' ? siteRelPath : '/' + siteRelPath;
    return 'https://raw.githubusercontent.com/' + encodeURIComponent(state.owner) + '/' + encodeURIComponent(state.repo) + '/' + encodeURIComponent(state.branch) + '/public' + clean;
  }

  function mediaImgSrc(siteRelPath) {
    if (!siteRelPath) return '';
    if (previewCache[siteRelPath]) return previewCache[siteRelPath];
    return u(siteRelPath);
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function plural(n, one, few, many) {
    var abs = Math.abs(Number(n)) % 100;
    var last = abs % 10;
    if (abs > 10 && abs < 20) return many;
    if (last === 1) return one;
    if (last >= 2 && last <= 4) return few;
    return many;
  }

  var MONTHS_UK = [
    'січня', 'лютого', 'березня', 'квітня', 'травня', 'червня',
    'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'
  ];

  function kyivParts(dateInput) {
    var d = dateInput instanceof Date ? dateInput : new Date(dateInput);
    if (isNaN(d.getTime())) return null;
    try {
      var fmt = new Intl.DateTimeFormat('uk-UA', {
        timeZone: 'Europe/Kyiv', year: 'numeric', month: 'numeric', day: 'numeric',
        hour: '2-digit', minute: '2-digit', hour12: false
      });
      var parts = {};
      fmt.formatToParts(d).forEach(function (p) { parts[p.type] = p.value; });
      return { day: Number(parts.day), month: Number(parts.month), year: Number(parts.year), hour: parts.hour, minute: parts.minute };
    } catch (_) {
      return {
        day: d.getDate(), month: d.getMonth() + 1, year: d.getFullYear(),
        hour: String(d.getHours()).padStart(2, '0'), minute: String(d.getMinutes()).padStart(2, '0')
      };
    }
  }

  function formatDateTime(iso) {
    var p = kyivParts(iso);
    if (!p) return '—';
    return p.day + ' ' + MONTHS_UK[p.month - 1] + ' ' + p.year + ', ' + p.hour + ':' + p.minute;
  }

  function toInputDateTime(iso) {
    var p = kyivParts(iso || new Date());
    if (!p) return '';
    return p.year + '-' + String(p.month).padStart(2, '0') + '-' + String(p.day).padStart(2, '0') + 'T' + p.hour + ':' + p.minute;
  }

  function fromInputDateTime(val) {
    if (!val) return new Date().toISOString();
    var d = new Date(val);
    return isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
  }

  function formatDuration(ms) {
    var total = Math.round((Number(ms) || 0) / 1000);
    if (!total) return '';
    var m = Math.floor(total / 60);
    var s = total % 60;
    return m + ':' + String(s).padStart(2, '0');
  }

  function formatSize(bytes) {
    if (bytes >= 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1).replace('.', ',') + ' МБ';
    if (bytes >= 1024) return Math.round(bytes / 1024) + ' КБ';
    return bytes + ' Б';
  }

  function slugify(input) {
    var map = {
      'а': 'a', 'б': 'b', 'в': 'v', 'г': 'h', 'ґ': 'g', 'д': 'd', 'е': 'e', 'є': 'ie', 'ж': 'zh', 'з': 'z', 'и': 'y',
      'і': 'i', 'ї': 'i', 'й': 'i', 'к': 'k', 'л': 'l', 'м': 'm', 'н': 'n', 'о': 'o', 'п': 'p', 'р': 'r', 'с': 's',
      'т': 't', 'у': 'u', 'ф': 'f', 'х': 'kh', 'ц': 'ts', 'ч': 'ch', 'ш': 'sh', 'щ': 'shch', 'ь': '', 'ю': 'iu', 'я': 'ia',
      'ы': 'y', 'э': 'e', 'ъ': '', 'ё': 'e'
    };
    return String(input || '')
      .toLowerCase()
      .replace(/[’'`ʼ]/g, '')
      .split('')
      .map(function (ch) { return map[ch] !== undefined ? map[ch] : ch; })
      .join('')
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .replace(/-{2,}/g, '-')
      .slice(0, 90) || 'post';
  }

  function stripHtml(html) {
    var div = document.createElement('div');
    div.innerHTML = html || '';
    return (div.textContent || div.innerText || '').replace(/\s+/g, ' ').trim();
  }

  function truncate(text, len) {
    len = len || 190;
    var t = String(text || '').trim();
    if (t.length <= len) return t;
    var cut = t.slice(0, len);
    var sp = cut.lastIndexOf(' ');
    return (sp > len * 0.55 ? cut.slice(0, sp) : cut).replace(/[\s,.;:—–-]+$/, '') + '…';
  }

  function readingTime(html) {
    var txt = stripHtml(html);
    var words = txt ? txt.split(/\s+/).filter(Boolean).length : 0;
    return Math.max(1, Math.round(words / 180));
  }

  function sanitizeHtml(dirty) {
    var allowed = {
      P: 1, BR: 1, H2: 1, H3: 1, H4: 1, STRONG: 1, EM: 1, U: 1, S: 1,
      BLOCKQUOTE: 1, UL: 1, OL: 1, LI: 1, A: 1, HR: 1
    };
    var tpl = document.createElement('template');
    tpl.innerHTML = String(dirty || '');

    function cleanNode(node) {
      if (node.nodeType === 3) return document.createTextNode(node.nodeValue);
      if (node.nodeType !== 1) return null;
      var tag = node.tagName.toUpperCase();
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'IFRAME' || tag === 'OBJECT') return null;
      if (tag === 'B') tag = 'STRONG';
      else if (tag === 'I') tag = 'EM';
      else if (tag === 'DIV') tag = 'P';
      else if (tag === 'H1') tag = 'H2';
      else if (tag === 'H5' || tag === 'H6') tag = 'H3';

      if (!allowed[tag]) {
        var frag = document.createDocumentFragment();
        Array.prototype.forEach.call(node.childNodes, function (ch) {
          var c = cleanNode(ch);
          if (c) frag.appendChild(c);
        });
        return frag;
      }

      var el = document.createElement(tag.toLowerCase());
      if (tag === 'A') {
        var href = (node.getAttribute('href') || '').trim();
        if (/^(https?:\/\/|mailto:|tel:|\/)/i.test(href)) {
          el.setAttribute('href', href);
          if (/^https?:\/\//i.test(href)) {
            el.setAttribute('target', '_blank');
            el.setAttribute('rel', 'noopener noreferrer nofollow');
          }
        }
      }
      Array.prototype.forEach.call(node.childNodes, function (ch) {
        var c = cleanNode(ch);
        if (c) el.appendChild(c);
      });
      if (tag === 'P' && !el.textContent.trim() && !el.querySelector('br')) return null;
      return el;
    }

    var out = document.createElement('div');
    Array.prototype.forEach.call(tpl.content.childNodes, function (ch) {
      var c = cleanNode(ch);
      if (c) out.appendChild(c);
    });
    return out.innerHTML.replace(/<p>(?:\s|&nbsp;|<br\s*\/?>)*<\/p>/gi, '').trim();
  }

  function randomId(prefix) {
    var rnd = Math.random().toString(36).slice(2, 8);
    return (prefix || 'm') + '_' + Date.now().toString(36) + '_' + rnd;
  }

  function blobToBase64(blob) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () {
        var res = String(reader.result || '');
        var idx = res.indexOf(',');
        resolve(idx >= 0 ? res.slice(idx + 1) : res);
      };
      reader.onerror = function () { reject(new Error('Не вдалося прочитати файл')); };
      reader.readAsDataURL(blob);
    });
  }

  /* ======================================================================
     Оптимізація зображень та відео у браузері
     ====================================================================== */
  function loadImageFromFile(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('Не вдалося декодувати зображення: ' + file.name)); };
      img.src = url;
    });
  }

  function canvasToBlob(canvas, mime, quality) {
    return new Promise(function (resolve) {
      canvas.toBlob(function (blob) { resolve(blob); }, mime, quality);
    });
  }

  async function processPhotoFile(file) {
    var img = await loadImageFromFile(file);
    var origW = img.naturalWidth || img.width;
    var origH = img.naturalHeight || img.height;

    // Повне зображення ≤ 1800px
    var scaleFull = Math.min(1, 1800 / Math.max(origW, origH));
    var fullW = Math.max(1, Math.round(origW * scaleFull));
    var fullH = Math.max(1, Math.round(origH * scaleFull));
    var cFull = document.createElement('canvas');
    cFull.width = fullW;
    cFull.height = fullH;
    var ctxFull = cFull.getContext('2d');
    ctxFull.fillStyle = '#ffffff';
    ctxFull.fillRect(0, 0, fullW, fullH);
    ctxFull.drawImage(img, 0, 0, fullW, fullH);
    var fullBlob = await canvasToBlob(cFull, 'image/jpeg', 0.86);

    // Мініатюра ≤ 640px (WebP, або JPEG якщо браузер не підтримує WebP)
    var scaleThumb = Math.min(1, 640 / Math.max(origW, origH));
    var thumbW = Math.max(1, Math.round(origW * scaleThumb));
    var thumbH = Math.max(1, Math.round(origH * scaleThumb));
    var cThumb = document.createElement('canvas');
    cThumb.width = thumbW;
    cThumb.height = thumbH;
    var ctxThumb = cThumb.getContext('2d');
    ctxThumb.fillStyle = '#ffffff';
    ctxThumb.fillRect(0, 0, thumbW, thumbH);
    ctxThumb.drawImage(img, 0, 0, thumbW, thumbH);
    var thumbBlob = await canvasToBlob(cThumb, 'image/webp', 0.82);
    var thumbExt = 'webp';
    if (!thumbBlob || thumbBlob.type !== 'image/webp') {
      thumbBlob = await canvasToBlob(cThumb, 'image/jpeg', 0.82);
      thumbExt = 'jpg';
    }

    var base = randomId('p');
    var fullSitePath = '/uploads/media/' + base + '.jpg';
    var thumbSitePath = '/uploads/media/' + base + '_thumb.' + thumbExt;

    previewCache[fullSitePath] = URL.createObjectURL(fullBlob);
    previewCache[thumbSitePath] = URL.createObjectURL(thumbBlob);

    return {
      width: fullW,
      height: fullH,
      fullSitePath: fullSitePath,
      thumbSitePath: thumbSitePath,
      fullRepoPath: CFG.mediaDir + '/' + base + '.jpg',
      thumbRepoPath: CFG.mediaDir + '/' + base + '_thumb.' + thumbExt,
      fullBase64: await blobToBase64(fullBlob),
      thumbBase64: await blobToBase64(thumbBlob)
    };
  }

  function inspectVideoFile(file, capturePoster) {
    return new Promise(function (resolve) {
      var url = URL.createObjectURL(file);
      var video = document.createElement('video');
      video.preload = 'metadata';
      video.muted = true;
      video.playsInline = true;
      var settled = false;

      function finish(res) {
        if (settled) return;
        settled = true;
        URL.revokeObjectURL(url);
        resolve(res);
      }

      var timer = setTimeout(function () {
        finish({ width: 0, height: 0, durationMs: 0, posterBlob: null });
      }, 8000);

      video.onloadedmetadata = function () {
        var meta = {
          width: video.videoWidth || 0,
          height: video.videoHeight || 0,
          durationMs: isFinite(video.duration) ? Math.round(video.duration * 1000) : 0,
          posterBlob: null
        };
        if (!capturePoster || !meta.width || !meta.height) {
          clearTimeout(timer);
          return finish(meta);
        }
        try {
          video.currentTime = Math.min(1.5, (video.duration || 1) / 3);
        } catch (_) {
          clearTimeout(timer);
          finish(meta);
        }
      };

      video.onseeked = function () {
        clearTimeout(timer);
        var meta = {
          width: video.videoWidth || 0,
          height: video.videoHeight || 0,
          durationMs: isFinite(video.duration) ? Math.round(video.duration * 1000) : 0,
          posterBlob: null
        };
        try {
          var scale = Math.min(1, 1280 / Math.max(meta.width, meta.height));
          var cw = Math.max(1, Math.round(meta.width * scale));
          var ch = Math.max(1, Math.round(meta.height * scale));
          var c = document.createElement('canvas');
          c.width = cw;
          c.height = ch;
          c.getContext('2d').drawImage(video, 0, 0, cw, ch);
          c.toBlob(function (blob) {
            meta.posterBlob = blob;
            finish(meta);
          }, 'image/jpeg', 0.84);
        } catch (_) {
          finish(meta);
        }
      };

      video.onerror = function () {
        clearTimeout(timer);
        finish({ width: 0, height: 0, durationMs: 0, posterBlob: null });
      };
      video.src = url;
    });
  }

  async function processPosterFile(file) {
    var img = await loadImageFromFile(file);
    var scale = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
    var w = Math.max(1, Math.round(img.naturalWidth * scale));
    var h = Math.max(1, Math.round(img.naturalHeight * scale));
    var c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    var ctx = c.getContext('2d');
    ctx.fillStyle = '#0b1a13';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return canvasToBlob(c, 'image/jpeg', 0.85);
  }

  /* ======================================================================
     GitHub API клієнт (Git Data API — один атомарний коміт)
     ====================================================================== */
  async function ghRequest(endpoint, options) {
    options = options || {};
    var url = endpoint.indexOf('http') === 0 ? endpoint : ('https://api.github.com' + endpoint);
    var headers = Object.assign({
      'Accept': 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'Authorization': 'Bearer ' + state.token
    }, options.headers || {});
    if (options.body && typeof options.body !== 'string') {
      headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(options.body);
    }
    var resp = await fetch(url, {
      method: options.method || 'GET',
      headers: headers,
      body: options.body,
      cache: 'no-store'
    });
    if (options.rawText) {
      if (!resp.ok) {
        var errTxt = await resp.text().catch(function () { return ''; });
        throw new Error('GitHub API (' + resp.status + '): ' + errTxt.slice(0, 200));
      }
      return resp.text();
    }
    var json = await resp.json().catch(function () { return {}; });
    if (!resp.ok) {
      var msg = json && json.message ? json.message : ('HTTP ' + resp.status);
      var err = new Error(msg);
      err.status = resp.status;
      throw err;
    }
    return json;
  }

  async function verifyAndLoad(token, owner, repo, branch) {
    state.token = token.trim();
    state.owner = owner.trim();
    state.repo = repo.trim();
    state.branch = branch.trim() || 'main';

    var user = await ghRequest('/user');
    var repoInfo = await ghRequest('/repos/' + encodeURIComponent(state.owner) + '/' + encodeURIComponent(state.repo));
    if (!repoInfo.permissions || !repoInfo.permissions.push) {
      throw new Error('Токен не має прав на запис у репозиторій ' + state.owner + '/' + state.repo + '. Увімкніть дозвіл Contents → Read and write.');
    }
    state.user = user;
    await reloadDataFromGitHub();
  }

  async function reloadDataFromGitHub() {
    var ref = await ghRequest('/repos/' + encodeURIComponent(state.owner) + '/' + encodeURIComponent(state.repo) + '/git/ref/heads/' + encodeURIComponent(state.branch) + '?t=' + Date.now());
    state.headSha = ref.object.sha;
    var rawText = await ghRequest(
      '/repos/' + encodeURIComponent(state.owner) + '/' + encodeURIComponent(state.repo) + '/contents/' + CFG.dataPath + '?ref=' + encodeURIComponent(state.headSha),
      { rawText: true, headers: { 'Accept': 'application/vnd.github.raw+json' } }
    );
    var parsed = JSON.parse(rawText);
    if (!parsed || !Array.isArray(parsed.posts)) {
      throw new Error('Некоректний формат файлу ' + CFG.dataPath);
    }
    state.data = parsed;
    pollDeployStatus(false);
  }

  async function commitChanges(opts) {
    var upserts = opts.upserts || [];
    var deletes = opts.deletes || [];
    var onProgress = opts.onProgress || function () {};
    var repoPrefix = '/repos/' + encodeURIComponent(state.owner) + '/' + encodeURIComponent(state.repo);

    onProgress(5, 'Підключення до GitHub…');
    var ref = await ghRequest(repoPrefix + '/git/ref/heads/' + encodeURIComponent(state.branch) + '?t=' + Date.now());
    var headSha = ref.object.sha;
    if (state.headSha && headSha !== state.headSha) {
      throw new Error('У репозиторії з’явилися новіші зміни з іншого пристрою. Натисніть «Оновити з GitHub» і повторіть збереження.');
    }

    var commitObj = await ghRequest(repoPrefix + '/git/commits/' + headSha);
    var baseTreeSha = commitObj.tree.sha;

    var existingPaths = null;
    if (deletes.length) {
      onProgress(10, 'Перевірка файлів для видалення…');
      var fullTree = await ghRequest(repoPrefix + '/git/trees/' + baseTreeSha + '?recursive=1');
      existingPaths = Object.create(null);
      (fullTree.tree || []).forEach(function (entry) { existingPaths[entry.path] = true; });
    }

    var treeItems = [];
    var totalSteps = upserts.length + 2;
    for (var i = 0; i < upserts.length; i++) {
      var item = upserts[i];
      var pct = Math.round(15 + (i / totalSteps) * 70);
      onProgress(pct, 'Завантаження у GitHub (' + (i + 1) + ' / ' + upserts.length + ')…');
      var blob = await ghRequest(repoPrefix + '/git/blobs', {
        method: 'POST',
        body: item.base64
          ? { content: item.base64, encoding: 'base64' }
          : { content: item.utf8, encoding: 'utf-8' }
      });
      treeItems.push({
        path: item.path,
        mode: '100644',
        type: 'blob',
        sha: blob.sha
      });
    }

    if (deletes.length && existingPaths) {
      deletes.forEach(function (p) {
        if (existingPaths[p]) {
          treeItems.push({ path: p, mode: '100644', type: 'blob', sha: null });
        }
      });
    }

    onProgress(88, 'Створення коміту в GitHub…');
    var newTree = await ghRequest(repoPrefix + '/git/trees', {
      method: 'POST',
      body: { base_tree: baseTreeSha, tree: treeItems }
    });
    var newCommit = await ghRequest(repoPrefix + '/git/commits', {
      method: 'POST',
      body: {
        message: opts.message || 'Оновлення контенту через адмінпанель',
        tree: newTree.sha,
        parents: [headSha]
      }
    });
    onProgress(95, 'Оновлення гілки ' + state.branch + '…');
    await ghRequest(repoPrefix + '/git/refs/heads/' + encodeURIComponent(state.branch), {
      method: 'PATCH',
      body: { sha: newCommit.sha }
    });
    state.headSha = newCommit.sha;
    onProgress(100, 'Збережено! Запускаємо оновлення сайту…');
    startDeployWatcher();
    return newCommit.sha;
  }

  async function pollDeployStatus(keepPolling) {
    if (!state.token) return;
    try {
      var res = await ghRequest('/repos/' + encodeURIComponent(state.owner) + '/' + encodeURIComponent(state.repo) + '/actions/runs?per_page=3&t=' + Date.now());
      var run = (res.workflow_runs || [])[0];
      if (!run) return;
      if (run.status === 'queued' || run.status === 'in_progress' || run.status === 'waiting') {
        state.deployStatus = {
          kind: 'running',
          text: 'GitHub Actions оновлює сайт… (зазвичай 30–60 секунд)',
          url: run.html_url
        };
        updateDeployBarDom();
        if (keepPolling) {
          clearTimeout(state.deployTimer);
          state.deployTimer = setTimeout(function () { pollDeployStatus(true); }, 5000);
        }
      } else if (run.conclusion === 'success') {
        state.deployStatus = {
          kind: 'success',
          text: 'Остання збірка сайту успішно опублікована (' + formatDateTime(run.updated_at) + ')',
          url: run.html_url
        };
        updateDeployBarDom();
        clearTimeout(state.deployTimer);
      } else if (run.conclusion === 'failure') {
        state.deployStatus = {
          kind: 'error',
          text: 'Помилка під час збірки GitHub Actions. Перегляньте журнал.',
          url: run.html_url
        };
        updateDeployBarDom();
        clearTimeout(state.deployTimer);
      }
    } catch (_) {
      // Якщо токен без Actions:Read — просто не показуємо помилку
    }
  }

  function startDeployWatcher() {
    clearTimeout(state.deployTimer);
    state.deployStatus = {
      kind: 'running',
      text: 'Зміни збережено у GitHub. Запускається оновлення сайту…',
      url: 'https://github.com/' + state.owner + '/' + state.repo + '/actions'
    };
    updateDeployBarDom();
    state.deployTimer = setTimeout(function () { pollDeployStatus(true); }, 3500);
  }

  function updateDeployBarDom() {
    var el = document.getElementById('ghDeployBar');
    if (!el || !state.deployStatus) return;
    el.className = 'gh-status-bar is-' + state.deployStatus.kind;
    el.hidden = false;
    el.innerHTML = '<span class="gh-status-main"><span class="gh-dot" aria-hidden="true"></span><span>' + esc(state.deployStatus.text) + '</span></span>'
      + (state.deployStatus.url ? '<a class="link-inline" href="' + esc(state.deployStatus.url) + '" target="_blank" rel="noopener">Деталі в GitHub Actions ↗</a>' : '');
  }

  /* ======================================================================
     Збереження сесії
     ====================================================================== */
  function saveAuth(token, owner, repo, branch, remember) {
    var payload = JSON.stringify({ token: token, owner: owner, repo: repo, branch: branch });
    try {
      localStorage.removeItem(STORAGE_KEY);
      sessionStorage.removeItem(STORAGE_KEY);
      (remember ? localStorage : sessionStorage).setItem(STORAGE_KEY, payload);
    } catch (_) {}
  }

  function loadAuth() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY) || sessionStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (_) { return null; }
  }

  function clearAuth() {
    clearTimeout(state.deployTimer);
    try {
      localStorage.removeItem(STORAGE_KEY);
      sessionStorage.removeItem(STORAGE_KEY);
    } catch (_) {}
    state.token = '';
    state.user = null;
    state.data = null;
    state.headSha = '';
    state.deployStatus = null;
  }

  /* ======================================================================
     Роутинг (hash)
     ====================================================================== */
  function getRoute() {
    var h = (window.location.hash || '#dashboard').replace(/^#/, '');
    if (h === 'new') return { name: 'new' };
    if (h === 'settings') return { name: 'settings' };
    var m = h.match(/^edit\/(\d+)$/);
    if (m) return { name: 'edit', id: Number(m[1]) };
    return { name: 'dashboard' };
  }

  function go(hash) {
    if (window.location.hash === hash) {
      render();
    } else {
      window.location.hash = hash;
    }
  }

  function setFlash(type, text) {
    state.flash = { type: type, text: text };
  }

  function statsFromData() {
    var posts = (state.data && state.data.posts) || [];
    var pub = 0, drafts = 0, photos = 0, videos = 0;
    posts.forEach(function (p) {
      if (p.published) pub++; else drafts++;
      (p.media || []).forEach(function (m) {
        if (m.type === 'image') photos++;
        else if (m.type === 'video') videos++;
      });
    });
    return {
      total: posts.length,
      published: pub,
      drafts: drafts,
      photos: photos,
      videos: videos,
      categories: ((state.data && state.data.categories) || []).length
    };
  }

  function categoryNameById(id) {
    var cats = (state.data && state.data.categories) || [];
    for (var i = 0; i < cats.length; i++) {
      if (Number(cats[i].id) === Number(id)) return cats[i].name;
    }
    return '—';
  }

  /* ======================================================================
     Рендер: сторінка входу через GitHub
     ====================================================================== */
  function renderLogin(errorMsg) {
    var tokenCreateUrl = 'https://github.com/settings/personal-access-tokens/new?name=Dmytrushky-Admin&description=Admin+panel+for+' + encodeURIComponent(state.repo);
    root.innerHTML = [
      '<div class="login-page">',
      '  <div class="login-visual">',
      '    <div class="login-visual-bg" aria-hidden="true"></div>',
      '    <div class="login-visual-content">',
      '      <a class="login-brand" href="' + esc(u('/')) + '">',
      '        <img src="' + esc(u('/img/logo-mark.webp')) + '" width="46" height="46" alt="">',
      '        <span><strong>Історичні легенди</strong><small>Дмитрушок</small></span>',
      '      </a>',
      '      <div class="login-quote">',
      '        <p class="login-eyebrow">Адмінпанель через GitHub</p>',
      '        <p class="login-title">Керуйте архівом села прямо з браузера</p>',
      '        <p class="login-text">Додавайте нові історії, форматуйте текст, завантажуйте світлини та відео — зміни зберігаються в GitHub і сайт оновлюється автоматично.</p>',
      '      </div>',
      '      <a class="login-back" href="' + esc(u('/')) + '">',
      '        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5"/><path d="m11 6-6 6 6 6"/></svg>',
      '        Повернутися на сайт',
      '      </a>',
      '    </div>',
      '  </div>',
      '  <div class="login-panel">',
      '    <form class="login-card" id="ghLoginForm" novalidate>',
      '      <img class="login-card-logo" src="' + esc(u('/img/logo-mark.webp')) + '" width="56" height="56" alt="">',
      '      <h1 class="login-card-title">Вхід через GitHub</h1>',
      '      <p class="login-sub">Увійдіть за допомогою персонального токена GitHub із доступом до репозиторію <code>' + esc(state.owner + '/' + state.repo) + '</code>.</p>',
      errorMsg ? '<div class="flash flash-error" role="alert"><span>' + esc(errorMsg) + '</span></div>' : '',
      state.flash ? '<div class="flash flash-' + esc(state.flash.type) + '" role="status"><span>' + esc(state.flash.text) + '</span></div>' : '',
      '      <label class="field">',
      '        <span class="field-label">GitHub Personal Access Token <em>*</em></span>',
      '        <span class="input-wrap">',
      '          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5"/></svg>',
      '          <input class="input" type="password" id="ghTokenInput" placeholder="github_pat_…" required autocomplete="off" spellcheck="false" autofocus>',
      '        </span>',
      '      </label>',
      '      <label class="check" style="margin-bottom:14px">',
      '        <input type="checkbox" id="ghRememberInput" checked>',
      '        <span class="check-box" aria-hidden="true"></span>',
      '        <span class="check-text"><strong>Запам’ятати в цьому браузері</strong><small>Токен зберігається лише локально на вашому пристрої й передається напряму в GitHub API.</small></span>',
      '      </label>',
      '      <details class="form-details" style="margin-bottom:16px">',
      '        <summary>Параметри репозиторію (' + esc(state.owner + '/' + state.repo) + ')</summary>',
      '        <div style="display:grid;gap:10px;margin-top:10px">',
      '          <label class="field"><span class="field-label">Власник GitHub</span><input class="input input-sm" id="ghOwnerInput" value="' + esc(state.owner) + '"></label>',
      '          <label class="field"><span class="field-label">Репозиторій</span><input class="input input-sm" id="ghRepoInput" value="' + esc(state.repo) + '"></label>',
      '          <label class="field"><span class="field-label">Гілка</span><input class="input input-sm" id="ghBranchInput" value="' + esc(state.branch) + '"></label>',
      '        </div>',
      '      </details>',
      '      <button class="btn-admin btn-admin-primary btn-admin-lg btn-admin-block" type="submit" id="ghLoginBtn">Увійти через GitHub</button>',
      '      <div class="gh-token-guide">',
      '        <div class="gh-token-guide-head">',
      '          <strong>Як отримати токен за 1 хвилину:</strong>',
      '          <a class="link-inline" href="' + esc(tokenCreateUrl) + '" target="_blank" rel="noopener">Створити токен ↗</a>',
      '        </div>',
      '        <ol>',
      '          <li>Відкрийте сторінку створення токена на GitHub та оберіть <code>Only select repositories</code> → <code>' + esc(state.repo) + '</code>.</li>',
      '          <li>У <code>Repository permissions</code> виберіть <strong>Contents → Read and write</strong> (і бажано <strong>Actions → Read-only</strong>).</li>',
      '          <li>Натисніть <strong>Generate token</strong>, скопіюйте його та вставте вище.</li>',
      '        </ol>',
      '      </div>',
      '    </form>',
      '  </div>',
      '</div>'
    ].join('');
    state.flash = null;

    var form = document.getElementById('ghLoginForm');
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var token = document.getElementById('ghTokenInput').value.trim();
      var owner = document.getElementById('ghOwnerInput').value.trim() || CFG.owner;
      var repo = document.getElementById('ghRepoInput').value.trim() || CFG.repo;
      var branch = document.getElementById('ghBranchInput').value.trim() || CFG.branch;
      var remember = document.getElementById('ghRememberInput').checked;
      if (!token) return renderLogin('Вставте GitHub Personal Access Token.');

      var btn = document.getElementById('ghLoginBtn');
      btn.disabled = true;
      btn.textContent = 'Перевіряємо доступ…';
      try {
        await verifyAndLoad(token, owner, repo, branch);
        saveAuth(token, owner, repo, branch, remember);
        go('#dashboard');
      } catch (err) {
        renderLogin(err.message || 'Не вдалося увійти через GitHub. Перевірте токен і права доступу.');
      }
    });
  }

  /* ======================================================================
     Спільна оболонка адмінки (сайдбар + шапка)
     ====================================================================== */
  function renderShell(section, title, subtitle, topbarActionsHtml, contentHtml) {
    var userLogin = (state.user && state.user.login) || state.owner;
    var userAvatar = state.user && state.user.avatar_url
      ? '<img src="' + esc(state.user.avatar_url) + '" alt="">'
      : esc(userLogin.slice(0, 1).toUpperCase());

    var flashHtml = '';
    if (state.flash) {
      flashHtml = '<div class="flash-stack" aria-live="polite"><div class="flash flash-' + esc(state.flash.type) + '"><span>' + esc(state.flash.text) + '</span><button class="flash-close" type="button" aria-label="Закрити">×</button></div></div>';
      state.flash = null;
    }

    var deployHtml = '<div id="ghDeployBar" class="gh-status-bar"' + (state.deployStatus ? '' : ' hidden') + '></div>';

    root.innerHTML = [
      '<div class="admin-layout">',
      '  <aside class="admin-sidebar" id="adminSidebar" aria-label="Навігація адмінпанелі">',
      '    <a class="admin-brand" href="#dashboard">',
      '      <img src="' + esc(u('/img/logo-mark.webp')) + '" width="44" height="44" alt="">',
      '      <span><strong>Історичні легенди</strong><small>Дмитрушок · GitHub CMS</small></span>',
      '    </a>',
      '    <nav class="admin-nav">',
      '      <span class="admin-nav-label">Керування</span>',
      '      <a class="' + (section === 'dashboard' ? 'is-active' : '') + '" href="#dashboard">',
      '        <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/></svg>',
      '        Публікації',
      '      </a>',
      '      <a class="' + (section === 'new' ? 'is-active' : '') + '" href="#new">',
      '        <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 8.2v7.6M8.2 12h7.6"/></svg>',
      '        Нова публікація',
      '      </a>',
      '      <a class="' + (section === 'settings' ? 'is-active' : '') + '" href="#settings">',
      '        <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3.2"/><path d="M19.2 13.6a7.8 7.8 0 0 0 0-3.2l2-1.5-2-3.4-2.3 1a7.6 7.6 0 0 0-2.8-1.6L13.7 2h-3.4l-.4 2.9a7.6 7.6 0 0 0-2.8 1.6l-2.3-1-2 3.4 2 1.5a7.8 7.8 0 0 0 0 3.2l-2 1.5 2 3.4 2.3-1a7.6 7.6 0 0 0 2.8 1.6l.4 2.9h3.4l.4-2.9a7.6 7.6 0 0 0 2.8-1.6l2.3 1 2-3.4-2-1.5Z"/></svg>',
      '        Налаштування і SEO',
      '      </a>',
      '      <span class="admin-nav-label">Сайт та GitHub</span>',
      '      <a href="' + esc(u('/')) + '" target="_blank" rel="noopener">',
      '        <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.3 3.6 5.2 3.6 8.5s-1.2 6.2-3.6 8.5c-2.4-2.3-3.6-5.2-3.6-8.5S9.6 5.8 12 3.5Z"/></svg>',
      '        Відкрити сайт <span class="admin-ext" aria-hidden="true">↗</span>',
      '      </a>',
      '      <a href="https://github.com/' + esc(state.owner + '/' + state.repo) + '" target="_blank" rel="noopener">',
      '        <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 19c-4.5 1.4-4.5-2.5-6-3m12 6v-3.8c0-1.1-.4-1.9-1-2.3 3.3-.4 6.8-1.6 6.8-7.2a5.6 5.6 0 0 0-1.5-3.9 5.2 5.2 0 0 0-.1-3.8s-1.2-.4-4 1.5a13.7 13.7 0 0 0-7.2 0C5.2 2.1 4 2.5 4 2.5a5.2 5.2 0 0 0-.1 3.8A5.6 5.6 0 0 0 2.4 10c0 5.6 3.5 6.8 6.8 7.2-.6.4-1 1.2-1 2.3V22"/></svg>',
      '        Репозиторій GitHub <span class="admin-ext" aria-hidden="true">↗</span>',
      '      </a>',
      '      <a href="' + esc(u('/sitemap.xml')) + '" target="_blank" rel="noopener">',
      '        <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.5 14.5 14.5 9.5"/><path d="M11 7.5 12.8 5.7a4 4 0 0 1 5.6 5.6L16.6 13"/><path d="M13 16.5l-1.8 1.8a4 4 0 0 1-5.6-5.6L7.4 11"/></svg>',
      '        Sitemap.xml <span class="admin-ext" aria-hidden="true">↗</span>',
      '      </a>',
      '    </nav>',
      '    <div class="admin-sidebar-foot">',
      '      <div class="admin-user">',
      '        <span class="admin-user-avatar" aria-hidden="true">' + userAvatar + '</span>',
      '        <span class="admin-user-text"><strong>@' + esc(userLogin) + '</strong><small>' + esc(state.repo) + '</small></span>',
      '      </div>',
      '      <button class="admin-logout" type="button" id="ghLogoutBtn">',
      '        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 4.5H6a1.5 1.5 0 0 0-1.5 1.5v12A1.5 1.5 0 0 0 6 19.5h4"/><path d="M15 8.5 18.5 12 15 15.5"/><path d="M18 12H9"/></svg>',
      '        Вийти',
      '      </button>',
      '    </div>',
      '  </aside>',
      '  <div class="admin-backdrop" id="adminBackdrop" hidden></div>',
      '  <div class="admin-main">',
      '    <header class="admin-topbar">',
      '      <div class="admin-topbar-left">',
      '        <button class="admin-menu-btn" id="adminMenuToggle" type="button" aria-label="Відкрити меню" aria-expanded="false" aria-controls="adminSidebar"><span></span><span></span><span></span></button>',
      '        <div><h1 class="admin-page-title">' + esc(title) + '</h1><p class="admin-page-sub">' + esc(subtitle) + '</p></div>',
      '      </div>',
      '      <div class="admin-topbar-actions">' + topbarActionsHtml + '</div>',
      '    </header>',
      '    <div class="admin-content">' + flashHtml + deployHtml + contentHtml + '</div>',
      '  </div>',
      '</div>'
    ].join('');

    updateDeployBarDom();

    // Мобільний сайдбар
    var sidebar = document.getElementById('adminSidebar');
    var backdrop = document.getElementById('adminBackdrop');
    var menuBtn = document.getElementById('adminMenuToggle');
    function setSidebar(open) {
      if (!sidebar || !menuBtn) return;
      sidebar.classList.toggle('is-open', open);
      menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (backdrop) backdrop.hidden = !open;
    }
    if (menuBtn) menuBtn.addEventListener('click', function () { setSidebar(!sidebar.classList.contains('is-open')); });
    if (backdrop) backdrop.addEventListener('click', function () { setSidebar(false); });
    var navLinks = sidebar ? sidebar.querySelectorAll('.admin-nav a') : [];
    Array.prototype.forEach.call(navLinks, function (a) { a.addEventListener('click', function () { setSidebar(false); }); });

    // Закриття flash
    var closeBtn = root.querySelector('.flash-close');
    if (closeBtn) closeBtn.addEventListener('click', function () {
      var st = closeBtn.closest('.flash-stack');
      if (st) st.remove();
    });

    // Вихід
    var logoutBtn = document.getElementById('ghLogoutBtn');
    if (logoutBtn) logoutBtn.addEventListener('click', function () {
      clearAuth();
      setFlash('ok', 'Ви вийшли з адмінпанелі.');
      renderLogin();
    });
  }

  /* ======================================================================
     Дашборд: список публікацій
     ====================================================================== */
  function renderDashboard() {
    var st = statsFromData();
    var allPosts = (state.data.posts || []).slice().sort(function (a, b) {
      return String(b.published_at || '').localeCompare(String(a.published_at || '')) || b.id - a.id;
    });
    var q = state.filterQuery.trim().toLowerCase();
    var filtered = allPosts.filter(function (p) {
      if (state.filterStatus === 'published' && !p.published) return false;
      if (state.filterStatus === 'draft' && p.published) return false;
      if (q) {
        var hay = [p.title, p.slug, p.author_name, p.excerpt, categoryNameById(p.category_id)].join(' ').toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    var rowsHtml = filtered.map(function (p) {
      var media = p.media || [];
      var photos = media.filter(function (m) { return m.type === 'image'; });
      var videos = media.filter(function (m) { return m.type === 'video'; });
      var thumbPath = (photos[0] && (photos[0].thumb || photos[0].file)) || (videos[0] && videos[0].poster) || '';
      var thumbHtml = thumbPath
        ? '<img src="' + esc(mediaImgSrc(thumbPath)) + '" onerror="this.onerror=null;this.src=\'' + esc(rawMediaUrl(thumbPath)) + '\'" alt="" width="72" height="54" loading="lazy">'
        : '<span class="table-thumb-empty"><img src="' + esc(u('/img/logo-mark.webp')) + '" width="28" height="28" alt=""></span>';

      return [
        '<tr>',
        '  <td><div class="table-post">',
        '    <span class="table-thumb">' + thumbHtml + '</span>',
        '    <span class="table-post-text">',
        '      <a class="table-post-title" href="#edit/' + p.id + '">' + esc(p.title) + '</a>',
        '      <span class="table-post-slug">/istoria/' + esc(p.slug) + '/</span>',
        '    </span>',
        '  </div></td>',
        '  <td><span class="table-cat">' + esc(categoryNameById(p.category_id)) + '</span></td>',
        '  <td class="nowrap col-date">' + esc(formatDateTime(p.published_at)) + '</td>',
        '  <td class="nowrap col-media"><span class="table-media">' + photos.length + ' фото' + (videos.length ? ' · ' + videos.length + ' відео' : '') + '</span></td>',
        '  <td class="col-status">',
        p.published
          ? '<span class="badge badge-live"><i aria-hidden="true"></i>Опубліковано</span>'
          : '<span class="badge badge-draft"><i aria-hidden="true"></i>Чернетка</span>',
        p.featured ? ' <span class="badge badge-featured">Обрана</span>' : '',
        '  </td>',
        '  <td><div class="table-actions">',
        '    <a class="btn-admin btn-admin-sm btn-admin-primary" href="#edit/' + p.id + '">Редагувати</a>',
        p.published ? '<a class="icon-action" href="' + esc(u('/istoria/' + p.slug + '/')) + '" target="_blank" rel="noopener" title="Відкрити на сайті"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6"/><path d="M20 4 11 13"/><path d="M18 14.5V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h4.5"/></svg></a>' : '',
        '  </div></td>',
        '</tr>'
      ].join('');
    }).join('');

    var contentHtml = [
      '<section class="stat-grid" aria-label="Статистика архіву">',
      '  <div class="stat-card"><span class="stat-card-icon stat-icon-green"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 4.5h14a1 1 0 0 1 1 1V19a1 1 0 0 1-1.5.8L15 17.5l-3 2.2-3-2.2-3.5 2.3A1 1 0 0 1 4 19V5.5a1 1 0 0 1 1-1Z"/><path d="M8.5 9h7M8.5 12.5h4.5"/></svg></span><span class="stat-card-text"><strong>' + st.published + '</strong><span>опубліковано історій</span></span></div>',
      '  <div class="stat-card"><span class="stat-card-icon stat-icon-gold"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3.5" y="5" width="17" height="14" rx="2.4"/><circle cx="8.5" cy="10" r="1.6"/><path d="m20.5 16-4.4-4.4L7 20"/></svg></span><span class="stat-card-text"><strong>' + st.photos + '</strong><span>світлин в архіві</span></span></div>',
      '  <div class="stat-card"><span class="stat-card-icon stat-icon-red"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="5.5" width="12.5" height="13" rx="2.4"/><path d="m15.5 10 5.5-3.2v10.4L15.5 14"/></svg></span><span class="stat-card-text"><strong>' + st.videos + '</strong><span>відеоматеріали</span></span></div>',
      '  <div class="stat-card"><span class="stat-card-icon stat-icon-slate"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 7.5h16v11a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5v-11Z"/><path d="M4 7.5 6.5 4h11L20 7.5"/><path d="M9 11.5h6"/></svg></span><span class="stat-card-text"><strong>' + st.drafts + '</strong><span>' + plural(st.drafts, 'чернетка', 'чернетки', 'чернеток') + '</span></span></div>',
      '  <div class="stat-card"><span class="stat-card-icon stat-icon-slate"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 6h16M4 12h16M4 18h10"/></svg></span><span class="stat-card-text"><strong>' + st.categories + '</strong><span>тем архіву</span></span></div>',
      '  <div class="stat-card"><span class="stat-card-icon stat-icon-blue"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg></span><span class="stat-card-text"><strong id="adminVisitorCount">' + (state.uniqueVisitors === null ? '…' : esc(Number(state.uniqueVisitors).toLocaleString('uk-UA'))) + '</strong><span id="adminVisitorWord">' + (state.uniqueVisitors === null ? 'унікальних відвідувачів' : plural(state.uniqueVisitors, 'унікальний відвідувач', 'унікальні відвідувачі', 'унікальних відвідувачів')) + '</span></span></div>',
      '</section>',
      '<section class="panel">',
      '  <div class="panel-head">',
      '    <div class="panel-tabs" role="tablist">',
      '      <button type="button" class="panel-tab' + (state.filterStatus === 'all' ? ' is-active' : '') + '" data-status="all">Усі <span>' + st.total + '</span></button>',
      '      <button type="button" class="panel-tab' + (state.filterStatus === 'published' ? ' is-active' : '') + '" data-status="published">Опубліковані <span>' + st.published + '</span></button>',
      '      <button type="button" class="panel-tab' + (state.filterStatus === 'draft' ? ' is-active' : '') + '" data-status="draft">Чернетки <span>' + st.drafts + '</span></button>',
      '    </div>',
      '    <div class="panel-search">',
      '      <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/></svg>',
      '      <input id="dashSearchInput" type="search" value="' + esc(state.filterQuery) + '" placeholder="Пошук за назвою, темою, автором…">',
      '    </div>',
      '  </div>',
      filtered.length ? [
        '<div class="table-wrap"><table class="admin-table">',
        '<thead><tr><th>Публікація</th><th>Тема</th><th>Дата</th><th class="col-media">Медіа</th><th class="col-status">Статус</th><th class="actions-col">Дії</th></tr></thead>',
        '<tbody>' + rowsHtml + '</tbody></table></div>'
      ].join('') : '<div class="admin-empty"><img src="' + esc(u('/img/logo-mark.webp')) + '" width="52" height="52" alt=""><h2>Публікацій не знайдено</h2><p>Спробуйте інший запит або створіть нову історію.</p><a class="btn-admin btn-admin-primary" href="#new">Нова публікація</a></div>',
      '</section>',
      '<p class="admin-footnote">Усі зміни зберігаються одним комітом у репозиторій GitHub <code>' + esc(state.owner + '/' + state.repo) + '</code>, після чого GitHub Actions автоматично оновлює сайт, <code>sitemap.xml</code> та <code>rss.xml</code>.</p>'
    ].join('');

    var actionsHtml = [
      '<button class="btn-admin btn-admin-ghost" type="button" id="ghRefreshBtn">Оновити з GitHub</button>',
      '<a class="btn-admin btn-admin-primary" href="#new"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>Нова публікація</a>'
    ].join('');

    renderShell('dashboard', 'Публікації', 'Керуйте історіями, світлинами та відео архіву', actionsHtml, contentHtml);

    Array.prototype.forEach.call(root.querySelectorAll('[data-status]'), function (btn) {
      btn.addEventListener('click', function () {
        state.filterStatus = btn.getAttribute('data-status');
        renderDashboard();
      });
    });

    var searchEl = document.getElementById('dashSearchInput');
    if (searchEl) {
      searchEl.addEventListener('input', function () {
        state.filterQuery = searchEl.value;
        var pos = searchEl.selectionStart;
        renderDashboard();
        var nextInput = document.getElementById('dashSearchInput');
        if (nextInput) {
          nextInput.focus();
          try { nextInput.setSelectionRange(pos, pos); } catch (_) {}
        }
      });
    }

    var refreshBtn = document.getElementById('ghRefreshBtn');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', async function () {
        refreshBtn.disabled = true;
        refreshBtn.textContent = 'Оновлюємо…';
        try {
          await reloadDataFromGitHub();
          loadAdminVisitorCount(true);
          setFlash('ok', 'Дані синхронізовано з GitHub.');
          renderDashboard();
        } catch (err) {
          setFlash('error', err.message || 'Не вдалося оновити дані.');
          renderDashboard();
        }
      });
    }

    loadAdminVisitorCount(false);
  }

  function loadAdminVisitorCount(force) {
    if (!force && state.uniqueVisitors !== null) return;
    var ns = (state.data && state.data.settings && state.data.settings.visitorCounterNamespace)
      || CFG.visitorCounterNamespace
      || (state.owner + '-' + state.repo);
    var url = 'https://abacus.jasoncameron.dev/get/' + encodeURIComponent(ns) + '/unique-visitors';
    fetch(url, { method: 'GET', mode: 'cors', cache: 'no-store' })
      .then(function (resp) {
        if (resp.status === 404) return { value: 0 };
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        return resp.json();
      })
      .then(function (data) {
        if (!data || typeof data.value !== 'number') return;
        state.uniqueVisitors = Math.max(0, Math.floor(data.value));
        var cEl = document.getElementById('adminVisitorCount');
        var wEl = document.getElementById('adminVisitorWord');
        if (cEl) cEl.textContent = state.uniqueVisitors.toLocaleString('uk-UA');
        if (wEl) wEl.textContent = plural(state.uniqueVisitors, 'унікальний відвідувач', 'унікальні відвідувачі', 'унікальних відвідувачів');
      })
      .catch(function () {
        var cEl = document.getElementById('adminVisitorCount');
        if (cEl && state.uniqueVisitors === null) cEl.textContent = '—';
      });
  }

  /* ======================================================================
     Редактор публікації (створення та редагування)
     ====================================================================== */
  function initEditorState(postId) {
    state.editorPostId = postId || null;
    state.pendingPhotos = [];
    state.pendingVideo = null;
    state.pendingPoster = null;
    state.deletedMediaPaths = [];
    if (postId) {
      var found = (state.data.posts || []).find(function (p) { return Number(p.id) === Number(postId); });
      state.editorMedia = found ? (found.media || []).map(function (m) { return Object.assign({}, m, { _deleted: false }); }) : [];
    } else {
      state.editorMedia = [];
    }
  }

  function renderEditor(postId) {
    var isEdit = !!postId;
    var post = isEdit ? (state.data.posts || []).find(function (p) { return Number(p.id) === Number(postId); }) : null;
    if (isEdit && !post) {
      setFlash('error', 'Публікацію не знайдено.');
      return go('#dashboard');
    }
    initEditorState(postId);

    var values = isEdit ? {
      title: post.title || '',
      slug: post.slug || '',
      category_id: post.category_id || '',
      excerpt: post.excerpt || '',
      content_html: post.content_html || '',
      author_name: post.author_name || '',
      source_url: post.source_url || '',
      shared_author: post.shared_author || '',
      published: post.published ? 1 : 0,
      featured: post.featured ? 1 : 0,
      published_at: toInputDateTime(post.published_at)
    } : {
      title: '',
      slug: '',
      category_id: (state.data.categories[0] && state.data.categories[0].id) || '',
      excerpt: '',
      content_html: '',
      author_name: (state.user && (state.user.name || state.user.login)) || 'Архів села',
      source_url: '',
      shared_author: '',
      published: 1,
      featured: 0,
      published_at: toInputDateTime(new Date())
    };

    var catOptions = (state.data.categories || []).map(function (c) {
      return '<option value="' + c.id + '"' + (String(values.category_id) === String(c.id) ? ' selected' : '') + '>' + esc(c.name) + '</option>';
    }).join('');

    var contentHtml = [
      '<div id="editorErrorBox"></div>',
      '<form id="postForm" class="editor-form" novalidate>',
      '  <div class="editor-layout">',
      '    <div class="editor-main">',
      '      <section class="form-card">',
      '        <h2 class="form-card-title">Заголовок і тема</h2>',
      '        <label class="field">',
      '          <span class="field-label">Заголовок публікації <em>*</em></span>',
      '          <input class="input input-lg" type="text" id="postTitle" value="' + esc(values.title) + '" maxlength="200" required placeholder="Наприклад: Історія вулиці Республіканської">',
      '        </label>',
      '        <div class="field-grid">',
      '          <label class="field">',
      '            <span class="field-label">Тема публікації <em>*</em></span>',
      '            <select class="input" id="postCategory" required><option value="">Оберіть тему…</option>' + catOptions + '</select>',
      '          </label>',
      '          <label class="field">',
      '            <span class="field-label">Адреса сторінки (slug)</span>',
      '            <span class="input-prefix-wrap"><span class="input-prefix">/istoria/</span><input class="input" type="text" id="postSlug" value="' + esc(values.slug) + '" maxlength="90" placeholder="avtomatychno-z-zaholovka" spellcheck="false"></span>',
      '            <span class="field-hint">Латиниця, цифри та дефіси. Залиште порожнім — згенерується з заголовка.</span>',
      '          </label>',
      '        </div>',
      '        <label class="field">',
      '          <span class="field-label">Короткий опис для сайту й Google</span>',
      '          <textarea class="input" id="postExcerpt" rows="3" maxlength="400" placeholder="1–2 речення про цю історію. Якщо залишити порожнім, сформується автоматично.">' + esc(values.excerpt) + '</textarea>',
      '          <span class="field-hint"><span id="excerptCount">' + values.excerpt.length + '</span> / 400 символів.</span>',
      '        </label>',
      '      </section>',

      '      <section class="form-card">',
      '        <div class="form-card-head"><h2 class="form-card-title">Текст публікації <em>*</em></h2><span class="field-hint">Візуальний редактор</span></div>',
      '        <div class="rte">',
      '          <div class="rte-toolbar" id="rteToolbar" role="toolbar" aria-label="Форматування тексту">',
      '            <div class="rte-group">',
      '              <button type="button" data-cmd="bold" title="Жирний"><b>Ж</b></button>',
      '              <button type="button" data-cmd="italic" title="Курсив"><i>К</i></button>',
      '              <button type="button" data-cmd="underline" title="Підкреслений"><u>П</u></button>',
      '            </div>',
      '            <div class="rte-group">',
      '              <select class="rte-select" id="rteBlock" title="Стиль абзацу">',
      '                <option value="P">Звичайний текст</option>',
      '                <option value="H2">Підзаголовок H2</option>',
      '                <option value="H3">Підзаголовок H3</option>',
      '                <option value="BLOCKQUOTE">Цитата</option>',
      '              </select>',
      '            </div>',
      '            <div class="rte-group">',
      '              <button type="button" data-cmd="insertUnorderedList">• Список</button>',
      '              <button type="button" data-cmd="insertOrderedList">1. Список</button>',
      '            </div>',
      '            <div class="rte-group">',
      '              <button type="button" data-cmd="createLink">Посилання</button>',
      '              <button type="button" data-cmd="insertHorizontalRule">— Лінія</button>',
      '              <button type="button" data-cmd="removeFormat">Очистити</button>',
      '            </div>',
      '          </div>',
      '          <div class="rte-editor prose" id="rteEditor" contenteditable="true" role="textbox" aria-multiline="true" data-placeholder="Почніть писати історію тут…">' + values.content_html + '</div>',
      '          <div class="rte-status"><span id="rteWords">0 слів</span><span class="rte-status-sep">·</span><span>Форматування при вставці з буфера очищується автоматично.</span></div>',
      '        </div>',
      '      </section>',

      '      <section class="form-card">',
      '        <div class="form-card-head"><h2 class="form-card-title">Додати світлини або відео</h2><span class="field-hint">Оптимізація відбувається у браузері перед завантаженням у GitHub</span></div>',
      '        <div class="upload-grid">',
      '          <label class="upload-box upload-box-wide" for="photosInput">',
      '            <input class="upload-input" type="file" id="photosInput" accept="image/jpeg,image/png,image/webp,image/avif" multiple>',
      '            <span class="upload-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="8.5" cy="10" r="1.6"/><path d="m21 16-4.6-4.6L7 21"/></svg></span>',
      '            <span class="upload-title">Додати світлини</span>',
      '            <span class="upload-text">JPG, PNG, WebP, AVIF · до 40 файлів. Автоматично зменшуються до ≤1800 px + створюється мініатюра.</span>',
      '            <span class="upload-filelist" id="photosList"></span>',
      '          </label>',
      '          <label class="upload-box" for="videoInput">',
      '            <input class="upload-input" type="file" id="videoInput" accept="video/mp4,video/webm,.mp4,.webm">',
      '            <span class="upload-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="5.5" width="12.5" height="13" rx="2.4"/><path d="m15.5 10 5.5-3.2v10.4L15.5 14"/></svg></span>',
      '            <span class="upload-title">Додати відео</span>',
      '            <span class="upload-text">MP4 або WebM · до 50 МБ (ліміт GitHub). Постер створиться автоматично.</span>',
      '            <span class="upload-filelist" id="videoList"></span>',
      '          </label>',
      '          <label class="upload-box" for="posterInput">',
      '            <input class="upload-input" type="file" id="posterInput" accept="image/jpeg,image/png,image/webp">',
      '            <span class="upload-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="4.5" width="18" height="15" rx="2.5"/><path d="M8 14.5 11 11l3 3 2-2 3 3"/><circle cx="8.5" cy="8.5" r="1.3"/></svg></span>',
      '            <span class="upload-title">Обкладинка відео</span>',
      '            <span class="upload-text">Необов’язково — якщо не обрати, візьмемо кадр із відео.</span>',
      '            <span class="upload-filelist" id="posterList"></span>',
      '          </label>',
      '        </div>',
      '      </section>',

      isEdit ? '<section class="form-card media-manage-card" id="mediaManageCard"></section>' : '',
      '    </div>',

      '    <aside class="editor-aside">',
      '      <section class="form-card">',
      '        <h2 class="form-card-title">Публікація</h2>',
      '        <label class="field">',
      '          <span class="field-label">Статус</span>',
      '          <select class="input" id="postPublished"><option value="1"' + (values.published ? ' selected' : '') + '>Опубліковано — видно на сайті</option><option value="0"' + (!values.published ? ' selected' : '') + '>Чернетка — приховано</option></select>',
      '        </label>',
      '        <label class="field">',
      '          <span class="field-label">Дата й час</span>',
      '          <input class="input" type="datetime-local" id="postDate" value="' + esc(values.published_at) + '" required>',
      '        </label>',
      '        <label class="check">',
      '          <input type="checkbox" id="postFeatured"' + (values.featured ? ' checked' : '') + '>',
      '          <span class="check-box" aria-hidden="true"></span>',
      '          <span class="check-text"><strong>Обрана історія</strong><small>Головний блок на першому екрані сайту.</small></span>',
      '        </label>',
      '      </section>',

      '      <section class="form-card">',
      '        <h2 class="form-card-title">Авторство</h2>',
      '        <label class="field">',
      '          <span class="field-label">Автор матеріалу</span>',
      '          <input class="input" type="text" id="postAuthor" value="' + esc(values.author_name) + '" maxlength="120" placeholder="Ім’я та прізвище">',
      '        </label>',
      '        <details class="form-details"' + ((values.shared_author || values.source_url) ? ' open' : '') + '>',
      '          <summary>Першоджерело (необов’язково)</summary>',
      '          <label class="field" style="margin-top:10px"><span class="field-label">Автор оригіналу</span><input class="input" type="text" id="postSharedAuthor" value="' + esc(values.shared_author) + '" maxlength="120" placeholder="Ім’я автора першоджерела"></label>',
      '          <label class="field"><span class="field-label">Посилання на першоджерело</span><input class="input" type="url" id="postSourceUrl" value="' + esc(values.source_url) + '" placeholder="https://…"></label>',
      '        </details>',
      '      </section>',

      '      <div class="editor-submit">',
      '        <button class="btn-admin btn-admin-primary btn-admin-lg btn-admin-block" type="submit" id="postSubmitBtn">',
      '          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4.5h11l3 3V19a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4.5Z"/><path d="M8.5 4.5V9h6V4.5"/><path d="M8.5 16.5h7"/></svg>',
      isEdit ? 'Зберегти у GitHub' : 'Опублікувати в GitHub',
      '        </button>',
      '        <div class="gh-progress" id="saveProgress" hidden><span id="saveProgressText">Готуємо файли…</span><div class="gh-progress-track"><div class="gh-progress-fill" id="saveProgressFill"></div></div></div>',
      '        <a class="btn-admin btn-admin-ghost btn-admin-block" href="#dashboard">Скасувати</a>',
      '        <p class="editor-submit-hint">Усі зміни (текст, підписи, нові й видалені файли) зберігаються одним комітом. Сайт оновиться за ~40 секунд.</p>',
      '      </div>',
      '    </aside>',
      '  </div>',
      '</form>',
      isEdit ? [
        '<section class="form-card danger-card">',
        '  <div><h2 class="form-card-title">Видалення публікації</h2><p class="field-hint">Публікацію та всі її світлини й відео буде видалено з репозиторію GitHub безповоротно.</p></div>',
        '  <button class="btn-admin btn-admin-danger" type="button" id="deletePostBtn">Видалити публікацію</button>',
        '</section>'
      ].join('') : ''
    ].join('');

    var topbarActions = '<a class="btn-admin btn-admin-ghost" href="#dashboard">← Усі публікації</a>'
      + (isEdit && post.published ? '<a class="btn-admin btn-admin-ghost" href="' + esc(u('/istoria/' + post.slug + '/')) + '" target="_blank" rel="noopener">На сайті ↗</a>' : '');

    renderShell(isEdit ? 'edit' : 'new', isEdit ? 'Редагування публікації' : 'Нова публікація', 'Усе зберігається у GitHub одним комітом', topbarActions, contentHtml);

    bindRichTextEditor();
    bindUploadInputs();
    if (isEdit) renderEditorMediaList();

    var excerptEl = document.getElementById('postExcerpt');
    var excerptCount = document.getElementById('excerptCount');
    excerptEl.addEventListener('input', function () { excerptCount.textContent = String(excerptEl.value.length); });

    document.getElementById('postForm').addEventListener('submit', function (e) {
      e.preventDefault();
      handleSavePost(isEdit ? post : null);
    });

    var delBtn = document.getElementById('deletePostBtn');
    if (delBtn && post) {
      delBtn.addEventListener('click', function () { handleDeletePost(post); });
    }
  }

  function renderEditorMediaList() {
    var card = document.getElementById('mediaManageCard');
    if (!card) return;
    var active = state.editorMedia.filter(function (m) { return !m._deleted; });
    var photos = active.filter(function (m) { return m.type === 'image'; }).length;
    var videos = active.filter(function (m) { return m.type === 'video'; }).length;

    if (!state.editorMedia.length) {
      card.innerHTML = '<div class="form-card-head"><h2 class="form-card-title">Файли публікації</h2></div><div class="note-box">У цій публікації ще немає світлин чи відео. Додайте їх у блоці вище та натисніть «Зберегти у GitHub».</div>';
      return;
    }

    var rows = state.editorMedia.map(function (m, idx) {
      var thumbPath = m.type === 'image' ? (m.thumb || m.file) : (m.poster || '');
      var thumbHtml = thumbPath
        ? '<img src="' + esc(mediaImgSrc(thumbPath)) + '" onerror="this.onerror=null;this.src=\'' + esc(rawMediaUrl(thumbPath)) + '\'" alt="" width="104" height="78" loading="lazy">'
        : '<span class="media-thumb-noposter"><img src="' + esc(u('/img/logo-mark.webp')) + '" width="30" height="30" alt=""></span>';

      return [
        '<div class="media-row' + (m._deleted ? ' is-deleted' : '') + '" data-media-idx="' + idx + '">',
        '  <div class="media-thumb">' + thumbHtml + (m.type === 'video' ? '<span class="media-type-tag">Відео</span>' : '') + '</div>',
        '  <div class="media-info">',
        '    <div class="media-meta-line">',
        '      <strong>' + (m.type === 'image' ? 'Світлина' : 'Відео') + ' №' + (idx + 1) + '</strong>',
        '      <span>' + (m.type === 'image' && m.width ? m.width + '×' + m.height + ' px · ' : '') + (m.type === 'video' && m.duration_ms ? formatDuration(m.duration_ms) + ' · ' : '') + esc(String(m.file || '').split('/').pop()) + '</span>',
        m._deleted ? '<span class="badge badge-draft">Буде видалено</span>' : '',
        '    </div>',
        !m._deleted ? [
          '<details class="media-edit"><summary>Підпис і alt-текст</summary>',
          '<div class="media-form">',
          '  <label class="field field-sm"><span class="field-label">Підпис (caption)</span><input class="input input-sm" data-media-field="caption" data-idx="' + idx + '" value="' + esc(m.caption || '') + '" maxlength="300" placeholder="Хто, що і коли на світлині"></label>',
          '  <label class="field field-sm"><span class="field-label">Alt-текст (для Google і доступності)</span><input class="input input-sm" data-media-field="alt" data-idx="' + idx + '" value="' + esc(m.alt || '') + '" maxlength="300" placeholder="Короткий опис зображення"></label>',
          '</div></details>'
        ].join('') : '',
        '  </div>',
        '  <div class="media-actions">',
        '    <button class="icon-action" type="button" data-move-up="' + idx + '" title="Вище"' + (idx === 0 || m._deleted ? ' disabled' : '') + '><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="m6 11 6-6 6 6"/></svg></button>',
        '    <button class="icon-action" type="button" data-move-down="' + idx + '" title="Нижче"' + (idx === state.editorMedia.length - 1 || m._deleted ? ' disabled' : '') + '><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14"/><path d="m6 13 6 6 6-6"/></svg></button>',
        '    <button class="icon-action' + (m._deleted ? '' : ' icon-action-danger') + '" type="button" data-toggle-del="' + idx + '" title="' + (m._deleted ? 'Повернути' : 'Видалити') + '">',
        m._deleted
          ? '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>'
          : '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2"><path d="M4.5 7h15"/><path d="M9.5 7V4.8h5V7"/><path d="M6.5 7 7.4 19a1.5 1.5 0 0 0 1.5 1.4h6.2a1.5 1.5 0 0 0 1.5-1.4L17.5 7"/><path d="M10.2 11v5.6M13.8 11v5.6"/></svg>',
        '    </button>',
        '  </div>',
        '</div>'
      ].join('');
    }).join('');

    card.innerHTML = [
      '<div class="form-card-head"><h2 class="form-card-title">Файли публікації</h2><span class="field-hint">' + photos + ' ' + plural(photos, 'світлина', 'світлини', 'світлин') + ' · ' + videos + ' відео</span></div>',
      '<div class="media-list">' + rows + '</div>'
    ].join('');

    Array.prototype.forEach.call(card.querySelectorAll('[data-media-field]'), function (inp) {
      inp.addEventListener('input', function () {
        var i = Number(inp.getAttribute('data-idx'));
        var field = inp.getAttribute('data-media-field');
        if (state.editorMedia[i]) state.editorMedia[i][field] = inp.value;
      });
    });
    Array.prototype.forEach.call(card.querySelectorAll('[data-move-up]'), function (btn) {
      btn.addEventListener('click', function () {
        var i = Number(btn.getAttribute('data-move-up'));
        if (i <= 0) return;
        var tmp = state.editorMedia[i - 1];
        state.editorMedia[i - 1] = state.editorMedia[i];
        state.editorMedia[i] = tmp;
        renderEditorMediaList();
      });
    });
    Array.prototype.forEach.call(card.querySelectorAll('[data-move-down]'), function (btn) {
      btn.addEventListener('click', function () {
        var i = Number(btn.getAttribute('data-move-down'));
        if (i >= state.editorMedia.length - 1) return;
        var tmp = state.editorMedia[i + 1];
        state.editorMedia[i + 1] = state.editorMedia[i];
        state.editorMedia[i] = tmp;
        renderEditorMediaList();
      });
    });
    Array.prototype.forEach.call(card.querySelectorAll('[data-toggle-del]'), function (btn) {
      btn.addEventListener('click', function () {
        var i = Number(btn.getAttribute('data-toggle-del'));
        if (state.editorMedia[i]) {
          state.editorMedia[i]._deleted = !state.editorMedia[i]._deleted;
          renderEditorMediaList();
        }
      });
    });
  }

  function bindRichTextEditor() {
    var editor = document.getElementById('rteEditor');
    var toolbar = document.getElementById('rteToolbar');
    var blockSelect = document.getElementById('rteBlock');
    var wordsEl = document.getElementById('rteWords');
    if (!editor) return;
    var savedRange = null;

    function updateWords() {
      var text = (editor.innerText || editor.textContent || '').replace(/\u00a0/g, ' ').trim();
      var words = text ? text.split(/\s+/).length : 0;
      if (wordsEl) wordsEl.textContent = words + ' ' + plural(words, 'слово', 'слова', 'слів');
    }
    function saveSel() {
      var sel = window.getSelection();
      if (sel && sel.rangeCount && editor.contains(sel.getRangeAt(0).commonAncestorContainer)) {
        savedRange = sel.getRangeAt(0).cloneRange();
      }
    }
    function restoreSel() {
      if (!savedRange) { editor.focus(); return; }
      var sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(savedRange);
    }

    updateWords();
    editor.addEventListener('input', function () { updateWords(); saveSel(); });
    editor.addEventListener('keyup', saveSel);
    editor.addEventListener('mouseup', saveSel);
    editor.addEventListener('paste', function (e) {
      e.preventDefault();
      var cd = e.clipboardData || window.clipboardData;
      var text = (cd ? cd.getData('text/plain') : '').replace(/\r\n?/g, '\n');
      if (!text) return;
      var parts = text.split(/\n{2,}/).map(function (p) {
        return '<p>' + esc(p).replace(/\n/g, '<br>') + '</p>';
      }).join('');
      try { document.execCommand('insertHTML', false, parts); } catch (_) { document.execCommand('insertText', false, text); }
      updateWords();
    });

    if (toolbar) {
      toolbar.addEventListener('mousedown', function (e) { if (e.target.closest('button')) e.preventDefault(); });
      toolbar.addEventListener('click', function (e) {
        var btn = e.target.closest('button[data-cmd]');
        if (!btn) return;
        e.preventDefault();
        var cmd = btn.getAttribute('data-cmd');
        editor.focus();
        restoreSel();
        if (cmd === 'createLink') {
          saveSel();
          var url = window.prompt('Адреса посилання (https://…):', 'https://');
          restoreSel();
          if (url && url.trim()) {
            url = url.trim();
            if (!/^(https?:\/\/|mailto:|\/)/i.test(url)) url = 'https://' + url;
            try { document.execCommand('createLink', false, url); } catch (_) {}
          }
        } else {
          try { document.execCommand(cmd, false, null); } catch (_) {}
        }
        updateWords();
        saveSel();
      });
    }

    if (blockSelect) {
      blockSelect.addEventListener('change', function () {
        editor.focus();
        restoreSel();
        try { document.execCommand('formatBlock', false, blockSelect.value); } catch (_) {}
        updateWords();
        saveSel();
      });
    }
  }

  function bindUploadInputs() {
    var photosInput = document.getElementById('photosInput');
    var videoInput = document.getElementById('videoInput');
    var posterInput = document.getElementById('posterInput');

    function showFiles(listEl, files) {
      if (!listEl) return;
      var box = listEl.closest('.upload-box');
      if (box) box.classList.toggle('has-files', files.length > 0);
      listEl.innerHTML = files.slice(0, 6).map(function (f) {
        return '<span class="upload-file"><span>' + esc(f.name) + '</span> · ' + formatSize(f.size) + '</span>';
      }).join('') + (files.length > 6 ? '<span class="upload-file upload-file-more">ще ' + (files.length - 6) + '</span>' : '');
    }

    if (photosInput) {
      photosInput.addEventListener('change', function () {
        state.pendingPhotos = Array.prototype.slice.call(photosInput.files || []).slice(0, 40);
        showFiles(document.getElementById('photosList'), state.pendingPhotos);
      });
    }
    if (videoInput) {
      videoInput.addEventListener('change', function () {
        var f = videoInput.files && videoInput.files[0];
        state.pendingVideo = f || null;
        showFiles(document.getElementById('videoList'), f ? [f] : []);
      });
    }
    if (posterInput) {
      posterInput.addEventListener('change', function () {
        var f = posterInput.files && posterInput.files[0];
        state.pendingPoster = f || null;
        showFiles(document.getElementById('posterList'), f ? [f] : []);
      });
    }
  }

  function setSaveProgress(pct, text) {
    var box = document.getElementById('saveProgress');
    var fill = document.getElementById('saveProgressFill');
    var label = document.getElementById('saveProgressText');
    if (box) box.hidden = false;
    if (fill) fill.style.width = Math.max(0, Math.min(100, pct)) + '%';
    if (label) label.textContent = text;
  }

  function showEditorErrors(errors) {
    var box = document.getElementById('editorErrorBox');
    if (!box) return;
    if (!errors.length) { box.innerHTML = ''; return; }
    box.innerHTML = '<div class="flash flash-error flash-list" role="alert"><div><strong>Перевірте форму:</strong><ul>'
      + errors.map(function (e) { return '<li>' + esc(e) + '</li>'; }).join('')
      + '</ul></div></div>';
    box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function collectReferencedMediaPaths(posts, excludePostId) {
    var used = Object.create(null);
    posts.forEach(function (p) {
      if (excludePostId && Number(p.id) === Number(excludePostId)) return;
      (p.media || []).forEach(function (m) {
        if (m.file) used[m.file] = true;
        if (m.thumb) used[m.thumb] = true;
        if (m.poster) used[m.poster] = true;
      });
    });
    return used;
  }

  function sitePathToRepoPath(sitePath) {
    if (!sitePath || sitePath.indexOf('/uploads/media/') !== 0) return null;
    return 'public' + sitePath;
  }

  async function handleSavePost(existingPost) {
    if (state.busy) return;
    var title = document.getElementById('postTitle').value.trim();
    var categoryId = Number(document.getElementById('postCategory').value);
    var slugInput = document.getElementById('postSlug').value.trim();
    var excerptInput = document.getElementById('postExcerpt').value.trim();
    var rawHtml = document.getElementById('rteEditor').innerHTML;
    var cleanHtml = sanitizeHtml(rawHtml);
    var plainText = stripHtml(cleanHtml);
    var authorName = document.getElementById('postAuthor').value.trim() || 'Архів села';
    var sharedAuthor = document.getElementById('postSharedAuthor').value.trim();
    var sourceUrl = document.getElementById('postSourceUrl').value.trim();
    var published = document.getElementById('postPublished').value === '1';
    var featured = document.getElementById('postFeatured').checked;
    var publishedAt = fromInputDateTime(document.getElementById('postDate').value);

    var errors = [];
    if (!title) errors.push('Введіть заголовок публікації.');
    if (!categoryId) errors.push('Оберіть тему публікації.');
    if (!plainText || plainText.length < 3) errors.push('Додайте текст публікації — порожні дописи не створюються.');
    if (sourceUrl && !/^https?:\/\//i.test(sourceUrl)) errors.push('Посилання на першоджерело має починатися з https:// або http://.');
    if (state.pendingVideo && state.pendingVideo.size > 90 * 1024 * 1024) {
      errors.push('Відео завелике для GitHub (ліміт ~90 МБ). Стисніть файл перед завантаженням.');
    }
    if (errors.length) return showEditorErrors(errors);
    showEditorErrors([]);

    state.busy = true;
    var btn = document.getElementById('postSubmitBtn');
    btn.disabled = true;

    try {
      // Унікальний slug
      var baseSlug = slugify(slugInput || title);
      var slug = baseSlug;
      var suffix = 2;
      while ((state.data.posts || []).some(function (p) {
        return p.slug === slug && (!existingPost || Number(p.id) !== Number(existingPost.id));
      })) {
        slug = baseSlug + '-' + suffix++;
      }

      var upserts = [];
      var nextMediaId = 1;
      (state.data.posts || []).forEach(function (p) {
        (p.media || []).forEach(function (m) {
          if (Number(m.id) >= nextMediaId) nextMediaId = Number(m.id) + 1;
        });
      });

      var keptMedia = [];
      var removedMedia = [];
      state.editorMedia.forEach(function (m) {
        if (m._deleted) {
          removedMedia.push(m);
        } else {
          var copy = Object.assign({}, m);
          delete copy._deleted;
          keptMedia.push(copy);
        }
      });

      // Обробка нових світлин
      for (var i = 0; i < state.pendingPhotos.length; i++) {
        setSaveProgress(Math.round((i / Math.max(1, state.pendingPhotos.length)) * 25), 'Оптимізуємо світлину ' + (i + 1) + ' з ' + state.pendingPhotos.length + '…');
        var proc = await processPhotoFile(state.pendingPhotos[i]);
        upserts.push({ path: proc.fullRepoPath, base64: proc.fullBase64 });
        upserts.push({ path: proc.thumbRepoPath, base64: proc.thumbBase64 });
        keptMedia.push({
          id: nextMediaId++,
          type: 'image',
          file: proc.fullSitePath,
          thumb: proc.thumbSitePath,
          poster: '',
          caption: '',
          alt: title,
          width: proc.width,
          height: proc.height,
          duration_ms: 0,
          sort_order: keptMedia.length
        });
      }

      // Обробка нового відео
      if (state.pendingVideo) {
        setSaveProgress(28, 'Готуємо відео до завантаження…');
        var vFile = state.pendingVideo;
        var ext = /\.webm$/i.test(vFile.name) ? 'webm' : 'mp4';
        var vBase = randomId('v');
        var vInfo = await inspectVideoFile(vFile, !state.pendingPoster);
        var vBase64 = await blobToBase64(vFile);
        var vSitePath = '/uploads/media/' + vBase + '.' + ext;
        upserts.push({ path: CFG.mediaDir + '/' + vBase + '.' + ext, base64: vBase64 });

        var posterSitePath = '';
        var posterBlob = state.pendingPoster ? await processPosterFile(state.pendingPoster) : vInfo.posterBlob;
        if (posterBlob) {
          posterSitePath = '/uploads/media/' + vBase + '_poster.jpg';
          previewCache[posterSitePath] = URL.createObjectURL(posterBlob);
          upserts.push({ path: CFG.mediaDir + '/' + vBase + '_poster.jpg', base64: await blobToBase64(posterBlob) });
        }

        keptMedia.push({
          id: nextMediaId++,
          type: 'video',
          file: vSitePath,
          thumb: '',
          poster: posterSitePath,
          caption: '',
          alt: title,
          width: vInfo.width,
          height: vInfo.height,
          duration_ms: vInfo.durationMs,
          sort_order: keptMedia.length
        });
      }

      keptMedia.forEach(function (m, idx) { m.sort_order = idx; });

      var nowIso = new Date().toISOString();
      var nextData = JSON.parse(JSON.stringify(state.data));
      var savedId;

      if (existingPost) {
        savedId = existingPost.id;
        nextData.posts = nextData.posts.map(function (p) {
          if (Number(p.id) !== Number(existingPost.id)) return p;
          return Object.assign({}, p, {
            slug: slug,
            title: title,
            excerpt: excerptInput || truncate(plainText, 190),
            content_html: cleanHtml,
            category_id: categoryId,
            author_name: authorName,
            shared_author: sharedAuthor,
            source_url: sourceUrl,
            published_at: publishedAt,
            updated_at: nowIso,
            published: published,
            featured: featured,
            reading_minutes: readingTime(cleanHtml),
            media: keptMedia
          });
        });
      } else {
        var maxId = 0;
        nextData.posts.forEach(function (p) { if (Number(p.id) > maxId) maxId = Number(p.id); });
        savedId = maxId + 1;
        nextData.posts.unshift({
          id: savedId,
          slug: slug,
          title: title,
          excerpt: excerptInput || truncate(plainText, 190),
          content_html: cleanHtml,
          category_id: categoryId,
          author_name: authorName,
          author_url: '',
          source_url: sourceUrl,
          shared_author: sharedAuthor,
          shared_author_url: '',
          published_at: publishedAt,
          created_at: nowIso,
          updated_at: nowIso,
          published: published,
          featured: featured,
          reading_minutes: readingTime(cleanHtml),
          media: keptMedia
        });
      }

      // Визначаємо файли для видалення (лише ті, що більше ніде не використовуються)
      var stillUsed = collectReferencedMediaPaths(nextData.posts);
      var deletes = [];
      removedMedia.forEach(function (m) {
        [m.file, m.thumb, m.poster].forEach(function (sp) {
          if (sp && !stillUsed[sp]) {
            var rp = sitePathToRepoPath(sp);
            if (rp) deletes.push(rp);
          }
        });
      });

      upserts.push({
        path: CFG.dataPath,
        utf8: JSON.stringify(nextData, null, 2) + '\n'
      });

      var commitMsg = (existingPost ? 'Оновлено публікацію: ' : 'Нова публікація: ') + title.slice(0, 60);
      await commitChanges({
        message: commitMsg,
        upserts: upserts,
        deletes: deletes,
        onProgress: setSaveProgress
      });

      state.data = nextData;
      setFlash('ok', existingPost
        ? 'Зміни збережено у GitHub! Сайт автоматично оновиться за ~40 секунд.'
        : 'Публікацію створено в GitHub! Сайт автоматично оновиться за ~40 секунд.');
      go('#edit/' + savedId);
    } catch (err) {
      showEditorErrors([err.message || 'Помилка збереження у GitHub.']);
      var box = document.getElementById('saveProgress');
      if (box) box.hidden = true;
    } finally {
      state.busy = false;
      if (btn) btn.disabled = false;
    }
  }

  async function handleDeletePost(post) {
    if (state.busy) return;
    if (!window.confirm('Видалити публікацію «' + post.title + '» разом з усіма її світлинами й відео з GitHub? Цю дію не можна скасувати.')) return;

    state.busy = true;
    try {
      var nextData = JSON.parse(JSON.stringify(state.data));
      nextData.posts = nextData.posts.filter(function (p) { return Number(p.id) !== Number(post.id); });
      var stillUsed = collectReferencedMediaPaths(nextData.posts);
      var deletes = [];
      (post.media || []).forEach(function (m) {
        [m.file, m.thumb, m.poster].forEach(function (sp) {
          if (sp && !stillUsed[sp]) {
            var rp = sitePathToRepoPath(sp);
            if (rp) deletes.push(rp);
          }
        });
      });

      await commitChanges({
        message: 'Видалено публікацію: ' + post.title.slice(0, 60),
        upserts: [{ path: CFG.dataPath, utf8: JSON.stringify(nextData, null, 2) + '\n' }],
        deletes: deletes,
        onProgress: setSaveProgress
      });

      state.data = nextData;
      setFlash('ok', 'Публікацію «' + post.title + '» видалено з GitHub. Сайт оновиться автоматично.');
      go('#dashboard');
    } catch (err) {
      showEditorErrors([err.message || 'Не вдалося видалити публікацію.']);
    } finally {
      state.busy = false;
    }
  }

  /* ======================================================================
     Налаштування сайту та SEO
     ====================================================================== */
  function renderSettings() {
    var s = state.data.settings || {};
    var repoUrl = 'https://github.com/' + state.owner + '/' + state.repo;

    var contentHtml = [
      '<div id="settingsErrorBox"></div>',
      '<div class="settings-grid">',
      '  <section class="form-card">',
      '    <h2 class="form-card-title">Налаштування сайту та SEO (Google)</h2>',
      '    <p class="field-hint">Зміни зберігаються в <code>' + esc(CFG.dataPath) + '</code> і застосовуються до всього сайту після автозбірки GitHub Actions.</p>',
      '    <form id="settingsForm">',
      '      <label class="field"><span class="field-label">Назва сайту</span><input class="input" id="setSiteName" value="' + esc(s.siteName || 'Історичні легенди Дмитрушок') + '" maxlength="120" required></label>',
      '      <label class="field"><span class="field-label">Підзаголовок</span><input class="input" id="setTagline" value="' + esc(s.siteTagline || '') + '" maxlength="180"></label>',
      '      <label class="field"><span class="field-label">Опис сайту для Google (meta description)</span><textarea class="input" id="setDesc" rows="3" maxlength="320">' + esc(s.siteDescription || '') + '</textarea></label>',
      '      <label class="field"><span class="field-label">Канонічна адреса сайту (SITE_URL)</span><input class="input" id="setSiteUrl" type="url" value="' + esc(s.siteUrl || '') + '" placeholder="Залиште порожнім для стандартного GitHub Pages URL"><span class="field-hint">Вкажіть лише якщо підключаєте власний домен (наприклад, <code>https://dmytrushky.ua</code>).</span></label>',
      '      <label class="field"><span class="field-label">Код верифікації Google Search Console</span><input class="input" id="setGoogleVerif" value="' + esc(s.googleVerification || '') + '" placeholder="Значення атрибута content з мета-тега Google"><span class="field-hint">Додасть <code>&lt;meta name="google-site-verification"&gt;</code> на всі сторінки сайту.</span></label>',
      '      <label class="field"><span class="field-label">Google Analytics ID (опціонально)</span><input class="input" id="setGaId" value="' + esc(s.googleAnalyticsId || '') + '" placeholder="G-XXXXXXXXXX"></label>',
      '      <label class="field"><span class="field-label">URL приймача історій від відвідувачів (Google Apps Script)</span><input class="input" id="setSubmissionEndpoint" type="url" value="' + esc(s.submissionEndpoint || '') + '" placeholder="https://script.google.com/macros/s/…/exec"><span class="field-hint">Адреса розгорнутого вебдодатка зі скрипту <code>scripts/google-apps-script.gs</code>, який зберігає надіслані фото й тексти на ваш Google Диск і надсилає лист на Gmail.</span></label>',
      '      <button class="btn-admin btn-admin-primary" type="submit" id="saveSettingsBtn">Зберегти налаштування у GitHub</button>',
      '      <div class="gh-progress" id="saveProgress" hidden><span id="saveProgressText">Зберігаємо…</span><div class="gh-progress-track"><div class="gh-progress-fill" id="saveProgressFill"></div></div></div>',
      '    </form>',
      '  </section>',

      '  <div class="settings-side">',
      '    <section class="form-card">',
      '      <h2 class="form-card-title">Підключення до GitHub</h2>',
      '      <dl class="info-list">',
      '        <div><dt>Акаунт</dt><dd><strong>@' + esc((state.user && state.user.login) || state.owner) + '</strong></dd></div>',
      '        <div><dt>Репозиторій</dt><dd><a class="link-inline" href="' + esc(repoUrl) + '" target="_blank" rel="noopener">' + esc(state.owner + '/' + state.repo) + ' ↗</a></dd></div>',
      '        <div><dt>Гілка</dt><dd><code>' + esc(state.branch) + '</code></dd></div>',
      '        <div><dt>Публічний URL</dt><dd>' + esc(CFG.siteUrl || window.location.origin + (CFG.basePath || '/')) + '</dd></div>',
      '      </dl>',
      '    </section>',

      '    <section class="form-card">',
      '      <h2 class="form-card-title">Індексація в Google</h2>',
      '      <p class="field-hint">Усі сторінки сайту генеруються як чистий статичний HTML із Schema.org, Open Graph, Sitemap та RSS.</p>',
      '      <ol class="steps-list">',
      '        <li>Відкрийте <a class="link-inline" href="https://search.google.com/search-console/" target="_blank" rel="noopener">Google Search Console ↗</a> та додайте адресу сайту як <strong>URL-префікс</strong>.</li>',
      '        <li>Оберіть підтвердження <strong>HTML-тег</strong>, скопіюйте код із <code>content="…"</code>, вставте зліва й натисніть «Зберегти».</li>',
      '        <li>Через 1 хвилину натисніть «Підтвердити» в Google та надішліть <code>sitemap.xml</code>.</li>',
      '      </ol>',
      '      <div class="seo-links">',
      '        <a href="' + esc(u('/sitemap.xml')) + '" target="_blank" rel="noopener">sitemap.xml ↗</a>',
      '        <a href="' + esc(u('/robots.txt')) + '" target="_blank" rel="noopener">robots.txt ↗</a>',
      '        <a href="' + esc(u('/rss.xml')) + '" target="_blank" rel="noopener">rss.xml ↗</a>',
      '        <a href="' + esc(repoUrl + '/actions') + '" target="_blank" rel="noopener">GitHub Actions ↗</a>',
      '      </div>',
      '    </section>',
      '  </div>',
      '</div>'
    ].join('');

    renderShell('settings', 'Налаштування і SEO', 'Параметри сайту, Google Search Console та підключення GitHub', '<a class="btn-admin btn-admin-ghost" href="#dashboard">← До публікацій</a>', contentHtml);

    document.getElementById('settingsForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      if (state.busy) return;
      state.busy = true;
      var btn = document.getElementById('saveSettingsBtn');
      btn.disabled = true;
      try {
        var nextData = JSON.parse(JSON.stringify(state.data));
        nextData.settings = Object.assign({}, nextData.settings || {}, {
          siteName: document.getElementById('setSiteName').value.trim() || 'Історичні легенди Дмитрушок',
          siteTagline: document.getElementById('setTagline').value.trim(),
          siteDescription: document.getElementById('setDesc').value.trim(),
          siteUrl: document.getElementById('setSiteUrl').value.trim().replace(/\/+$/, ''),
          googleVerification: document.getElementById('setGoogleVerif').value.trim(),
          googleAnalyticsId: document.getElementById('setGaId').value.trim(),
          submissionEndpoint: document.getElementById('setSubmissionEndpoint').value.trim()
        });
        await commitChanges({
          message: 'Оновлено налаштування сайту та SEO',
          upserts: [{ path: CFG.dataPath, utf8: JSON.stringify(nextData, null, 2) + '\n' }],
          onProgress: setSaveProgress
        });
        state.data = nextData;
        setFlash('ok', 'Налаштування збережено у GitHub! Сайт оновиться автоматично.');
        renderSettings();
      } catch (err) {
        var errBox = document.getElementById('settingsErrorBox');
        if (errBox) errBox.innerHTML = '<div class="flash flash-error"><span>' + esc(err.message || 'Не вдалося зберегти налаштування.') + '</span></div>';
      } finally {
        state.busy = false;
        if (btn) btn.disabled = false;
      }
    });
  }

  /* ======================================================================
     Головний рендер та ініціалізація
     ====================================================================== */
  function render() {
    if (!state.token || !state.data) {
      return renderLogin();
    }
    var route = getRoute();
    if (route.name === 'new') return renderEditor(null);
    if (route.name === 'edit') return renderEditor(route.id);
    if (route.name === 'settings') return renderSettings();
    return renderDashboard();
  }

  window.addEventListener('hashchange', function () {
    if (state.token && state.data) render();
  });

  (async function boot() {
    var saved = loadAuth();
    if (saved && saved.token) {
      try {
        await verifyAndLoad(saved.token, saved.owner || CFG.owner, saved.repo || CFG.repo, saved.branch || CFG.branch);
        render();
        return;
      } catch (err) {
        clearAuth();
        renderLogin('Збережена сесія GitHub недійсна: ' + (err.message || 'увійдіть повторно.'));
        return;
      }
    }
    renderLogin();
  })();
})();

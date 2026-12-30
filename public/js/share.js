/* ==========================================================================
   Історичні легенди Дмитрушок — форма надсилання історій та світлин
   Автоматичне стискання фото у браузері + відправка на Google Apps Script.
   ========================================================================== */
(function () {
  'use strict';

  var form = document.getElementById('shareForm');
  if (!form) return;

  var MAX_PHOTOS = 8;
  var MAX_RAW_MB = 25;
  var MAX_SIDE = 1600;
  var JPEG_QUALITY = 0.84;

  var endpoint = (form.getAttribute('data-endpoint') || '').trim();
  var formCard = document.getElementById('shareFormCard');
  var successCard = document.getElementById('shareSuccess');
  var successText = document.getElementById('shareSuccessText');
  var anotherBtn = document.getElementById('shareAnotherBtn');

  var photosInput = document.getElementById('sharePhotosInput');
  var dropzone = document.getElementById('shareDropzone');
  var photoList = document.getElementById('sharePhotoList');
  var photoCounter = document.getElementById('sharePhotoCounter');
  var errorBox = document.getElementById('shareError');
  var progressBox = document.getElementById('shareProgress');
  var progressLabel = document.getElementById('shareProgressLabel');
  var progressPct = document.getElementById('shareProgressPct');
  var progressBar = document.getElementById('shareProgressBar');
  var submitBtn = document.getElementById('shareSubmitBtn');

  var selectedPhotos = []; // { id, file, previewUrl, caption }
  var nextPhotoId = 1;
  var isSubmitting = false;

  function pluralUk(n, one, few, many) {
    var abs = Math.abs(Number(n)) % 100;
    var last = abs % 10;
    if (abs > 10 && abs < 20) return many;
    if (last === 1) return one;
    if (last >= 2 && last <= 4) return few;
    return many;
  }

  function showError(msg) {
    if (!errorBox) return;
    if (!msg) {
      errorBox.hidden = true;
      errorBox.textContent = '';
      return;
    }
    errorBox.textContent = msg;
    errorBox.hidden = false;
    errorBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function setProgress(pct, label) {
    if (!progressBox) return;
    var clamped = Math.max(0, Math.min(100, Math.round(pct)));
    progressBox.hidden = false;
    if (progressLabel) progressLabel.textContent = label || '';
    if (progressPct) progressPct.textContent = clamped + '%';
    if (progressBar) progressBar.style.width = clamped + '%';
  }

  function hideProgress() {
    if (progressBox) progressBox.hidden = true;
    if (progressBar) progressBar.style.width = '0%';
  }

  function updateCounter() {
    if (photoCounter) {
      photoCounter.textContent = 'Додано ' + selectedPhotos.length + ' з ' + MAX_PHOTOS + ' світлин';
    }
    if (photoList) {
      photoList.hidden = selectedPhotos.length === 0;
    }
  }

  function renderPhotoList() {
    if (!photoList) return;
    photoList.innerHTML = '';
    selectedPhotos.forEach(function (item, idx) {
      var card = document.createElement('div');
      card.className = 'share-photo-item';

      var thumbWrap = document.createElement('div');
      thumbWrap.className = 'share-photo-thumb';
      var img = document.createElement('img');
      img.src = item.previewUrl;
      img.alt = 'Світлина ' + (idx + 1);
      thumbWrap.appendChild(img);

      var removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'share-photo-remove';
      removeBtn.setAttribute('aria-label', 'Прибрати світлину ' + (idx + 1));
      removeBtn.innerHTML = '&times;';
      removeBtn.addEventListener('click', function () {
        if (isSubmitting) return;
        URL.revokeObjectURL(item.previewUrl);
        selectedPhotos = selectedPhotos.filter(function (p) { return p.id !== item.id; });
        renderPhotoList();
      });
      thumbWrap.appendChild(removeBtn);

      var capInput = document.createElement('input');
      capInput.type = 'text';
      capInput.className = 'share-photo-caption';
      capInput.maxLength = 180;
      capInput.placeholder = 'Підпис до фото (хто, де, коли)…';
      capInput.value = item.caption || '';
      capInput.addEventListener('input', function () {
        item.caption = capInput.value;
      });

      card.appendChild(thumbWrap);
      card.appendChild(capInput);
      photoList.appendChild(card);
    });
    updateCounter();
  }

  function addFiles(fileList) {
    if (isSubmitting || !fileList || !fileList.length) return;
    showError('');
    var files = Array.prototype.slice.call(fileList);
    var skipped = [];

    files.forEach(function (file) {
      if (selectedPhotos.length >= MAX_PHOTOS) {
        skipped.push('ліміт ' + MAX_PHOTOS + ' світлин');
        return;
      }
      if (!file.type || file.type.indexOf('image/') !== 0) {
        skipped.push(file.name + ' (не зображення)');
        return;
      }
      if (file.size > MAX_RAW_MB * 1024 * 1024) {
        skipped.push(file.name + ' (більше ' + MAX_RAW_MB + ' МБ)');
        return;
      }
      selectedPhotos.push({
        id: nextPhotoId++,
        file: file,
        previewUrl: URL.createObjectURL(file),
        caption: ''
      });
    });

    renderPhotoList();
    if (skipped.length) {
      showError('Деякі файли не додано: ' + skipped.slice(0, 3).join(', ') + '.');
    }
  }

  if (photosInput) {
    photosInput.addEventListener('change', function () {
      addFiles(photosInput.files);
      photosInput.value = '';
    });
  }

  if (dropzone) {
    ['dragenter', 'dragover'].forEach(function (ev) {
      dropzone.addEventListener(ev, function (e) {
        e.preventDefault();
        dropzone.classList.add('is-dragover');
      });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      dropzone.addEventListener(ev, function (e) {
        e.preventDefault();
        dropzone.classList.remove('is-dragover');
      });
    });
    dropzone.addEventListener('drop', function (e) {
      if (e.dataTransfer && e.dataTransfer.files) {
        addFiles(e.dataTransfer.files);
      }
    });
  }

  function compressImage(file) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      var objUrl = URL.createObjectURL(file);
      img.onload = function () {
        try {
          var w = img.naturalWidth || img.width;
          var h = img.naturalHeight || img.height;
          if (!w || !h) throw new Error('Порожнє зображення');
          var scale = Math.min(1, MAX_SIDE / Math.max(w, h));
          var tw = Math.max(1, Math.round(w * scale));
          var th = Math.max(1, Math.round(h * scale));

          var canvas = document.createElement('canvas');
          canvas.width = tw;
          canvas.height = th;
          var ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, tw, th);
          ctx.drawImage(img, 0, 0, tw, th);

          var dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
          var baseName = (file.name || 'photo').replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9а-яА-ЯіІїЇєЄґҐ_-]+/g, '_').slice(0, 48) || 'photo';
          resolve({
            name: baseName + '.jpg',
            mimeType: 'image/jpeg',
            width: tw,
            height: th,
            dataUrl: dataUrl
          });
        } catch (err) {
          reject(err);
        } finally {
          URL.revokeObjectURL(objUrl);
        }
      };
      img.onerror = function () {
        URL.revokeObjectURL(objUrl);
        reject(new Error('Не вдалося обробити світлину «' + file.name + '».'));
      };
      img.src = objUrl;
    });
  }

  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    if (isSubmitting) return;
    showError('');

    if (!endpoint) {
      showError('Надсилання тимчасово не налаштоване: редактор ще підключає приймач історій.');
      return;
    }

    var authorName = (document.getElementById('shareAuthor').value || '').trim();
    var contact = (document.getElementById('shareContact').value || '').trim();
    var anonymous = !!document.getElementById('shareAnonymous').checked;
    var category = (document.getElementById('shareCategory').value || '').trim();
    var period = (document.getElementById('sharePeriod').value || '').trim();
    var title = (document.getElementById('shareTitle').value || '').trim();
    var story = (document.getElementById('shareStory').value || '').trim();
    var consent = !!document.getElementById('shareConsent').checked;
    var website = (document.getElementById('shareWebsite').value || '').trim();

    if (authorName.length < 2) {
      showError('Будь ласка, вкажіть ваше ім’я (хоча б 2 літери).');
      document.getElementById('shareAuthor').focus();
      return;
    }
    if (title.length < 3) {
      showError('Будь ласка, напишіть короткий заголовок історії.');
      document.getElementById('shareTitle').focus();
      return;
    }
    if (story.length < 15 && selectedPhotos.length === 0) {
      showError('Напишіть текст історії (від 15 символів) або додайте хоча б одну світлину.');
      document.getElementById('shareStory').focus();
      return;
    }
    if (!consent) {
      showError('Підтвердіть, будь ласка, згоду на публікацію матеріалів в архіві.');
      document.getElementById('shareConsent').focus();
      return;
    }

    isSubmitting = true;
    if (submitBtn) submitBtn.disabled = true;

    try {
      var encodedPhotos = [];
      if (selectedPhotos.length) {
        for (var i = 0; i < selectedPhotos.length; i++) {
          var pct = 10 + Math.round(((i + 1) / selectedPhotos.length) * 55);
          setProgress(pct, 'Готуємо світлини (' + (i + 1) + ' з ' + selectedPhotos.length + ')…');
          var compressed = await compressImage(selectedPhotos[i].file);
          encodedPhotos.push({
            name: compressed.name,
            mimeType: compressed.mimeType,
            width: compressed.width,
            height: compressed.height,
            caption: (selectedPhotos[i].caption || '').trim(),
            dataUrl: compressed.dataUrl
          });
        }
      }

      setProgress(78, 'Надсилаємо історію в архів…');

      var payload = {
        authorName: authorName,
        anonymous: anonymous,
        contact: contact,
        category: category,
        period: period,
        title: title,
        story: story,
        photos: encodedPhotos,
        website: website,
        pageUrl: window.location.href
      };

      // Використовуємо text/plain, щоб браузер надсилав запит до Google Apps Script без CORS preflight
      var resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      });

      var resJson = null;
      try { resJson = await resp.json(); } catch (err) {}

      if (!resp.ok || !resJson || resJson.ok !== true) {
        throw new Error((resJson && resJson.error) || 'Сервер не зміг прийняти матеріали. Спробуйте ще раз через хвилину.');
      }

      setProgress(100, 'Готово!');

      var photosWord = encodedPhotos.length
        ? ' та ' + encodedPhotos.length + ' ' + pluralUk(encodedPhotos.length, 'світлину', 'світлини', 'світлин')
        : '';
      if (successText) {
        successText.textContent = 'Дякуємо, ' + authorName + '! Вашу історію «' + title + '»' + photosWord + ' успішно отримано. Після перегляду редактор додасть її на сайт.';
      }

      // Очищуємо форму та прев’ю
      selectedPhotos.forEach(function (p) { URL.revokeObjectURL(p.previewUrl); });
      selectedPhotos = [];
      renderPhotoList();
      form.reset();
      hideProgress();

      if (formCard) formCard.hidden = true;
      if (successCard) {
        successCard.hidden = false;
        successCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    } catch (err) {
      hideProgress();
      showError(err && err.message ? err.message : 'Не вдалося надіслати історію. Перевірте інтернет і спробуйте ще раз.');
    } finally {
      isSubmitting = false;
      if (submitBtn && endpoint) submitBtn.disabled = false;
    }
  });

  if (anotherBtn) {
    anotherBtn.addEventListener('click', function () {
      if (successCard) successCard.hidden = true;
      if (formCard) formCard.hidden = false;
      showError('');
      var authorEl = document.getElementById('shareAuthor');
      if (authorEl) authorEl.focus();
    });
  }
})();

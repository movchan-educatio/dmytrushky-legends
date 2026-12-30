/**
 * Приймач надісланих історій та світлин для сайту-архіву «Історичні легенди Дмитрушок».
 *
 * Як підключити (один раз, безкоштовно на вашому Google-акаунті):
 * 1. Відкрийте https://script.google.com/ → «Новий проєкт».
 * 2. Назвіть проєкт, наприклад: «Архів Дмитрушок — Приймач історій».
 * 3. Замініть увесь вміст Code.gs цим файлом і збережіть (Ctrl+S).
 * 4. Натисніть «Розгорнути» → «Нове розгортання» → тип «Вебдодаток»:
 *    - Виконувати як: «Я» (ваш Google-акаунт)
 *    - Хто має доступ: «Усі» (Anyone)
 *    Натисніть «Розгорнути» і дозвольте доступ до Google Диска, Таблиць і Gmail.
 * 5. Скопіюйте URL вебдодатка (https://script.google.com/macros/s/.../exec)
 *    і вставте його в адмінпанелі сайту → «Налаштування і SEO» → «URL приймача історій».
 *
 * Що робить скрипт при кожному надсиланні з сайту:
 * - Створює окрему підпапку в папці «Історії Дмитрушок — Надіслане» на Google Диску.
 * - Зберігає туди всі фотографії та файл «історія.txt» з текстом і підписами.
 * - Додає рядок у таблицю «Журнал надісланих історій» із посиланням на папку.
 * - Надсилає лист-сповіщення на ваш Gmail із текстом історії та посиланням на фото.
 */

var CONFIG = {
  ROOT_FOLDER_NAME: 'Історії Дмитрушок — Надіслане',
  SHEET_NAME: 'Журнал надісланих історій',
  SITE_NAME: 'Історичні легенди Дмитрушок',
  TIMEZONE: 'Europe/Kyiv',
  MAX_PHOTOS: 8,
  MAX_PER_HOUR: 30,
  MAX_PHOTO_BYTES: 4 * 1024 * 1024
};

function doGet() {
  return jsonResponse({
    ok: true,
    service: 'dmytrushky-archive-submissions',
    status: 'ready'
  });
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse({ ok: false, error: 'Порожній запит.' });
    }

    var data = JSON.parse(e.postData.contents);

    // Антиспам-перевірка (приховане поле, яке заповнюють лише боти)
    if (data.website && String(data.website).trim() !== '') {
      return jsonResponse({ ok: true, accepted: true });
    }

    // Обмеження частоти (захист квоти Google Диска та пошти)
    if (!checkRateLimit()) {
      return jsonResponse({ ok: false, error: 'Надто багато звернень за останню годину. Спробуйте трохи пізніше.' });
    }

    var authorName = cleanStr(data.authorName, 100);
    var anonymous = !!data.anonymous;
    var contact = cleanStr(data.contact, 120);
    var category = cleanStr(data.category, 80) || 'Не вказано';
    var period = cleanStr(data.period, 80);
    var title = cleanStr(data.title, 160);
    var story = cleanStr(data.story, 15000);
    var photos = Array.isArray(data.photos) ? data.photos.slice(0, CONFIG.MAX_PHOTOS) : [];

    if (authorName.length < 2) {
      return jsonResponse({ ok: false, error: 'Вкажіть ваше ім’я.' });
    }
    if (title.length < 3) {
      return jsonResponse({ ok: false, error: 'Вкажіть заголовок історії.' });
    }
    if (story.length < 15 && photos.length === 0) {
      return jsonResponse({ ok: false, error: 'Додайте текст історії або хоча б одну світлину.' });
    }

    var now = new Date();
    var stampFolder = Utilities.formatDate(now, CONFIG.TIMEZONE, 'yyyy-MM-dd_HH-mm');
    var stampHuman = Utilities.formatDate(now, CONFIG.TIMEZONE, 'dd.MM.yyyy HH:mm');

    var rootFolder = getOrCreateRootFolder();
    var subName = stampFolder + '_' + safeFilePart(authorName, 28) + '_' + safeFilePart(title, 36);
    var subFolder = rootFolder.createFolder(subName);

    // Зберігаємо світлини
    var savedPhotos = [];
    for (var i = 0; i < photos.length; i++) {
      var ph = photos[i] || {};
      var dataUrl = String(ph.dataUrl || '');
      var match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
      if (!match) continue;

      var mime = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
      var bytes = Utilities.base64Decode(match[2]);
      if (bytes.length > CONFIG.MAX_PHOTO_BYTES) continue;

      var ext = mime === 'image/png' ? 'png' : (mime === 'image/webp' ? 'webp' : 'jpg');
      var num = (i + 1 < 10 ? '0' : '') + (i + 1);
      var fileName = num + '_' + safeFilePart(String(ph.name || 'photo').replace(/\.[^.]+$/, ''), 32) + '.' + ext;
      var blob = Utilities.newBlob(bytes, mime, fileName);
      var file = subFolder.createFile(blob);

      savedPhotos.push({
        index: i + 1,
        fileName: fileName,
        caption: cleanStr(ph.caption, 200),
        url: file.getUrl()
      });
    }

    // Зберігаємо текстовий файл історії
    var txtLines = [
      'НАДІСЛАНА ІСТОРІЯ — ' + CONFIG.SITE_NAME,
      '====================================================',
      'Дата надсилання : ' + stampHuman,
      'Автор           : ' + authorName,
      'Ім’я на сайті   : ' + (anonymous ? 'Анонімно (не публікувати ім’я)' : authorName),
      'Контакт         : ' + (contact || 'не вказано'),
      'Тема            : ' + category,
      'Період / рік    : ' + (period || 'не вказано'),
      'Заголовок       : ' + title,
      'Світлин додано  : ' + savedPhotos.length,
      '',
      'ТЕКСТ ІСТОРІЇ:',
      '----------------------------------------------------',
      story || '(без тексту — надіслано лише світлини)',
      ''
    ];

    if (savedPhotos.length) {
      txtLines.push('СВІТЛИНИ ТА ПІДПИСИ:');
      txtLines.push('----------------------------------------------------');
      for (var j = 0; j < savedPhotos.length; j++) {
        var sp = savedPhotos[j];
        txtLines.push(sp.index + '. ' + sp.fileName + (sp.caption ? ' — ' + sp.caption : ' (без підпису)'));
      }
      txtLines.push('');
    }

    subFolder.createFile('історія.txt', txtLines.join('\n'), MimeType.PLAIN_TEXT);

    // Записуємо у Google Таблицю
    var folderUrl = subFolder.getUrl();
    appendToSheet(rootFolder, [
      stampHuman,
      authorName,
      anonymous ? 'Анонімно' : 'Публікувати',
      contact,
      category,
      title,
      period,
      savedPhotos.length,
      story.length > 500 ? story.slice(0, 500) + '…' : story,
      folderUrl
    ]);

    // Надсилаємо лист на Gmail власника
    sendEmailNotification({
      stampHuman: stampHuman,
      authorName: authorName,
      anonymous: anonymous,
      contact: contact,
      category: category,
      period: period,
      title: title,
      story: story,
      savedPhotos: savedPhotos,
      folderUrl: folderUrl
    });

    return jsonResponse({
      ok: true,
      photosSaved: savedPhotos.length
    });
  } catch (err) {
    return jsonResponse({
      ok: false,
      error: 'Внутрішня помилка приймача: ' + (err && err.message ? err.message : String(err))
    });
  }
}

/**
 * Допоміжна функція: запустіть один раз у редакторі Apps Script,
 * щоб створити папку, таблицю та перевірити права доступу.
 */
function testSetup() {
  var root = getOrCreateRootFolder();
  var sheet = getOrCreateSheet(root);
  Logger.log('Папка Google Диска: ' + root.getUrl());
  Logger.log('Журнал (Google Таблиця): ' + sheet.getUrl());
  Logger.log('Пошта для сповіщень: ' + Session.getEffectiveUser().getEmail());
}

function getOrCreateRootFolder() {
  var it = DriveApp.getFoldersByName(CONFIG.ROOT_FOLDER_NAME);
  if (it.hasNext()) return it.next();
  return DriveApp.createFolder(CONFIG.ROOT_FOLDER_NAME);
}

function getOrCreateSheet(rootFolder) {
  var files = rootFolder.getFilesByName(CONFIG.SHEET_NAME);
  if (files.hasNext()) {
    return SpreadsheetApp.open(files.next());
  }
  var ss = SpreadsheetApp.create(CONFIG.SHEET_NAME);
  var sheet = ss.getActiveSheet();
  sheet.setName('Надіслані історії');
  var headers = [
    'Дата',
    'Автор',
    'Публікація імені',
    'Контакт',
    'Тема',
    'Заголовок',
    'Період / рік',
    'Світлин',
    'Текст (фрагмент)',
    'Папка на Google Диску'
  ];
  sheet.appendRow(headers);
  sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#e9f0ec');
  sheet.setFrozenRows(1);

  // Переміщуємо таблицю у папку архіву
  var file = DriveApp.getFileById(ss.getId());
  file.moveTo(rootFolder);
  return ss;
}

function appendToSheet(rootFolder, rowValues) {
  try {
    var ss = getOrCreateSheet(rootFolder);
    var sheet = ss.getActiveSheet();
    sheet.appendRow(rowValues);
  } catch (err) {
    Logger.log('Помилка запису в таблицю: ' + err);
  }
}

function sendEmailNotification(info) {
  try {
    var to = Session.getEffectiveUser().getEmail();
    if (!to) return;

    var subject = 'Нова історія для архіву Дмитрушок: «' + info.title + '»';

    var plain = [
      'На сайт «' + CONFIG.SITE_NAME + '» надійшла нова історія від відвідувача.',
      '',
      'Дата: ' + info.stampHuman,
      'Автор: ' + info.authorName + (info.anonymous ? ' (просить опублікувати анонімно)' : ''),
      'Контакт: ' + (info.contact || 'не вказано'),
      'Тема: ' + info.category,
      'Період: ' + (info.period || 'не вказано'),
      'Заголовок: ' + info.title,
      'Світлин: ' + info.savedPhotos.length,
      '',
      'Папка з фото та текстом на Google Диску:',
      info.folderUrl,
      '',
      'Текст історії:',
      info.story || '(без тексту)'
    ].join('\n');

    var photosHtml = '';
    if (info.savedPhotos.length) {
      var li = info.savedPhotos.map(function (p) {
        return '<li><a href="' + escHtml(p.url) + '">' + escHtml(p.fileName) + '</a>' + (p.caption ? ' — ' + escHtml(p.caption) : '') + '</li>';
      }).join('');
      photosHtml = '<h3 style="margin:18px 0 8px;color:#143528;">Світлини (' + info.savedPhotos.length + ')</h3><ol style="margin:0;padding-left:20px;">' + li + '</ol>';
    }

    var htmlBody = [
      '<div style="font-family:Arial,sans-serif;max-width:620px;color:#1e2621;line-height:1.6;">',
      '  <div style="background:#183a2c;color:#f6f1e7;padding:18px 22px;border-radius:8px 8px 0 0;">',
      '    <div style="font-size:12px;text-transform:uppercase;letter-spacing:.08em;color:#e0b768;">' + escHtml(CONFIG.SITE_NAME) + '</div>',
      '    <h2 style="margin:6px 0 0;font-size:20px;">Нова історія від односельця</h2>',
      '  </div>',
      '  <div style="border:1px solid #dfd8ca;border-top:0;padding:20px 22px;background:#fcfaf4;border-radius:0 0 8px 8px;">',
      '    <p style="margin:0 0 12px;"><strong>Заголовок:</strong> ' + escHtml(info.title) + '</p>',
      '    <p style="margin:0 0 6px;"><strong>Автор:</strong> ' + escHtml(info.authorName) + (info.anonymous ? ' <em>(просить не публікувати ім’я)</em>' : '') + '</p>',
      '    <p style="margin:0 0 6px;"><strong>Контакт:</strong> ' + escHtml(info.contact || 'не вказано') + '</p>',
      '    <p style="margin:0 0 6px;"><strong>Тема:</strong> ' + escHtml(info.category) + (info.period ? ' · <strong>Період:</strong> ' + escHtml(info.period) : '') + '</p>',
      '    <p style="margin:0 0 14px;"><strong>Дата:</strong> ' + escHtml(info.stampHuman) + '</p>',
      '    <div style="padding:14px 16px;background:#fff;border:1px solid #e4dfd3;border-radius:6px;white-space:pre-wrap;">' + escHtml(info.story || '(без тексту — надіслано лише світлини)') + '</div>',
      photosHtml,
      '    <p style="margin:22px 0 4px;">',
      '      <a href="' + escHtml(info.folderUrl) + '" style="display:inline-block;background:#183a2c;color:#ffffff;text-decoration:none;padding:11px 18px;border-radius:6px;font-weight:bold;">Відкрити папку зі світлинами на Google Диску</a>',
      '    </p>',
      '  </div>',
      '</div>'
    ].join('');

    MailApp.sendEmail({
      to: to,
      subject: subject,
      body: plain,
      htmlBody: htmlBody
    });
  } catch (err) {
    Logger.log('Помилка надсилання листа: ' + err);
  }
}

function checkRateLimit() {
  try {
    var cache = CacheService.getScriptCache();
    var bucket = 'dmytrushky_hr_' + Math.floor(Date.now() / 3600000);
    var count = Number(cache.get(bucket) || '0');
    if (count >= CONFIG.MAX_PER_HOUR) return false;
    cache.put(bucket, String(count + 1), 3700);
    return true;
  } catch (err) {
    return true;
  }
}

function cleanStr(val, maxLen) {
  return String(val == null ? '' : val).trim().slice(0, maxLen || 200);
}

function safeFilePart(str, maxLen) {
  var cleaned = String(str || '')
    .replace(/[\\/:*?"<>|#%\r\n\t]+/g, ' ')
    .replace(/\s+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLen || 32);
  return cleaned || 'item';
}

function escHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

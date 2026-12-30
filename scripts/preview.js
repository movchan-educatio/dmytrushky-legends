'use strict';

/**
 * Локальний сервер попереднього перегляду зібраного статичного сайту (dist/).
 * Підтримує BASE_PATH (наприклад BASE_PATH=/dmytrushky-legends) та 404.html як GitHub Pages.
 */

const fs = require('fs');
const path = require('path');
const express = require('express');

const ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT, 'dist');
const PORT = Number(process.env.PORT || 3000);
const BASE_PATH = (() => {
  const s = String(process.env.BASE_PATH || '').trim().replace(/^\/+|\/+$/g, '');
  return s ? '/' + s : '';
})();

if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
  console.error('Тека dist/ порожня. Спочатку виконайте: npm run build');
  process.exit(1);
}

const app = express();
app.disable('x-powered-by');

app.use(BASE_PATH || '/', express.static(DIST_DIR, {
  extensions: ['html'],
  index: 'index.html'
}));

if (BASE_PATH) {
  app.get('/', (req, res) => res.redirect(302, `${BASE_PATH}/`));
}

app.use((req, res) => {
  const notFound = path.join(DIST_DIR, '404.html');
  res.status(404);
  if (fs.existsSync(notFound)) {
    res.type('text/html').sendFile(notFound);
  } else {
    res.send('404 Not Found');
  }
});

app.listen(PORT, '127.0.0.1', () => {
  console.log(`Локальний перегляд: http://127.0.0.1:${PORT}${BASE_PATH || '/'}`);
  console.log(`Адмінпанель:        http://127.0.0.1:${PORT}${BASE_PATH}/admin/`);
});

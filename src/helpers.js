'use strict';

const sanitizeHtml = require('sanitize-html');

const MONTHS_UK = [
  'січня', 'лютого', 'березня', 'квітня', 'травня', 'червня',
  'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'
];

function kyivParts(dateInput) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return null;
  const fmt = new Intl.DateTimeFormat('uk-UA', {
    timeZone: 'Europe/Kyiv', year: 'numeric', month: 'numeric', day: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: false
  });
  const parts = {};
  for (const p of fmt.formatToParts(d)) parts[p.type] = p.value;
  return { day: Number(parts.day), month: Number(parts.month), year: Number(parts.year), hour: parts.hour, minute: parts.minute };
}

/** 16 травня 2026 */
function formatDate(dateInput, style = 'long') {
  const p = kyivParts(dateInput);
  if (!p) return '';
  const dd = String(p.day).padStart(2, '0');
  const mm = String(p.month).padStart(2, '0');
  if (style === 'numeric') return `${dd}.${mm}.${p.year}`;
  if (style === 'iso') return `${p.year}-${mm}-${dd}`;
  if (style === 'short') return `${p.day} ${MONTHS_UK[p.month - 1]} ${p.year}`;
  if (style === 'monthYear') return `${MONTHS_UK[p.month - 1]} ${p.year}`;
  return `${p.day} ${MONTHS_UK[p.month - 1]} ${p.year}`;
}

function formatDateTime(dateInput) {
  const p = kyivParts(dateInput);
  if (!p) return '';
  return `${formatDate(dateInput, 'short')}, ${p.hour}:${p.minute}`;
}

function formatDuration(ms) {
  const total = Math.round((Number(ms) || 0) / 1000);
  if (!total) return '';
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatDurationIso(ms) {
  const total = Math.max(1, Math.round((Number(ms) || 0) / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `PT${h ? h + 'H' : ''}${m ? m + 'M' : ''}${s || (!h && !m) ? s + 'S' : ''}`;
}

function readingTime(html) {
  const text = stripHtml(html || '');
  const words = text ? text.split(/\s+/).filter(Boolean).length : 0;
  return Math.max(1, Math.round(words / 180));
}

function stripHtml(html) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<\/(p|h[1-6]|li|blockquote|div)>/gi, ' ')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&hellip;/g, '…')
    .replace(/&mdash;/g, '—')
    .replace(/&ndash;/g, '–')
    .replace(/&laquo;/g, '«')
    .replace(/&raquo;/g, '»')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function truncate(text, len = 180) {
  const t = String(text || '').trim();
  if (t.length <= len) return t;
  const cut = t.slice(0, len);
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > len * 0.55 ? cut.slice(0, lastSpace) : cut).replace(/[\s,.;:—–-]+$/, '') + '…';
}

const SANITIZE_OPTIONS = {
  allowedTags: ['p', 'br', 'h2', 'h3', 'h4', 'strong', 'b', 'em', 'i', 'u', 's', 'blockquote', 'ul', 'ol', 'li', 'a', 'hr', 'figure', 'figcaption'],
  allowedAttributes: {
    a: ['href', 'title', 'target', 'rel'],
    p: ['style'],
    figure: ['class'],
    figcaption: ['class']
  },
  allowedStyles: {
    p: { 'text-align': [/^left$/, /^right$/, /^center$/, /^justify$/] }
  },
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  transformTags: {
    b: 'strong',
    i: 'em',
    h1: 'h2',
    h5: 'h3',
    h6: 'h3',
    a: (tagName, attribs) => {
      const href = attribs.href || '';
      const external = /^https?:\/\//i.test(href);
      return {
        tagName: 'a',
        attribs: {
          href,
          ...(attribs.title ? { title: attribs.title } : {}),
          ...(external ? { target: '_blank', rel: 'noopener noreferrer nofollow' } : {})
        }
      };
    }
  },
  exclusiveFilter: (frame) => frame.tag === 'p' && !frame.text.trim() && !frame.mediaChildren.length
};

function sanitizePostHtml(html) {
  let clean = String(html || '');
  // Прибираємо порожні абзаци, які часто залишає contenteditable
  clean = clean.replace(/<p>(?:\s|&nbsp;|<br\s*\/?>)*<\/p>/gi, '');
  clean = sanitizeHtml(clean, SANITIZE_OPTIONS);
  clean = clean.replace(/<p>(?:\s|&nbsp;)*<\/p>/gi, '');
  return clean.trim();
}

function slugify(input) {
  const map = {
    а: 'a', б: 'b', в: 'v', г: 'h', ґ: 'g', д: 'd', е: 'e', є: 'ie', ж: 'zh', з: 'z', и: 'y',
    і: 'i', ї: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's',
    т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ь: '', ю: 'iu', я: 'ia',
    ы: 'y', э: 'e', ъ: '', ё: 'e',
    а́: 'a', е́: 'e', и́: 'y', о́: 'o', у́: 'u', і́: 'i'
  };
  return String(input || '')
    .toLowerCase()
    .replace(/[’'`ʼ]/g, '')
    .split('')
    .map((ch) => (map[ch] !== undefined ? map[ch] : ch))
    .join('')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 90) || 'post';
}

function plural(n, one, few, many) {
  const abs = Math.abs(Number(n)) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return many;
  if (last === 1) return one;
  if (last >= 2 && last <= 4) return few;
  return many;
}

function jsonLd(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

function safeEqual(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ba.length !== bb.length) return false;
  return require('crypto').timingSafeEqual(ba, bb);
}

function baseUrl(req) {
  const configured = (process.env.SITE_URL || '').replace(/\/+$/, '');
  if (configured) return configured;
  return `${req.protocol}://${req.get('host')}`;
}

function absoluteUrl(req, pathname = '/') {
  const base = baseUrl(req);
  if (!pathname || pathname === '/') return base + '/';
  return base + (pathname.startsWith('/') ? pathname : '/' + pathname);
}

function encodeURIComponentPath(p) {
  return String(p || '').split('/').map(encodeURIComponent).join('/');
}

function parsePositiveInt(value, fallback = 1) {
  const n = parseInt(value, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function kyivOffsetMs(instant) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Kyiv', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
  }).formatToParts(instant).reduce((acc, p) => { acc[p.type] = p.value; return acc; }, {});
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour % 24, +parts.minute, +parts.second);
  return asUtc - instant.getTime();
}

function normalizeIsoDate(value) {
  if (!value) return new Date().toISOString();
  // datetime-local дає 'YYYY-MM-DDTHH:mm' — трактуємо як київський час
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) {
    const [datePart, timePart] = value.split('T');
    const [y, m, d] = datePart.split('-').map(Number);
    const [hh, mm] = timePart.split(':').map(Number);
    const localAsUtc = Date.UTC(y, m - 1, d, hh, mm, 0);
    let utc = localAsUtc;
    for (let i = 0; i < 3; i++) {
      utc = localAsUtc - kyivOffsetMs(new Date(utc));
    }
    return new Date(utc).toISOString();
  }
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

function toKyivInputValue(iso) {
  const p = kyivParts(iso);
  if (!p) return '';
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}T${p.hour}:${p.minute}`;
}

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

module.exports = {
  formatDate, formatDateTime, formatDuration, formatDurationIso, readingTime, stripHtml, truncate,
  sanitizePostHtml, slugify, plural, jsonLd, safeEqual, baseUrl, absoluteUrl,
  parsePositiveInt, normalizeIsoDate, toKyivInputValue, escapeXml, MONTHS_UK
};

'use strict';

/**
 * Генератор статичного сайту «Історичні легенди Дмитрушок» для GitHub Pages.
 * Читає content/data.json, рендерить EJS-сторінки, створює sitemap.xml, robots.txt,
 * rss.xml, search-index.json, manifest.webmanifest та копіює public/ у dist/.
 */

const fs = require('fs');
const path = require('path');
const ejs = require('ejs');
const h = require('../src/helpers');

const ROOT = path.resolve(__dirname, '..');
const DATA_FILE = path.join(ROOT, 'content', 'data.json');
const VIEWS_DIR = path.join(ROOT, 'views');
const PUBLIC_DIR = path.join(ROOT, 'public');
const DIST_DIR = path.join(ROOT, 'dist');

function normalizeBasePath(bp) {
  const s = String(bp || '').trim().replace(/^\/+|\/+$/g, '');
  return s ? '/' + s : '';
}

function normalizeSiteUrl(url) {
  return String(url || '').trim().replace(/\/+$/, '');
}

function writeOut(relPath, content) {
  const full = path.join(DIST_DIR, relPath);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, 'utf8');
}

function copyDir(src, dest) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function renderTemplate(templateName, locals) {
  const filename = path.join(VIEWS_DIR, templateName + '.ejs');
  const source = fs.readFileSync(filename, 'utf8');
  return ejs.render(source, locals, { filename, views: [VIEWS_DIR] });
}

function build() {
  if (!fs.existsSync(DATA_FILE)) {
    throw new Error(`Не знайдено ${DATA_FILE}`);
  }
  const raw = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  const settings = raw.settings || {};

  const githubOwner = process.env.GITHUB_OWNER || settings.githubOwner || 'movchan-educatio';
  const githubRepo = process.env.GITHUB_REPO || settings.githubRepo || 'dmytrushky-legends';
  const githubBranch = process.env.GITHUB_BRANCH || settings.githubBranch || 'main';

  const basePath = normalizeBasePath(
    process.env.BASE_PATH !== undefined ? process.env.BASE_PATH : ''
  );

  const defaultSiteUrl = basePath
    ? `https://${githubOwner}.github.io${basePath}`
    : (settings.siteUrl || `https://${githubOwner}.github.io/${githubRepo}`);
  const siteUrl = normalizeSiteUrl(process.env.SITE_URL || settings.siteUrl || defaultSiteUrl);

  const assetVersion = Date.now().toString(36);
  const year = new Date().getFullYear();

  const site = {
    siteName: settings.siteName || 'Історичні легенди Дмитрушок',
    siteTagline: settings.siteTagline || 'Сайт-архів історії села Дмитрушки',
    siteDescription: settings.siteDescription || 'Історичні легенди Дмитрушок — сайт-архів історії села Дмитрушки (Уманський район, Черкаська область): історії, світлини, відео, школа, храм, вулиці, культура та люди.',
    siteUrl,
    googleVerification: process.env.GOOGLE_SITE_VERIFICATION || settings.googleVerification || '',
    googleAnalyticsId: process.env.GA_MEASUREMENT_ID || settings.googleAnalyticsId || '',
    visitorCounterNamespace: settings.visitorCounterNamespace || `${githubOwner}-${githubRepo}`,
    submissionEndpoint: process.env.SUBMISSION_ENDPOINT || settings.submissionEndpoint || '',
    githubOwner,
    githubRepo,
    githubBranch
  };

  function u(p = '/') {
    if (!p) return basePath ? `${basePath}/` : '/';
    if (/^(https?:|mailto:|tel:|data:|#)/i.test(p)) return p;
    const clean = p.startsWith('/') ? p : '/' + p;
    return basePath + clean;
  }

  function abs(p = '/') {
    if (!p || p === '/') return `${siteUrl}/`;
    if (/^https?:\/\//i.test(p)) return p;
    const clean = p.startsWith('/') ? p : '/' + p;
    return `${siteUrl}${clean}`;
  }

  function asset(p) {
    return `${u(p)}?v=${assetVersion}`;
  }

  // Підготовка категорій і постів
  const categoriesRaw = (raw.categories || []).slice().sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0) || a.id - b.id);
  const catById = new Map(categoriesRaw.map((c) => [Number(c.id), c]));

  const allPosts = (raw.posts || []).map((p) => {
    const cat = catById.get(Number(p.category_id)) || null;
    const media = (Array.isArray(p.media) ? p.media : [])
      .slice()
      .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0) || (a.id || 0) - (b.id || 0));
    const photos = media.filter((m) => m.type === 'image');
    const videos = media.filter((m) => m.type === 'video');
    const cleanHtml = h.sanitizePostHtml(p.content_html || '');
    const excerpt = (p.excerpt || h.truncate(h.stripHtml(cleanHtml), 190)).trim();
    return {
      ...p,
      content_html: cleanHtml,
      excerpt,
      reading_minutes: p.reading_minutes || h.readingTime(cleanHtml),
      category_name: cat ? cat.name : '',
      category_slug: cat ? cat.slug : '',
      media,
      photos,
      videos,
      photo_count: photos.length,
      video_count: videos.length,
      cover: photos[0] ? (photos[0].thumb || photos[0].file) : '',
      cover_full: photos[0] ? photos[0].file : '',
      video_poster: videos[0] ? videos[0].poster : ''
    };
  });

  const publishedPosts = allPosts
    .filter((p) => p.published)
    .sort((a, b) => String(b.published_at || '').localeCompare(String(a.published_at || '')) || b.id - a.id);

  const categories = categoriesRaw.map((c) => ({
    ...c,
    post_count: publishedPosts.filter((p) => Number(p.category_id) === Number(c.id)).length
  }));

  const allPhotos = [];
  const allVideos = [];
  for (const p of publishedPosts) {
    for (const m of p.photos) {
      allPhotos.push({
        ...m,
        post_id: p.id,
        post_slug: p.slug,
        post_title: p.title,
        post_date: p.published_at,
        category_name: p.category_name,
        category_slug: p.category_slug
      });
    }
    for (const v of p.videos) {
      allVideos.push({
        ...v,
        post_id: p.id,
        post_slug: p.slug,
        post_title: p.title,
        post_excerpt: p.excerpt,
        post_date: p.published_at,
        author_name: p.author_name,
        category_name: p.category_name,
        category_slug: p.category_slug
      });
    }
  }

  const stats = {
    posts: publishedPosts.length,
    photos: allPhotos.length,
    videos: allVideos.length,
    categories: categories.length
  };

  // Мозаїка на головній — по одній кращій світлині з різних постів (до 9)
  const galleryPreview = [];
  const seenPosts = new Set();
  for (const img of allPhotos) {
    if (seenPosts.has(img.post_id)) continue;
    seenPosts.add(img.post_id);
    galleryPreview.push(img);
    if (galleryPreview.length >= 9) break;
  }
  if (galleryPreview.length < 9) {
    for (const img of allPhotos) {
      if (galleryPreview.includes(img)) continue;
      galleryPreview.push(img);
      if (galleryPreview.length >= 9) break;
    }
  }

  function orgSchema() {
    return {
      '@type': 'Organization',
      '@id': `${siteUrl}/#organization`,
      name: site.siteName,
      url: abs('/'),
      logo: { '@type': 'ImageObject', url: abs('/img/logo.png'), width: 512, height: 512 },
      description: site.siteDescription
    };
  }

  function breadcrumbSchema(items) {
    return {
      '@type': 'BreadcrumbList',
      itemListElement: items.map((item, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: item.name,
        item: abs(item.path)
      }))
    };
  }

  function coverAbsUrl(post) {
    if (post.cover_full) return abs(post.cover_full);
    if (post.cover) return abs(post.cover);
    if (post.video_poster) return abs(post.video_poster);
    return abs('/img/og-default.jpg');
  }

  function baseLocals(currentPath, meta, schema = []) {
    return {
      site,
      h,
      u,
      abs,
      asset,
      basePath,
      assetVersion,
      currentPath,
      year,
      footerCategories: categories,
      meta: {
        title: site.siteName,
        description: site.siteDescription,
        canonical: abs(currentPath),
        image: abs('/img/og-default.jpg'),
        type: 'website',
        noindex: false,
        ...meta
      },
      schema
    };
  }

  // Очищуємо dist/
  fs.rmSync(DIST_DIR, { recursive: true, force: true });
  fs.mkdirSync(DIST_DIR, { recursive: true });

  // Копіюємо статичні ресурси
  copyDir(path.join(PUBLIC_DIR, 'css'), path.join(DIST_DIR, 'css'));
  // Додаємо ?v= до @import у зібраних style.css та admin.css, щоб кеш оновлювався миттєво
  for (const agg of ['style.css', 'admin.css']) {
    const aggPath = path.join(DIST_DIR, 'css', agg);
    if (fs.existsSync(aggPath)) {
      const css = fs.readFileSync(aggPath, 'utf8').replace(/url\("([^"]+\.css)"\)/g, `url("$1?v=${assetVersion}")`);
      fs.writeFileSync(aggPath, css, 'utf8');
    }
  }
  copyDir(path.join(PUBLIC_DIR, 'js'), path.join(DIST_DIR, 'js'));
  copyDir(path.join(PUBLIC_DIR, 'img'), path.join(DIST_DIR, 'img'));
  copyDir(path.join(PUBLIC_DIR, 'uploads'), path.join(DIST_DIR, 'uploads'));
  if (fs.existsSync(path.join(PUBLIC_DIR, 'img', 'favicon.ico'))) {
    fs.copyFileSync(path.join(PUBLIC_DIR, 'img', 'favicon.ico'), path.join(DIST_DIR, 'favicon.ico'));
  }

  // 1. Головна сторінка
  const featured = publishedPosts.find((p) => p.featured) || publishedPosts[0] || null;
  const bySlug = (slug) => publishedPosts.find((p) => p.slug === slug) || null;
  const usedHeroIds = new Set(featured ? [featured.id] : []);
  function pickHero(preferredSlug) {
    const pref = preferredSlug ? bySlug(preferredSlug) : null;
    if (pref && !usedHeroIds.has(pref.id)) {
      usedHeroIds.add(pref.id);
      return pref;
    }
    const fallback = publishedPosts.find((p) => !usedHeroIds.has(p.id) && (p.cover || p.video_poster))
      || publishedPosts.find((p) => !usedHeroIds.has(p.id))
      || null;
    if (fallback) usedHeroIds.add(fallback.id);
    return fallback;
  }
  const heroBig = pickHero('khram-sviatykh-apostoliv-petra-i-pavla');
  const heroSmall1 = pickHero('istoriia-nashoi-shkoly-u-foto');
  const heroSmall2 = pickHero('dmytrushky-v-roky-okupatsii-ta-vyzvolennia');
  const aboutHero = bySlug('khram-sviatykh-apostoliv-petra-i-pavla') || publishedPosts.find((p) => p.cover) || null;
  const latest = publishedPosts.filter((p) => !featured || p.id !== featured.id).slice(0, 6);

  writeOut('index.html', renderTemplate('index', {
    ...baseLocals('/', {
      title: `${site.siteName} — сайт-архів історії села Дмитрушки`,
      description: site.siteDescription,
      canonical: abs('/'),
      image: abs('/img/og-default.jpg')
    }, [
      {
        '@type': 'WebSite',
        '@id': `${siteUrl}/#website`,
        url: abs('/'),
        name: site.siteName,
        description: site.siteDescription,
        inLanguage: 'uk-UA',
        publisher: { '@id': `${siteUrl}/#organization` },
        potentialAction: {
          '@type': 'SearchAction',
          target: { '@type': 'EntryPoint', urlTemplate: `${abs('/poshuk/')}?q={search_term_string}` },
          'query-input': 'required name=search_term_string'
        }
      },
      orgSchema()
    ]),
    pageTitle: 'Головна',
    featured,
    latest,
    categories,
    stats,
    galleryPreview,
    videos: allVideos,
    heroBig,
    heroSmall1,
    heroSmall2,
    aboutHero,
    bodyClass: 'page-home'
  }));

  // 2. Усі історії (/istories/)
  writeOut('istories/index.html', renderTemplate('archive', {
    ...baseLocals('/istories/', {
      title: `Усі історії — ${site.siteName}`,
      description: 'Повний перелік публікацій про історію села Дмитрушки: школа, храм, вулиці, культура, люди та пам’ять. Читайте сайт-архів «Історичні легенди Дмитрушок».',
      canonical: abs('/istories/')
    }, [
      {
        '@type': 'CollectionPage',
        name: 'Усі історії',
        url: abs('/istories/'),
        inLanguage: 'uk-UA',
        isPartOf: { '@id': `${siteUrl}/#website` },
        mainEntity: {
          '@type': 'ItemList',
          numberOfItems: publishedPosts.length,
          itemListElement: publishedPosts.slice(0, 30).map((p, i) => ({
            '@type': 'ListItem', position: i + 1, name: p.title, url: abs(`/istoria/${p.slug}/`)
          }))
        }
      },
      breadcrumbSchema([{ name: 'Головна', path: '/' }, { name: 'Усі історії', path: '/istories/' }])
    ]),
    pageTitle: 'Усі історії',
    archiveTitle: 'Усі історії',
    archiveLead: 'Від перших вулиць і храму до шкільних свят і спогадів односельців — усі публікації архіву в одному місці.',
    posts: publishedPosts,
    categories,
    activeCategory: null,
    stats,
    bodyClass: 'page-archive'
  }));

  // 3. Категорії (/tema/:slug/)
  for (const cat of categories) {
    const catPosts = publishedPosts.filter((p) => Number(p.category_id) === Number(cat.id));
    const catPath = `/tema/${cat.slug}/`;
    writeOut(`tema/${cat.slug}/index.html`, renderTemplate('archive', {
      ...baseLocals(catPath, {
        title: `${cat.name} — ${site.siteName}`,
        description: cat.description || `Публікації на тему «${cat.name}» про історію села Дмитрушки.`,
        canonical: abs(catPath),
        image: catPosts[0] ? coverAbsUrl(catPosts[0]) : abs('/img/og-default.jpg')
      }, [
        {
          '@type': 'CollectionPage',
          name: cat.name,
          description: cat.description || '',
          url: abs(catPath),
          inLanguage: 'uk-UA',
          isPartOf: { '@id': `${siteUrl}/#website` },
          mainEntity: {
            '@type': 'ItemList',
            numberOfItems: catPosts.length,
            itemListElement: catPosts.slice(0, 30).map((p, i) => ({
              '@type': 'ListItem', position: i + 1, name: p.title, url: abs(`/istoria/${p.slug}/`)
            }))
          }
        },
        breadcrumbSchema([
          { name: 'Головна', path: '/' },
          { name: 'Усі історії', path: '/istories/' },
          { name: cat.name, path: catPath }
        ])
      ]),
      pageTitle: cat.name,
      archiveTitle: cat.name,
      archiveLead: cat.description || `Публікації на тему «${cat.name}».`,
      posts: catPosts,
      categories,
      activeCategory: cat,
      stats,
      bodyClass: 'page-archive'
    }));
  }

  // 4. Окремі історії (/istoria/:slug/)
  for (let i = 0; i < publishedPosts.length; i++) {
    const post = publishedPosts[i];
    const prevPost = i > 0 ? publishedPosts[i - 1] : null;
    const nextPost = i < publishedPosts.length - 1 ? publishedPosts[i + 1] : null;
    const sameCat = publishedPosts.filter((p) => p.id !== post.id && p.category_id === post.category_id);
    const otherCat = publishedPosts.filter((p) => p.id !== post.id && p.category_id !== post.category_id);
    const related = sameCat.concat(otherCat).slice(0, 3);

    const postPath = `/istoria/${post.slug}/`;
    const canonical = abs(postPath);
    const photoUrls = post.photos.map((m) => abs(m.file));
    if (post.video_poster) photoUrls.push(abs(post.video_poster));
    const description = (post.excerpt || h.truncate(h.stripHtml(post.content_html), 170) || post.title).trim();
    const authorName = post.author_name || 'Архів села';

    const schema = [
      {
        '@type': 'Article',
        '@id': `${canonical}#article`,
        headline: post.title,
        description,
        image: photoUrls.length ? photoUrls : [abs('/img/og-default.jpg')],
        datePublished: post.published_at,
        dateModified: post.updated_at || post.published_at,
        inLanguage: 'uk-UA',
        articleSection: post.category_name || 'Історія села',
        wordCount: h.stripHtml(post.content_html).split(/\s+/).filter(Boolean).length,
        isAccessibleForFree: true,
        author: { '@type': 'Person', name: authorName, ...(post.author_url ? { sameAs: post.author_url } : {}) },
        publisher: { '@id': `${siteUrl}/#organization` },
        mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
        isPartOf: { '@id': `${siteUrl}/#website` }
      },
      breadcrumbSchema([
        { name: 'Головна', path: '/' },
        { name: 'Усі історії', path: '/istories/' },
        ...(post.category_slug ? [{ name: post.category_name, path: `/tema/${post.category_slug}/` }] : []),
        { name: post.title, path: postPath }
      ])
    ];
    for (const v of post.videos) {
      schema.push({
        '@type': 'VideoObject',
        name: post.title,
        description,
        thumbnailUrl: v.poster ? [abs(v.poster)] : [abs('/img/og-default.jpg')],
        uploadDate: post.published_at,
        ...(v.duration_ms ? { duration: h.formatDurationIso(v.duration_ms) } : {}),
        contentUrl: abs(v.file),
        inLanguage: 'uk-UA',
        isPartOf: { '@id': `${canonical}#article` }
      });
    }
    if (post.photos.length) {
      schema.push({
        '@type': 'ImageGallery',
        '@id': `${canonical}#gallery`,
        name: `Світлини до публікації «${post.title}»`,
        numberOfItems: post.photos.length,
        image: post.photos.map((m) => abs(m.file))
      });
    }

    writeOut(`istoria/${post.slug}/index.html`, renderTemplate('post', {
      ...baseLocals(postPath, {
        title: `${post.title} — ${site.siteName}`,
        description,
        canonical,
        image: photoUrls[0] || abs('/img/og-default.jpg'),
        type: 'article',
        publishedTime: post.published_at,
        modifiedTime: post.updated_at || post.published_at,
        author: authorName,
        section: post.category_name || ''
      }, schema),
      pageTitle: post.title,
      post,
      photos: post.photos,
      videos: post.videos,
      prevPost,
      nextPost,
      related,
      pageUrl: canonical,
      bodyClass: 'page-post'
    }));
  }

  // 5. Фотоархів (/svitlyny/ та /svitlyny/page/2/ ...)
  const perPage = 24;
  const galleryTotal = allPhotos.length;
  const galleryPages = Math.max(1, Math.ceil(galleryTotal / perPage));
  for (let page = 1; page <= galleryPages; page++) {
    const slice = allPhotos.slice((page - 1) * perPage, page * perPage);
    const curPath = page === 1 ? '/svitlyny/' : `/svitlyny/page/${page}/`;
    const prevPath = page > 1 ? (page === 2 ? '/svitlyny/' : `/svitlyny/page/${page - 1}/`) : null;
    const nextPath = page < galleryPages ? `/svitlyny/page/${page + 1}/` : null;

    writeOut(page === 1 ? 'svitlyny/index.html' : `svitlyny/page/${page}/index.html`, renderTemplate('gallery', {
      ...baseLocals(curPath, {
        title: page > 1 ? `Світлини Дмитрушок — сторінка ${page} — ${site.siteName}` : `Світлини Дмитрушок — ${site.siteName}`,
        description: `Архів світлин села Дмитрушки: ${galleryTotal} фотографій з історії школи, храму, вулиць, культури та людей.`,
        canonical: abs(curPath),
        image: slice[0] ? abs(slice[0].file) : abs('/img/og-default.jpg'),
        prev: prevPath ? abs(prevPath) : null,
        next: nextPath ? abs(nextPath) : null
      }, [
        {
          '@type': 'ImageGallery',
          name: 'Світлини Дмитрушок',
          url: abs(curPath),
          description: `Архів світлин села Дмитрушки — ${galleryTotal} фотографій.`,
          numberOfItems: galleryTotal,
          inLanguage: 'uk-UA',
          isPartOf: { '@id': `${siteUrl}/#website` }
        },
        breadcrumbSchema([{ name: 'Головна', path: '/' }, { name: 'Світлини', path: '/svitlyny/' }])
      ]),
      pageTitle: page > 1 ? `Світлини — сторінка ${page}` : 'Світлини',
      images: slice,
      total: galleryTotal,
      page,
      pages: galleryPages,
      perPage,
      categories,
      bodyClass: 'page-gallery'
    }));
  }

  // 6. Відео (/videos/)
  const videoSchemas = allVideos.map((v) => ({
    '@type': 'VideoObject',
    name: v.post_title,
    description: v.post_excerpt || `Відео до публікації «${v.post_title}»`,
    thumbnailUrl: v.poster ? [abs(v.poster)] : [abs('/img/og-default.jpg')],
    uploadDate: v.post_date,
    ...(v.duration_ms ? { duration: h.formatDurationIso(v.duration_ms) } : {}),
    contentUrl: abs(v.file),
    inLanguage: 'uk-UA',
    isPartOf: { '@id': `${abs(`/istoria/${v.post_slug}/`)}#article` }
  }));
  videoSchemas.push(breadcrumbSchema([{ name: 'Головна', path: '/' }, { name: 'Відео', path: '/videos/' }]));

  writeOut('videos/index.html', renderTemplate('videos', {
    ...baseLocals('/videos/', {
      title: `Відео — ${site.siteName}`,
      description: 'Відеоматеріали архіву історії села Дмитрушки: дослідження учнів ліцею, свята та події села.',
      canonical: abs('/videos/')
    }, videoSchemas),
    pageTitle: 'Відео',
    videos: allVideos,
    bodyClass: 'page-videos'
  }));

  // 7. Про село (/pro-selo/)
  writeOut('pro-selo/index.html', renderTemplate('about', {
    ...baseLocals('/pro-selo/', {
      title: `Про село Дмитрушки та архів — ${site.siteName}`,
      description: 'Дмитрушки на Уманщині: історія села, храму, школи та людей. Сайт-архів «Історичні легенди Дмитрушок».',
      canonical: abs('/pro-selo/'),
      image: aboutHero ? coverAbsUrl(aboutHero) : abs('/img/og-default.jpg')
    }, [
      {
        '@type': 'AboutPage',
        name: 'Про село Дмитрушки та архів',
        url: abs('/pro-selo/'),
        inLanguage: 'uk-UA',
        isPartOf: { '@id': `${siteUrl}/#website` },
        about: {
          '@type': 'Place',
          name: 'Дмитрушки',
          address: {
            '@type': 'PostalAddress',
            addressLocality: 'Дмитрушки',
            addressRegion: 'Черкаська область',
            addressCountry: 'UA'
          }
        }
      },
      orgSchema(),
      breadcrumbSchema([{ name: 'Головна', path: '/' }, { name: 'Про село та архів', path: '/pro-selo/' }])
    ]),
    pageTitle: 'Про село та архів',
    stats,
    categories,
    hero: aboutHero,
    bodyClass: 'page-about'
  }));

  // 7б. Поділитися історією (/podilytysya/)
  writeOut('podilytysya/index.html', renderTemplate('share', {
    ...baseLocals('/podilytysya/', {
      title: `Поділитися історією та фото — ${site.siteName}`,
      description: 'Надішліть свої спогади та старі світлини села Дмитрушки до народного архіву «Історичні легенди Дмитрушок» — без реєстрації.',
      canonical: abs('/podilytysya/')
    }, [
      {
        '@type': 'WebPage',
        name: 'Поділитися історією та світлинами',
        url: abs('/podilytysya/'),
        inLanguage: 'uk-UA',
        isPartOf: { '@id': `${siteUrl}/#website` }
      },
      breadcrumbSchema([{ name: 'Головна', path: '/' }, { name: 'Поділитися історією', path: '/podilytysya/' }])
    ]),
    pageTitle: 'Поділитися історією',
    categories,
    bodyClass: 'page-share'
  }));

  // 8. Пошук (/poshuk/) + search-index.json
  writeOut('poshuk/index.html', renderTemplate('search', {
    ...baseLocals('/poshuk/', {
      title: `Пошук — ${site.siteName}`,
      description: `Пошук по архіву «${site.siteName}».`,
      canonical: abs('/poshuk/'),
      noindex: true
    }, [breadcrumbSchema([{ name: 'Головна', path: '/' }, { name: 'Пошук', path: '/poshuk/' }])]),
    pageTitle: 'Пошук',
    q: '',
    results: [],
    bodyClass: 'page-search'
  }));

  const searchIndex = publishedPosts.map((p) => ({
    id: p.id,
    slug: p.slug,
    url: u(`/istoria/${p.slug}/`),
    title: p.title,
    excerpt: p.excerpt,
    text: h.stripHtml(p.content_html),
    captions: (p.media || []).map((m) => [m.caption, m.alt].filter(Boolean).join(' ')).filter(Boolean).join(' · '),
    category_name: p.category_name,
    category_slug: p.category_slug,
    author_name: p.author_name || '',
    shared_author: p.shared_author || '',
    published_at: p.published_at,
    date_label: h.formatDate(p.published_at),
    reading_minutes: p.reading_minutes,
    photo_count: p.photo_count,
    video_count: p.video_count,
    cover: p.cover ? u(p.cover) : (p.video_poster ? u(p.video_poster) : '')
  }));
  writeOut('search-index.json', JSON.stringify(searchIndex));

  // 9. Сторінка 404
  writeOut('404.html', renderTemplate('404', {
    ...baseLocals('/404.html', {
      title: `Сторінку не знайдено — ${site.siteName}`,
      description: 'Такої сторінки немає в архіві. Перейдіть на головну або скористайтеся пошуком.',
      canonical: '',
      noindex: true
    }, []),
    pageTitle: 'Сторінку не знайдено',
    bodyClass: 'page-error'
  }));

  // 10. Адмінпанель через GitHub (/admin/index.html)
  if (fs.existsSync(path.join(VIEWS_DIR, 'admin-gh.ejs'))) {
    writeOut('admin/index.html', renderTemplate('admin-gh', {
      site,
      u,
      abs,
      asset,
      basePath,
      year,
      adminConfig: {
        owner: githubOwner,
        repo: githubRepo,
        branch: githubBranch,
        basePath,
        siteUrl,
        visitorCounterNamespace: site.visitorCounterNamespace,
        dataPath: 'content/data.json',
        mediaDir: 'public/uploads/media'
      }
    }));
  }

  // 11. sitemap.xml
  const latestDate = publishedPosts[0] ? (publishedPosts[0].updated_at || publishedPosts[0].published_at) : new Date().toISOString();
  const smUrls = [];
  const addUrl = (loc, lastmod, changefreq, priority, extra = '') => {
    smUrls.push(`  <url>\n    <loc>${h.escapeXml(loc)}</loc>\n    <lastmod>${h.escapeXml(lastmod)}</lastmod>\n    <changefreq>${changefreq}</changefreq>\n    <priority>${priority}</priority>${extra ? '\n' + extra : ''}\n  </url>`);
  };
  addUrl(abs('/'), latestDate, 'daily', '1.0');
  addUrl(abs('/istories/'), latestDate, 'weekly', '0.9');
  addUrl(abs('/svitlyny/'), latestDate, 'weekly', '0.8');
  for (let p = 2; p <= galleryPages; p++) addUrl(abs(`/svitlyny/page/${p}/`), latestDate, 'monthly', '0.5');
  addUrl(abs('/videos/'), latestDate, 'monthly', '0.6');
  addUrl(abs('/pro-selo/'), latestDate, 'monthly', '0.6');
  addUrl(abs('/podilytysya/'), latestDate, 'monthly', '0.7');
  for (const c of categories) {
    const catPosts = publishedPosts.filter((p) => p.category_slug === c.slug);
    const last = catPosts[0] ? (catPosts[0].updated_at || catPosts[0].published_at) : latestDate;
    addUrl(abs(`/tema/${c.slug}/`), last, 'weekly', '0.7');
  }
  for (const p of publishedPosts) {
    const loc = abs(`/istoria/${p.slug}/`);
    const extra = p.photos.map((img) => [
      '    <image:image>',
      `      <image:loc>${h.escapeXml(abs(img.file))}</image:loc>`,
      img.alt ? `      <image:title>${h.escapeXml(img.alt)}</image:title>` : '',
      `      <image:caption>${h.escapeXml(img.caption || p.title)}</image:caption>`,
      '    </image:image>'
    ].filter(Boolean).join('\n')).join('\n');
    addUrl(loc, p.updated_at || p.published_at, 'monthly', '0.8', extra);
  }
  writeOut('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${smUrls.join('\n')}\n</urlset>\n`);

  // 12. robots.txt
  const robotsLines = [
    'User-agent: *',
    'Allow: /',
    `Disallow: ${u('/admin/')}`,
    `Disallow: ${u('/poshuk/')}`,
    '',
    `Sitemap: ${abs('/sitemap.xml')}`,
    ''
  ];
  writeOut('robots.txt', robotsLines.join('\n'));

  // 13. rss.xml
  const rssItems = publishedPosts.slice(0, 30).map((p) => {
    const link = abs(`/istoria/${p.slug}/`);
    return [
      '    <item>',
      `      <title>${h.escapeXml(p.title)}</title>`,
      `      <link>${h.escapeXml(link)}</link>`,
      `      <guid isPermaLink="true">${h.escapeXml(link)}</guid>`,
      `      <pubDate>${new Date(p.published_at).toUTCString()}</pubDate>`,
      `      <description>${h.escapeXml(p.excerpt || '')}</description>`,
      p.category_name ? `      <category>${h.escapeXml(p.category_name)}</category>` : '',
      '    </item>'
    ].filter(Boolean).join('\n');
  }).join('\n');
  writeOut('rss.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">\n  <channel>\n    <title>${h.escapeXml(site.siteName)}</title>\n    <link>${h.escapeXml(abs('/'))}</link>\n    <atom:link href="${h.escapeXml(abs('/rss.xml'))}" rel="self" type="application/rss+xml" />\n    <description>${h.escapeXml(site.siteDescription)}</description>\n    <language>uk-UA</language>\n    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>\n${rssItems}\n  </channel>\n</rss>\n`);

  // 14. manifest.webmanifest
  writeOut('manifest.webmanifest', JSON.stringify({
    name: site.siteName,
    short_name: 'Легенди Дмитрушок',
    description: site.siteTagline,
    start_url: u('/'),
    display: 'standalone',
    background_color: '#f7f2e7',
    theme_color: '#1b4637',
    lang: 'uk',
    icons: [
      { src: u('/img/logo-mark.png'), sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: u('/img/logo.png'), sizes: '512x512', type: 'image/png', purpose: 'any' }
    ]
  }, null, 2));

  // 15. .nojekyll + опціональний CNAME
  writeOut('.nojekyll', '');
  const cnameSrc = path.join(ROOT, 'CNAME');
  if (fs.existsSync(cnameSrc)) {
    fs.copyFileSync(cnameSrc, path.join(DIST_DIR, 'CNAME'));
  }

  console.log(`Збірку завершено → dist/ (${publishedPosts.length} публікацій, ${allPhotos.length} світлин, ${allVideos.length} відео, ${galleryPages} стор. галереї)`);
  console.log(`  SITE_URL : ${siteUrl}`);
  console.log(`  BASE_PATH: ${basePath || '/'}`);
}

if (require.main === module) {
  build();
}

module.exports = { build };

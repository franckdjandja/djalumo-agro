// Builds the website from site/src.
//   node site/build.mjs --target=production   -> public/ (clean URLs, hashed assets, /api forms, sitemap)
//   node site/build.mjs --target=artifact     -> dist-artifact/index.html (single file preview, host storage)
//   node site/build.mjs --target=android      -> android-www/ (offline bundle of the Android application)
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const root = path.dirname(new URL(import.meta.url).pathname);
const repo = path.resolve(root, '..');
const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const target = ['artifact', 'android'].includes(args.target) ? args.target : 'production';
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

// The public address of the site. SITE_URL overrides it, for instance on a test deployment.
const SITE_URL = (process.env.SITE_URL || 'https://agro.djalumo.com').replace(/\/$/, '');
// The application sends its forms to the public site: APP_SITE_URL, or the current Vercel address by default.
const APP_SITE_URL = (process.env.APP_SITE_URL || 'https://agro.djalumo.com').replace(/\/$/, '');
const pkg = JSON.parse(fs.readFileSync(path.join(repo, 'package.json'), 'utf8'));
const config = {
  siteUrl: target === 'android' ? APP_SITE_URL : SITE_URL,
  appVersion: target === 'android' ? (process.env.APP_VERSION || pkg.version) : undefined,
  turnstileSiteKey: process.env.TURNSTILE_SITE_KEY || '',
  reports: process.env.REPORTS_ENABLED === 'true',
  // Vercel Web Analytics by default (no cookie); ANALYTICS_PROVIDER=none turns measurement off.
  analytics: (process.env.ANALYTICS_PROVIDER || 'vercel') === 'none' ? null : { provider: process.env.ANALYTICS_PROVIDER || 'vercel', id: process.env.ANALYTICS_ID || 'auto' }
};

const i18nSrc = read('src/i18n.js') + '\n' + read('src/i18n-v3.js') + '\n' + read('src/i18n-v4.js') + '\n' + read('src/i18n-v5.js') + '\n' + read('src/i18n-v6.js') + '\n' + read('src/i18n-v7.js') + '\n' + read('src/i18n-seo.js') + '\n' + read('src/i18n-guides.js') + '\n' + read('src/i18n-v8.js') + '\n' + read('src/i18n-v9.js') + '\n' + read('src/i18n-v10.js');
const I18N = vm.runInNewContext(i18nSrc + ';I18N');
const geo = JSON.parse(read('geo.json'));
const geoWorld = JSON.parse(read('geo-world.json'));
const photos = JSON.parse(read('data/photos.json'));
// Season Plan knowledge base (data with source ids); the engine follows in its own scope.
const kb = JSON.parse(read('data/kb.json'));
/*
 * The two maps and the knowledge base weigh 615 KB. On the public website they are separate files, fetched only by
 * the pages that draw them (PAGE_NEEDS); the application and the artifact keep everything inline to work offline.
 */
const split = target === 'production';
const DATA = { geo: JSON.stringify(geo), geow: JSON.stringify(geoWorld), kb: JSON.stringify(kb, (k, v) => (k === 'basis' ? undefined : v)) };
const dataFile = Object.fromEntries(Object.entries(DATA).map(([k, v]) => [k, `${k}.${crypto.createHash('sha256').update(v).digest('hex').slice(0, 10)}.json`]));
const PAGE_NEEDS = { home: ['kb'], planner: ['kb'], crops: ['kb'], data: ['geo'], about: ['geow'] };
const needsOf = (k) => PAGE_NEEDS[k] || (k.startsWith('crops/') ? ['kb'] : []);
const dataSrc = (split ? 'let GEO = null, GEOW = null, KB = null;' : `let GEO = ${DATA.geo}, GEOW = ${DATA.geow}, KB = ${DATA.kb};`) + `
const PAGE_NEEDS = ${JSON.stringify(PAGE_NEEDS)};
const DJ_DATA_URL = ${split ? JSON.stringify(Object.fromEntries(Object.entries(dataFile).map(([k, f]) => [k, '/assets/' + f]))) : 'null'};
const needsOf = (k) => PAGE_NEEDS[k] || (k.indexOf('crops/') === 0 ? ['kb'] : []);
const dataReady = (k) => (k === 'geo' ? GEO : k === 'geow' ? GEOW : KB) !== null;
const dataSet = (k, d) => { if (k === 'geo') GEO = d; else if (k === 'geow') GEOW = d; else KB = d; };
const dataLoading = {};
/* Resolves once every data set in keys is in memory: given by the build (window.__DJ_DATA), or fetched once. */
function needData(keys) {
  const pre = window.__DJ_DATA || {};
  return Promise.all(keys.map((k) => {
    if (dataReady(k)) return true;
    if (pre[k]) { dataSet(k, pre[k]); return true; }
    if (!DJ_DATA_URL) return true;
    return dataLoading[k] || (dataLoading[k] = fetch(DJ_DATA_URL[k]).then((r) => { if (!r.ok) throw new Error('data ' + k); return r.json(); })
      .then((d) => { dataSet(k, d); return true; }).catch((e) => { delete dataLoading[k]; throw e; }));
  }));
}`;
const parts = ['"use strict";', `const AF_TARGET = ${JSON.stringify(target)};`, target !== 'artifact' ? `window.AF_CONFIG = ${JSON.stringify(config)};` : '', i18nSrc, dataSrc, `const PHOTOS = ${JSON.stringify(photos)};`, read('src/core.js')];
if (target === 'production') parts.push(read('src/analytics.js'));
parts.push(`const AFEngine = (function () { const module = undefined;\n${read('src/engine.cjs')}\nreturn AFEngine; })();`);
const GUIDES = guideData();
const guideSeo = { en: {}, fr: {} };
for (const lang of ['en', 'fr']) {
  const G = I18N[lang].guides, S = G.seo;
  guideSeo[lang].crops = S.hub;
  for (const [id, g] of Object.entries(GUIDES)) {
    const c = G.crops[id], amt = S.million(new Intl.NumberFormat(lang === 'fr' ? 'fr-FR' : 'en-US', { maximumFractionDigits: 1 }).format(Math.round(g.cost / 1e5) / 10));
    const ys = g.yields.flatMap((y) => [y.poor, y.good]), nf1 = (v) => new Intl.NumberFormat(lang === 'fr' ? 'fr-FR' : 'en-US', { maximumFractionDigits: 1 }).format(v);
    guideSeo[lang]['crops/' + id] = [lang === 'fr' ? S.title(null, c) : S.title(kb.crops[id].name.en), g.season ? S.season(lang === 'fr' ? c.de : c.lower, amt, nf1(Math.min(...ys)), nf1(Math.max(...ys))) : S.long(lang === 'fr' ? c.de : c.lower, amt)];
  }
  Object.assign(I18N[lang].seo, guideSeo[lang]);
}
parts.push(`const GUIDES = ${JSON.stringify(GUIDES)};`, `Object.assign(I18N.en.seo, ${JSON.stringify(guideSeo.en)}); Object.assign(I18N.fr.seo, ${JSON.stringify(guideSeo.fr)});`);
// Insights: each publication of the LinkedIn page, kept on the site as a dated article (site/data/insights.txt).
// Topics (site/data/topics.json) are a closed list: the same words tag the articles here and the posts on LinkedIn.
const TOPICS = JSON.parse(read('data/topics.json'));
const INSIGHTS = insightData();
// A topic gets its own page once two published articles carry it, so that no page lists a single article.
const TOPIC_PAGES = Object.keys(TOPICS).filter((t) => INSIGHTS.filter((a) => a.topics.includes(t)).length >= 2);
const topicOf = (k) => (k.startsWith('topics/') ? k.slice(7) : null);
// Search results show about 60 characters of a title and 160 of a description: the brand is added only when the title
// leaves room for it, and a long summary is cut at a word with an ellipsis (the article itself keeps the full text).
const SEO_FN = `const seoTitle = (t) => ((t + ' · Djalumo Agro').length <= 62 ? t + ' · Djalumo Agro' : t);
const seoDesc = (s) => { if (s.length <= 160) return s; const c = s.slice(0, 157); return c.slice(0, c.lastIndexOf(' ')).replace(/[\\s,;:.]+$/, '') + '…'; };`;
const { seoTitle, seoDesc } = new Function(SEO_FN + ' return { seoTitle, seoDesc };')();
for (const lang of ['en', 'fr']) for (const a of INSIGHTS) I18N[lang].seo['insights/' + a.slug] = [seoTitle(a.title[lang]), seoDesc(a.summary[lang])];
for (const lang of ['en', 'fr']) for (const t of TOPIC_PAGES) I18N[lang].seo['topics/' + t] = [seoTitle(TOPICS[t].title[lang]), TOPICS[t].desc[lang]];
const topicSeo = (lang) => Object.fromEntries(TOPIC_PAGES.map((t) => ['topics/' + t, I18N[lang].seo['topics/' + t]]));
parts.push(`const INSIGHTS = ${JSON.stringify(INSIGHTS)};`, `const TOPICS = ${JSON.stringify(Object.fromEntries(Object.entries(TOPICS).map(([k, v]) => [k, { en: v.en, fr: v.fr, desc: v.desc }])))};`,
  `const TOPIC_PAGES = ${JSON.stringify(TOPIC_PAGES)};`, `Object.assign(I18N.en.seo, ${JSON.stringify(topicSeo('en'))}); Object.assign(I18N.fr.seo, ${JSON.stringify(topicSeo('fr'))});`, SEO_FN, `for (const a of INSIGHTS) { I18N.en.seo['insights/' + a.slug] = [seoTitle(a.title.en), seoDesc(a.summary.en)]; I18N.fr.seo['insights/' + a.slug] = [seoTitle(a.title.fr), seoDesc(a.summary.fr)]; }`);
parts.push(read('src/viz.js'), read('src/planner.js'), read('src/report.js'), read('src/world.js'), read('src/field.js'), read('src/guides.js'), read('src/insights.js'), read('src/pages.js'));
if (target === 'android') parts.push(read('src/app.js'));
// Minified with esbuild: identifiers shortened, comments and spaces removed; the text of the page stays in UTF-8.
const esbuild = createRequire(import.meta.url)('esbuild');
// Only the public website is minified; the application and the artifact read their bundle from local files.
const minify = target === 'production';
// Manrope, the brand typeface of the visuals, sets the website's titles: two weights, Latin subset, 12 KB each.
const fontCss = target === 'production' ? ['600', '700'].map((w) => `@font-face{font-family:"Manrope";src:url("/fonts/manrope-${w}.woff2") format("woff2");font-weight:${w === '700' ? '700 800' : w};font-style:normal;font-display:swap}`).join('\n') + '\n' : '';
const jsSrc = '(function(){\n' + parts.join('\n') + '\n})();', cssSrc = fontCss + read('src/styles.css') + (target === 'android' ? '\n' + read('src/app.css') : '');
const js = minify ? esbuild.transformSync(jsSrc, { minify: true, target: 'es2020', legalComments: 'none', charset: 'utf8' }).code : jsSrc;
const css = minify ? esbuild.transformSync(cssSrc, { loader: 'css', minify: true, legalComments: 'none', charset: 'utf8' }).code : cssSrc;
const template = read('template.html');

const ROUTES = ['home', 'planner', 'field', 'platform', 'intelligence', 'solutions', 'data', 'impact', 'about', 'founder', 'contact', 'demo', 'offers', 'newsletter', 'privacy', 'terms', 'crops', ...Object.keys(kb.crops).map((id) => 'crops/' + id), 'insights', ...INSIGHTS.map((a) => 'insights/' + a.slug), ...TOPIC_PAGES.map((t) => 'topics/' + t)];
const insightOf = (k) => (k.startsWith('insights/') ? INSIGHTS.find((a) => 'insights/' + a.slug === k) : null);
const EN = I18N.en;
const titleOf = (k, lang = 'en') => I18N[lang].seo[k][0];
const descOf = (k, lang = 'en') => I18N[lang].seo[k][1];
const attr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
/** Public address of a page: /about in English, /fr/about in French. */
const pathOf = (k, lang = 'en') => (lang === 'fr' ? (k === 'home' ? '/fr' : '/fr/' + k) : (k === 'home' ? '/' : '/' + k));
const urlOf = (k, lang = 'en') => SITE_URL + pathOf(k, lang);

/** What search engines learn about Djalumo Agro: the organization, its founder, the site and the page itself. */
function structuredData(k, lang) {
  const org = SITE_URL + '/#organization', site = SITE_URL + '/#website', founder = SITE_URL + '/founder#person';
  const graph = [
    { '@type': 'Organization', '@id': org, name: 'Djalumo Agro', alternateName: 'Djalumo', url: SITE_URL + '/',
      logo: { '@type': 'ImageObject', url: SITE_URL + '/icon-512.png', width: 512, height: 512 },
      image: SITE_URL + '/img/djalumo-agro-preview.png', description: I18N.en.seo.home[1], email: 'franck.djandja@djalumo.com',
      founder: { '@id': founder }, areaServed: 'Africa', knowsLanguage: ['en', 'fr'],
      // The same two places as the LinkedIn page: the farm first, then the office for investors.
      location: [
        { '@type': 'Place', name: 'Field operations and pilot farm', address: { '@type': 'PostalAddress', addressLocality: 'Foumbot', addressRegion: 'West Region', addressCountry: 'CM' } },
        { '@type': 'Place', name: 'Investor relations, East Africa', address: { '@type': 'PostalAddress', addressLocality: 'Kigali', addressRegion: 'Kigali City', addressCountry: 'RW' } }],
      knowsAbout: ['agricultural decision intelligence', 'farm budgeting', 'crop planning', 'agricultural data analysis'],
      sameAs: ['https://www.linkedin.com/company/djalumo-agro/', 'https://github.com/franckdjandja/djalumo-agro'] },
    { '@type': 'Person', '@id': founder, name: 'Franck Junior Djandja Tomwa', alternateName: ['Franck Djandja', 'Franck Djandja Tomwa'],
      url: SITE_URL + '/founder', image: SITE_URL + '/img/founder-tomato.webp', description: I18N.en.seo.founder[1],
      jobTitle: ['Founder of Djalumo Agro', 'Telecommunications Engineer', 'Data Analyst'], worksFor: { '@id': org },
      alumniOf: { '@type': 'CollegeOrUniversity', name: 'SUP’PTIC', address: { '@type': 'PostalAddress', addressLocality: 'Yaoundé', addressCountry: 'CM' } },
      knowsAbout: ['agriculture in Africa', 'farm budgeting', 'data analysis', 'telecommunications'], knowsLanguage: ['en', 'fr'],
      sameAs: ['https://www.linkedin.com/in/franck-junior-djandja-tomwa-87761522b', 'https://github.com/franckdjandja'] },
    { '@type': 'WebSite', '@id': site, url: SITE_URL + '/', name: 'Djalumo Agro', alternateName: 'Djalumo', inLanguage: ['en', 'fr'], publisher: { '@id': org } },
    { '@type': k === 'about' ? 'AboutPage' : k === 'contact' ? 'ContactPage' : k === 'founder' ? 'ProfilePage' : 'WebPage', '@id': urlOf(k, lang) + '#webpage', url: urlOf(k, lang),
      name: titleOf(k, lang), description: descOf(k, lang), inLanguage: lang, isPartOf: { '@id': site }, about: { '@id': org } }
  ];
  // The founder's page is a profile page about him, which search engines can show for his name.
  if (k === 'founder') { graph[3].mainEntity = { '@id': founder }; graph[3].about = { '@id': founder }; }
  // The insights hub lists articles; each article is a dated piece by the founder, published by Djalumo Agro.
  if (k === 'insights') graph[3]['@type'] = 'CollectionPage';
  // A topic page collects the articles on one subject, under the insights hub.
  const top = topicOf(k);
  if (top) {
    const list = INSIGHTS.filter((a) => a.topics.includes(top));
    Object.assign(graph[3], { '@type': 'CollectionPage', about: { '@type': 'Thing', name: TOPICS[top][lang] }, breadcrumb: { '@id': urlOf(k, lang) + '#breadcrumb' },
      mainEntity: { '@type': 'ItemList', numberOfItems: list.length, itemListElement: list.map((a, i) => ({ '@type': 'ListItem', position: i + 1, url: urlOf('insights/' + a.slug, lang), name: a.title[lang] })) } });
    graph.push({ '@type': 'BreadcrumbList', '@id': urlOf(k, lang) + '#breadcrumb', itemListElement: [
      { '@type': 'ListItem', position: 1, name: I18N[lang].insights.crumb, item: urlOf('insights', lang) },
      { '@type': 'ListItem', position: 2, name: TOPICS[top][lang], item: urlOf(k, lang) }] });
  }
  const art = insightOf(k);
  if (art) {
    graph[3].breadcrumb = { '@id': urlOf(k, lang) + '#breadcrumb' };
    graph[3].primaryImageOfPage = SITE_URL + '/img/insights/' + art.slug + '-share.jpg';
    graph.push({ '@type': 'Article', '@id': urlOf(k, lang) + '#article', headline: art.title[lang], description: art.summary[lang], inLanguage: lang,
      datePublished: art.date, dateModified: art.date, image: [SITE_URL + '/img/insights/' + art.slug + '-share.jpg', SITE_URL + '/img/insights/' + art.slug + '.webp'],
      articleSection: art.rubric[lang], keywords: art.topics.map((t) => TOPICS[t][lang]).join(', '), about: art.topics.map((t) => ({ '@type': 'Thing', name: TOPICS[t][lang] })),
      // The sources listed under the article, as the works it cites.
      citation: art.sources.filter((s) => s.url).map((s) => ({ '@type': 'CreativeWork', name: s.label[lang], url: s.url })), author: { '@type': 'Person', '@id': founder, name: 'Franck Junior Djandja Tomwa', url: SITE_URL + '/founder' }, publisher: { '@id': org }, mainEntityOfPage: { '@id': urlOf(k, lang) + '#webpage' }, isPartOf: { '@id': site } });
    graph.push({ '@type': 'BreadcrumbList', '@id': urlOf(k, lang) + '#breadcrumb', itemListElement: [
      { '@type': 'ListItem', position: 1, name: I18N[lang].insights.crumb, item: urlOf('insights', lang) },
      { '@type': 'ListItem', position: 2, name: art.title[lang], item: urlOf(k, lang) }] });
  }
  // A crop guide sits under the guides hub: the trail lets search results show where the page belongs.
  if (k.startsWith('crops/')) {
    const G = I18N[lang].guides;
    graph[3].breadcrumb = { '@id': urlOf(k, lang) + '#breadcrumb' };
    graph.push({ '@type': 'BreadcrumbList', '@id': urlOf(k, lang) + '#breadcrumb', itemListElement: [
      { '@type': 'ListItem', position: 1, name: G.crumb, item: urlOf('crops', lang) },
      { '@type': 'ListItem', position: 2, name: kb.crops[k.slice(6)].name[lang], item: urlOf(k, lang) }] });
  }
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
}

// Search Console and Bing Webmaster Tools ownership tags, read from the environment and placed on the home page only.
const VERIFY = (k) => k !== 'home' ? [] : [['google-site-verification', process.env.GOOGLE_SITE_VERIFICATION], ['msvalidate.01', process.env.BING_SITE_VERIFICATION]]
  .filter(([, v]) => v && /^[\w-]{6,100}$/.test(v)).map(([n, v]) => `<meta name="${n}" content="${v}">`);

function page(k, assets, lang = 'en', body) {
  let html = template;
  if (target === 'production') {
    const alt = [['en', 'en'], ['fr', 'fr'], ['x-default', 'en']].map(([h, l]) => `<link rel="alternate" hreflang="${h}" href="${urlOf(k, l)}">`);
    const art = insightOf(k), share = art ? `${SITE_URL}/img/insights/${art.slug}-share.jpg` : `${SITE_URL}/img/djalumo-agro-preview.png`;
    const head = [`<link rel="canonical" href="${urlOf(k, lang)}">`, ...alt, `<meta property="og:url" content="${urlOf(k, lang)}">`,
      '<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1">', ...VERIFY(k),
      `<link rel="alternate" type="application/rss+xml" title="${attr(I18N[lang].insights.feedTitle)}" href="${SITE_URL}${lang === 'fr' ? '/fr' : ''}/feed.xml">`,
      `<meta property="og:image" content="${share}">`, `<meta property="og:image:type" content="image/${art ? 'jpeg' : 'png'}">`, '<meta property="og:image:width" content="1200">', '<meta property="og:image:height" content="627">',
      `<meta property="og:image:alt" content="${attr(art ? art.title[lang] : lang === 'fr' ? 'Djalumo Agro, intelligence agricole pour l’Afrique' : 'Djalumo Agro, agricultural decision intelligence for Africa')}">`, `<meta name="twitter:image" content="${share}">`, ...(art ? [`<meta property="article:published_time" content="${art.date}">`, `<meta property="article:modified_time" content="${art.date}">`, `<meta property="article:author" content="${SITE_URL}/founder">`,
        `<meta property="article:section" content="${attr(art.rubric[lang])}">`, ...art.topics.map((t) => `<meta property="article:tag" content="${attr(TOPICS[t][lang])}">`)] : []),
      '<link rel="icon" href="/favicon.ico" sizes="48x48">', '<link rel="icon" href="/favicon.svg" type="image/svg+xml">', '<link rel="apple-touch-icon" href="/apple-touch-icon.png">', '<link rel="manifest" href="/manifest.webmanifest">',
      '<link rel="preload" href="/fonts/manrope-700.woff2" as="font" type="font/woff2" crossorigin="anonymous">',
      `<link rel="stylesheet" href="/assets/${assets.css}">`, `<script defer src="/assets/${assets.js}"></script>`,
      // The data a page draws is fetched alongside its script, not after it.
      ...needsOf(k).map((d) => `<link rel="preload" href="/assets/${dataFile[d]}" as="fetch" type="application/json" crossorigin="anonymous">`)].join('\n');
    html = html.replace('<html lang="en">', `<html lang="${lang}">`)
      .replace(/<title>[^<]*<\/title>/, `<title>${attr(titleOf(k, lang))}</title>`)
      .replace(/(<meta name="description" content=")[^"]*(">)/, `$1${attr(descOf(k, lang))}$2`)
      .replace(/(<meta property="og:title" content=")[^"]*(">)/, `$1${attr(titleOf(k, lang))}$2`)
      .replace(/(<meta property="og:description" content=")[^"]*(">)/, `$1${attr(descOf(k, lang))}$2`)
      .replace(/(<meta name="twitter:title" content=")[^"]*(">)/, `$1${attr(titleOf(k, lang))}$2`)
      .replace(/(<meta name="twitter:description" content=")[^"]*(">)/, `$1${attr(descOf(k, lang))}$2`)
      .replace('<meta property="og:type" content="website">', () => `<meta property="og:type" content="${art ? 'article' : 'website'}">`)
      .replace(/(<meta property="og:locale" content=")[^"]*(">)/, `$1${lang === 'fr' ? 'fr_FR' : 'en_US'}$2`)
      .replace(/(<meta property="og:locale:alternate" content=")[^"]*(">)/, `$1${lang === 'fr' ? 'en_US' : 'fr_FR'}$2`)
      .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, () => `<script type="application/ld+json">${structuredData(k, lang)}</script>`)
      // Icon files served from the site root replace the inline icon (browser tab, bookmarks, iPhone home screen).
      .replace(/<link rel="icon" type="image\/svg\+xml" href="data:[^"]*">\n/, '')
      .replace('<style>\n/*CSS*/\n</style>', () => head).replace('<script>\n/*JS*/\n</script>', '');
    // The text of the page is written into the HTML, so search engines and link previews read it without running the script.
    if (body) html = html.replace('<div id="chrome-top"></div>', () => `<div id="chrome-top">${body.top}</div>`)
      .replace(/<main id="main" tabindex="-1">[\s\S]*?<\/main>/, () => `<main id="main" tabindex="-1">${body.main}</main>`)
      .replace('<div id="chrome-bottom"></div>', () => `<div id="chrome-bottom">${body.bottom}</div>`);
  } else {
    html = html.replace(/<title>[^<]*<\/title>/, '<title>Djalumo Agro</title>')
      .replace(/(<meta name="description" content=")[^"]*(">)/, `$1${attr(descOf(k))}$2`)
      .replace('/*CSS*/', () => css).replace('/*JS*/', () => js);
  }
  return html;
}

/** Renders a page with the site's own script in a simulated browser and returns the header, page and footer HTML. */
const PRE_DATA = { geo, geow: geoWorld, kb: JSON.parse(DATA.kb) };
async function prerender(html, url) {
  const { JSDOM, VirtualConsole } = await import('jsdom');
  const dom = new JSDOM(html, { url, runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: new VirtualConsole() });
  const w = dom.window;
  w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  w.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  w.scrollTo = () => {};
  w.fetch = () => Promise.reject(new Error('no network at build time'));
  w.HTMLCanvasElement.prototype.getContext = () => null;
  w.HTMLElement.prototype.focus = function () {};
  w.SVGElement.prototype.getBBox = () => ({ x: 0, y: 0, width: 0, height: 0 });
  w.SVGElement.prototype.getComputedTextLength = () => 0;
  w.SVGElement.prototype.getTotalLength = () => 0;
  w.SVGElement.prototype.getPointAtLength = () => ({ x: 0, y: 0 });
  w.SVGElement.prototype.getScreenCTM = () => null;
  w.__DJ_DATA = PRE_DATA;
  w.eval(js);
  await new Promise((r) => setTimeout(r, 30));
  // Large drawings such as the world map are left to the script: they add weight and no text.
  for (const svg of w.document.querySelectorAll('#main svg')) if (svg.outerHTML.length > 8000) svg.remove();
  const get = (id) => w.document.getElementById(id).innerHTML;
  const out = { top: get('chrome-top'), main: get('main'), bottom: get('chrome-bottom') };
  w.close();
  return out;
}

/**
 * Crop guides: the Season Planner run once per crop on a reference hectare in the Foumbot area, rented land,
 * hired labour, a motor pump for the vegetables and rain alone for the long crops, starting in the least risky
 * month. Long crops use their longest plan so that the break even price reflects full production.
 */
function guideData() {
  const E = createRequire(import.meta.url)('./src/engine.cjs');
  const day = 864e5, out = {};
  for (const [id, c] of Object.entries(kb.crops)) {
    const profile = c.profile || 'season', season = profile === 'season';
    const horizon = season ? null : (c.horizon_options || []).reduce((m, o) => Math.max(m, o.months), 0) || c.horizon_months;
    const base = { capital: 0, currency: 'XAF', mode: 'crop', area: 1, crop: id, water: season ? 'pump' : 'rainfed', start: '2027-01-01', land: 'rent', market: 'local',
      familyLabour: 0, ownTools: false, system: 'open', fieldWork: 'hand', structure: 'new', priceXafKg: null, product: null, horizon };
    const best = E.plan(kb, base).bestMonth;
    const r = E.plan(kb, { ...base, start: '2027-' + String(best + 1).padStart(2, '0') + '-01' });
    const start = new Date(r.calendar.start).getTime();
    const cats = {};
    r.budget.lines.forEach((l) => { const k = l.upfront ? 'equipment' : l.cat; cats[k] = (cats[k] || 0) + l.total; });
    const seen = new Set(), steps = [];
    for (const st of r.itinerary) {
      if (seen.has(st.id)) continue; seen.add(st.id);
      const from = Math.round((new Date(st.from).getTime() - start) / day), to = Math.round((new Date(st.to).getTime() - start) / day);
      if (!season && from > 400) continue;
      steps.push({ label: st.label, from, to });
    }
    const quoted = JSON.stringify([c.disease_note, c.harvest_detail || '', c.price]).match(/\b[A-Z]{1,2}\d+\b/g) || [];
    const src = new Set([].concat(c.src || [], c.price.src || [], c.harvest_src || [], ...r.itinerary.map((st) => st.src || []), quoted));
    const rows = (r.water.balance && r.water.balance.rows) || [];
    const y = c.yield_t_ha, product = c.products ? Object.values(c.products)[0] : null;
    // The same hectare when the farmer already owns part of what the reference case buys; labour stays hired.
    const costOf = (o) => { const v = E.plan(kb, { ...base, start: r.input.start, ...o }); return Math.round(season ? v.budget.total : v.requiredXaf); };
    const have = (season ? [['land', { land: 'own' }], ['irrigation', { water: 'existing' }], ['tools', { ownTools: true }], ['all', { land: 'own', water: 'existing', ownTools: true }]]
      : [['land', { land: 'own' }], ['tools', { ownTools: true }], ['allLong', { land: 'own', ownTools: true }]]).map(([k, o]) => [k, costOf(o)]);
    out[id] = {
      profile, season, group: season ? 'season' : profile === 'orchard' ? 'orchard' : 'long', bestMonth: best, horizon,
      cost: Math.round(season ? r.budget.total : r.requiredXaf), reserve: Math.round(r.budget.reserve || 0),
      cats: Object.entries(cats).filter(([, v]) => v >= 500).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, Math.round(v)]),
      yields: season ? (JSON.stringify(y.wet) === JSON.stringify(y.dry) ? [{ k: 'both', ...y.wet }] : [{ k: 'wet', ...y.wet }, { k: 'dry', ...y.dry }]) : [{ k: profile === 'orchard' ? 'mature' : 'cycle', ...y }],
      refYield: season ? r.scenarios.average.yieldTHa : null,
      be: Math.round(season ? r.breakEven.priceXafKg : (r.breakEven.pricePerUnit || r.breakEven.priceXafKg)),
      unit: product && product.unit_label ? product.unit_label : null,
      refPrice: c.price.reference_xaf_kg || null, price: c.price.reference_xaf_kg ? c.price.note : (c.price.observed || null),
      margin: r.priceSource === 'reference' ? { margin: Math.round(r.scenarios.average.margin), roi: r.scenarios.average.roi } : null,
      firstDays: season ? Math.round((new Date(r.calendar.firstHarvest).getTime() - start) / day) : null,
      firstMonths: season ? null : c.first_harvest_months || r.firstHarvestMonths,
      steps, harvestDetail: c.harvest_detail || null, disease: c.disease_note, heat: c.heat_c || null,
      water: { option: base.water, need: Math.round(rows.reduce((a, x) => a + x.etc, 0)), rain: Math.round(rows.reduce((a, x) => a + Math.min(x.peff, x.etc), 0)), m3: Math.round(r.water.grossM3 || 0) },
      sources: [...src].filter((k) => kb.sources[k]),
      have, covered: E.systemsFor(kb, id).length > 1
    };
  }
  return out;
}

/**
 * Insights, newest first, from site/data/insights.txt. Each article starts with
 * "@@ slug|date|rubric in English|rubric in French|visual|related page", then two "T:" lines (titles), two "S:" lines
 * (summaries), "EN:" and "FR:" followed by paragraphs separated by blank lines, and optional "SRC: English|French|address" lines.
 */
function insightData() {
  const text = read('data/insights.txt');
  const out = [];
  for (const block of text.split(/^@@ /m).slice(1)) {
    const lines = block.split('\n');
    const [slug, date, rubEn, rubFr, , related] = lines[0].split('|').map((x) => x.trim());
    const pick = (tag) => lines.filter((l) => l.startsWith(tag + ': ')).map((l) => l.slice(tag.length + 2).trim());
    const [tEn, tFr] = pick('T'), [sEn, sFr] = pick('S');
    const en = block.indexOf('\nEN:\n'), fr = block.indexOf('\nFR:\n'), src = block.search(/\nSRC: /);
    const paras = (from, to) => block.slice(from, to < 0 ? undefined : to).split(/\n\s*\n/).map((x) => x.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean);
    const topics = (pick('K')[0] || '').split(',').map((x) => x.trim()).filter(Boolean);
    for (const t of topics) if (!TOPICS[t]) throw new Error('insights.txt: unknown topic ' + t + ' in ' + slug + ' (add it to site/data/topics.json)');
    const sources = pick('SRC').map((l) => { const [e, f, u] = l.split('|').map((x) => x.trim()); return { label: { en: e, fr: f || e }, url: u || '' }; });
    if (!slug || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !tEn || !tFr || !sEn || !sFr || en < 0 || fr < 0) throw new Error('insights.txt: incomplete article ' + (slug || '?'));
    if (!fs.existsSync(path.join(root, 'img/insights', slug + '.webp'))) throw new Error('insights.txt: missing visual for ' + slug);
    // French typography: thousands and units stay on one line, and no line starts with a colon or a semicolon.
    const frt = (t) => t.replace(/(\d) (?=\d{3}\b)/g, '$1\u202f').replace(/(\d) (?=(FCFA|USD|%|°C|mm|ha|kg|t|m|millions?|milliards?)\b)/g, '$1\u00a0').replace(/ ([:;?!])/g, '\u00a0$1');
    out.push({ slug, date, rubric: { en: rubEn, fr: frt(rubFr) }, related: related || 'home', topics, title: { en: tEn, fr: frt(tFr) }, summary: { en: sEn, fr: frt(sFr) },
      body: { en: paras(en + 5, fr), fr: paras(fr + 5, src).map(frt) }, sources });
  }
  // An article goes online on its own date, Cameroon time: one prepared ahead stays out of the build until that day.
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Douala' }).format(new Date());
  return out.filter((a) => process.env.INSIGHTS_ALL === '1' || a.date <= today).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

function copyImages(dest) {
  fs.mkdirSync(dest, { recursive: true });
  // The demonstration videos stay on the website: the application bundle keeps only their posters. It also keeps the
  // small field photographs only; the full size ones open from the website when there is a connection (13 MB saved).
  const fullField = (f) => /[\\/]field[\\/][^\\/]+\.webp$/.test(f) && !/-s\.webp$/.test(f);
  fs.cpSync(path.join(root, 'img'), dest, { recursive: true, filter: (f) => target === 'production' || (!f.endsWith('.mp4') && !(target === 'android' && fullField(f))) });
}

if (target === 'android') {
  // One page, hash routing, everything inline: the planner, the map and the photos work without a connection.
  const out = path.join(repo, 'android-www');
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  const origin = new URL(APP_SITE_URL).origin;
  const csp = `default-src 'self'; font-src 'self'; script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: ${origin}; connect-src 'self' ${origin} https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; object-src 'none'; base-uri 'self'`;
  const html = page('home').replace('<meta charset="utf-8">', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${csp}">`)
    .replace('<meta name="color-scheme" content="light">', '<meta name="color-scheme" content="light">\n<meta name="format-detection" content="telephone=no">');
  fs.writeFileSync(path.join(out, 'index.html'), html);
  copyImages(path.join(out, 'img'));
  // Manrope, the brand typeface, travels with the application (licence OFL, see lib/report/fonts/OFL.txt).
  fs.mkdirSync(path.join(out, 'fonts'), { recursive: true });
  for (const w of ['Regular', 'Medium', 'SemiBold', 'Bold', 'ExtraBold']) fs.copyFileSync(path.join(repo, 'lib/report/fonts', `Manrope-${w}.ttf`), path.join(out, 'fonts', `Manrope-${w}.ttf`));
  console.log(`android build: ${(fs.statSync(path.join(out, 'index.html')).size / 1024).toFixed(0)} KB, forms sent to ${APP_SITE_URL}`);
} else if (target === 'artifact') {
  const out = path.join(repo, 'dist-artifact');
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'index.html'), page('home'));
  copyImages(path.join(out, 'img'));
  console.log(`artifact build: ${(fs.statSync(path.join(out, 'index.html')).size / 1024).toFixed(0)} KB`);
} else {
  const out = path.join(repo, 'public');
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(path.join(out, 'assets'), { recursive: true });
  const h = (s) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 10);
  const assets = { js: `app.${h(js)}.js`, css: `app.${h(css)}.css` };
  fs.writeFileSync(path.join(out, 'assets', assets.js), js);
  fs.writeFileSync(path.join(out, 'assets', assets.css), css);
  for (const [k, f] of Object.entries(dataFile)) fs.writeFileSync(path.join(out, 'assets', f), DATA[k]);
  // Every page exists in English at /page and in French at /fr/page, with its text already written in the HTML.
  fs.mkdirSync(path.join(out, 'fr'), { recursive: true });
  let prerendered = 0;
  for (const lang of ['en', 'fr']) {
    for (const k of ROUTES) {
      const shell = page(k, assets, lang);
      let body = null;
      try { body = await prerender(shell, urlOf(k, lang)); prerendered++; } catch (e) { console.warn(`prerender failed for ${lang} ${k}: ${e.message}`); }
      const file = lang === 'fr' ? path.join('fr', k === 'home' ? 'index.html' : `${k}.html`) : (k === 'home' ? 'index.html' : `${k}.html`);
      fs.mkdirSync(path.dirname(path.join(out, file)), { recursive: true });
      fs.writeFileSync(path.join(out, file), page(k, assets, lang, body));
      // /fr itself: served from fr.html as well as fr/index.html, whatever the host's folder rules.
      if (lang === 'fr' && k === 'home') fs.writeFileSync(path.join(out, 'fr.html'), page(k, assets, lang, body));
    }
  }
  // On the host, a page without its text would be invisible to search engines: the deployment stops instead.
  if (process.env.VERCEL && prerendered < ROUTES.length * 2) throw new Error(`only ${prerendered} of ${ROUTES.length * 2} pages were prerendered`);
  fs.writeFileSync(path.join(out, '404.html'), page('home', assets).replace(/<title>[^<]*<\/title>/, '<title>Signal not found · Djalumo Agro</title>').replace(/<meta name="robots" content="index[^"]*">\n/, '').replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<meta name="robots" content="noindex">').replace(/<link rel="(canonical|alternate)"[^>]*>\n/g, ''));
  copyImages(path.join(out, 'img'));
  fs.cpSync(path.join(root, 'fonts'), path.join(out, 'fonts'), { recursive: true });
  /*
   * Offline use: a small service worker keeps the home page, the planner and what they need, so that the site added to
   * a phone's home screen opens and plans a season without a connection. Pages are always fetched fresh when online.
   */
  const shell = ['/', '/fr', '/planner', '/fr/planner', `/assets/${assets.js}`, `/assets/${assets.css}`, `/assets/${dataFile.kb}`, '/fonts/manrope-600.woff2', '/fonts/manrope-700.woff2', '/favicon.svg', '/icon-192.png', '/manifest.webmanifest'];
  const swName = 'dj-' + crypto.createHash('sha256').update(shell.join('|')).digest('hex').slice(0, 10);
  fs.writeFileSync(path.join(out, 'sw.js'), `/* Djalumo Agro: offline home page and Season Planner. Generated by site/build.mjs. */
const CACHE = ${JSON.stringify(swName)}, SHELL = ${JSON.stringify(shell)};
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k.indexOf('dj-') === 0).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.indexOf('/api/') === 0 || u.pathname.indexOf('/_vercel/') === 0) return;
  if (r.mode === 'navigate') {
    // A page: the network first, then the copy kept, then the home page of the same language (the script draws the page asked for).
    e.respondWith(fetch(r).then((res) => { if (res.ok && SHELL.indexOf(u.pathname) >= 0) { const c = res.clone(); caches.open(CACHE).then((ca) => ca.put(r, c)); } return res; })
      .catch(() => caches.match(r, { ignoreSearch: true }).then((m) => m || caches.match(u.pathname.indexOf('/fr') === 0 ? '/fr' : '/'))));
    return;
  }
  if (u.pathname.indexOf('/assets/') === 0 || u.pathname.indexOf('/fonts/') === 0 || SHELL.indexOf(u.pathname) >= 0) {
    // Files whose name changes with their content: the copy kept is always right.
    e.respondWith(caches.match(r).then((m) => m || fetch(r).then((res) => { if (res.ok) { const c = res.clone(); caches.open(CACHE).then((ca) => ca.put(r, c)); } return res; })));
  }
});
`);
  for (const f of fs.readdirSync(path.join(root, 'icons'))) fs.copyFileSync(path.join(root, 'icons', f), path.join(out, f));
  // Franck Djandja's digital business card: /franck and its contact file /franck.vcf.
  for (const f of fs.readdirSync(path.join(root, 'card'))) fs.copyFileSync(path.join(root, 'card', f), path.join(out, f));
  // The sitemap lists both languages of every page and tells search engines they are translations of each other.
  // Dates search engines can trust: an article keeps its own date, the home page and the insights hub take the newest
  // article, and the other pages the last change to the site's code or data (today only when the history is missing).
  const today = new Date().toISOString().slice(0, 10);
  let codeDate = today;
  try { codeDate = execFileSync('git', ['log', '-1', '--format=%cs', '--', 'site/src', 'site/data/kb.json', 'site/template.html'], { cwd: repo, encoding: 'utf8' }).trim() || today; } catch { /* no history */ }
  const newest = INSIGHTS.length ? INSIGHTS[0].date : codeDate;
  // A topic page changes when an article joins it: it takes the date of its newest article.
  const topicNewest = (t) => INSIGHTS.find((a) => a.topics.includes(t)).date;
  const lastmod = (k) => (insightOf(k) ? insightOf(k).date : topicOf(k) ? topicNewest(topicOf(k)) : ['home', 'insights'].includes(k) ? (newest > codeDate ? newest : codeDate) : codeDate);
  const prio = (k) => (k === 'home' ? '1.0' : ['privacy', 'terms'].includes(k) ? '0.3' : insightOf(k) ? '0.7' : topicOf(k) ? '0.6' : '0.8');
  const alts = (k) => ['en', 'fr'].map((l) => `<xhtml:link rel="alternate" hreflang="${l}" href="${urlOf(k, l)}"/>`).join('') + `<xhtml:link rel="alternate" hreflang="x-default" href="${urlOf(k, 'en')}"/>`;
  const xml = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const imgs = (k, l) => { const a = insightOf(k); return a ? ['-share.jpg', '.webp'].map((x) => `<image:image><image:loc>${SITE_URL}/img/insights/${a.slug}${x}</image:loc></image:image>`).join('') : ''; };
  const urls = ['en', 'fr'].flatMap((l) => ROUTES.map((k) => `  <url><loc>${urlOf(k, l)}</loc><lastmod>${lastmod(k)}</lastmod><changefreq>${['home', 'insights'].includes(k) ? 'daily' : topicOf(k) ? 'weekly' : 'monthly'}</changefreq><priority>${prio(k)}</priority>${alts(k)}${imgs(k, l)}</url>`));
  fs.writeFileSync(path.join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls.join('\n')}\n</urlset>\n`);
  // One news feed per language (/feed.xml and /fr/feed.xml): readers, aggregators and search engines pick up each new article.
  const rfc822 = (d) => new Date(d + 'T08:00:00Z').toUTCString();
  for (const l of ['en', 'fr']) {
    const I = I18N[l].insights, self = `${SITE_URL}${l === 'fr' ? '/fr' : ''}/feed.xml`;
    const items = INSIGHTS.slice(0, 50).map((a) => {
      const img = path.join(root, 'img/insights', a.slug + '-share.jpg');
      const enc = fs.existsSync(img) ? `<enclosure url="${SITE_URL}/img/insights/${a.slug}-share.jpg" length="${fs.statSync(img).size}" type="image/jpeg"/>` : '';
      return `    <item><title>${xml(a.title[l])}</title><link>${urlOf('insights/' + a.slug, l)}</link><guid isPermaLink="true">${urlOf('insights/' + a.slug, l)}</guid><pubDate>${rfc822(a.date)}</pubDate><category>${xml(a.rubric[l])}</category>${a.topics.map((t) => `<category>${xml(TOPICS[t][l])}</category>`).join('')}<description>${xml(a.summary[l])}</description>${enc}</item>`;
    });
    fs.writeFileSync(path.join(out, l === 'fr' ? 'fr/feed.xml' : 'feed.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">\n  <channel>\n    <title>${xml(I.feedTitle)}</title>\n    <link>${urlOf('insights', l)}</link>\n    <description>${xml(I.feedDesc)}</description>\n    <language>${l === 'fr' ? 'fr' : 'en'}</language>\n    <atom:link href="${self}" rel="self" type="application/rss+xml"/>\n    <lastBuildDate>${rfc822(newest)}</lastBuildDate>\n${items.join('\n')}\n  </channel>\n</rss>\n`);
  }
  fs.writeFileSync(path.join(out, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /admin\n\nSitemap: ${SITE_URL}/sitemap.xml\n`);
  // Administration area: /admin, out of the sitemap and of the offline cache, served by /api/admin (lib/admin).
  const adminSrc = path.join(root, 'admin'), adminOut = path.join(out, 'admin');
  const adminVersion = crypto.createHash('sha256').update(fs.readFileSync(path.join(adminSrc, 'app.js'))).update(fs.readFileSync(path.join(adminSrc, 'app.css'))).digest('hex').slice(0, 10);
  fs.mkdirSync(adminOut, { recursive: true });
  for (const f of ['app.js', 'app.css']) fs.copyFileSync(path.join(adminSrc, f), path.join(adminOut, f));
  fs.writeFileSync(path.join(out, 'admin.html'), fs.readFileSync(path.join(adminSrc, 'admin.html'), 'utf8').replaceAll('__V__', adminVersion));
  console.log(`production build: ${ROUTES.length} pages in English and French (${prerendered} prerendered), ${assets.js} (${(js.length / 1024).toFixed(0)} KB), ${assets.css}`);
}

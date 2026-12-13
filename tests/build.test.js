import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

test('the site builds: content, knowledge base and engine bundle without syntax errors', () => {
  const out = execFileSync(process.execPath, ['site/build.mjs', '--target=artifact'], { cwd: root, encoding: 'utf8' });
  assert.match(out, /artifact build/);
});

test('the android bundle builds offline: one page, hash routes, forms sent to the public site', async () => {
  const fs = await import('node:fs');
  const out = execFileSync(process.execPath, ['site/build.mjs', '--target=android'], { cwd: root, encoding: 'utf8', env: { ...process.env, APP_SITE_URL: 'https://djalumo.test' } });
  assert.match(out, /android build/);
  const html = fs.readFileSync(new URL('../android-www/index.html', import.meta.url), 'utf8');
  assert.match(html, /const AF_TARGET = "android"/);
  assert.match(html, /"siteUrl":"https:\/\/djalumo\.test"/);
  assert.match(html, /connect-src 'self' https:\/\/djalumo\.test/);
  assert.doesNotMatch(html, /src="\/assets\//);
  assert.ok(fs.existsSync(new URL('../android-www/img/founder-tomato.webp', import.meta.url)));
  assert.match(html, /function appBoot\(\)/);
  assert.match(html, /\.a-tabs\{/);
  assert.ok(fs.existsSync(new URL('../android-www/fonts/Manrope-ExtraBold.ttf', import.meta.url)));
  const site = execFileSync(process.execPath, ['site/build.mjs', '--target=artifact'], { cwd: root, encoding: 'utf8' });
  assert.match(site, /artifact build/);
  assert.doesNotMatch(fs.readFileSync(new URL('../dist-artifact/index.html', import.meta.url), 'utf8'), /function appBoot\(\)/);
});

test('search engines get every page in English and French, with its text, its language links and the organization', async () => {
  const fs = await import('node:fs');
  const out = execFileSync(process.execPath, ['site/build.mjs', '--target=production'], { cwd: root, encoding: 'utf8', env: { ...process.env, SITE_URL: 'https://agro.djalumo.com' } });
  // 30 fixed pages, plus one per article already published (an article dated later waits for its day).
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Douala' }).format(new Date());
  const arts = [...fs.readFileSync(new URL('../site/data/insights.txt', import.meta.url), 'utf8').matchAll(/^@@ [^|]+\|(\d{4}-\d{2}-\d{2})\|[^\n]*\nK: ([^\n]*)/gm)].filter((m) => m[1] <= today);
  const published = arts.length;
  // Plus one page per topic carried by two published articles or more.
  const perTopic = {};
  for (const m of arts) for (const t of m[2].split(',').map((x) => x.trim())) perTopic[t] = (perTopic[t] || 0) + 1;
  const topicPages = Object.values(perTopic).filter((n) => n >= 2).length;
  assert.match(out, new RegExp(`\\b${2 * (30 + published + topicPages)} prerendered`));
  const read = (p) => fs.readFileSync(new URL('../public/' + p, import.meta.url), 'utf8');
  const titles = new Set();
  for (const [file, lang, url] of [['about.html', 'en', '/about'], ['fr/about.html', 'fr', '/fr/about'], ['index.html', 'en', '/'], ['fr/index.html', 'fr', '/fr'], ['fr/planner.html', 'fr', '/fr/planner'], ['crops.html', 'en', '/crops'], ['crops/tomato.html', 'en', '/crops/tomato'], ['fr/crops/avocado.html', 'fr', '/fr/crops/avocado'], ['founder.html', 'en', '/founder'], ['fr/founder.html', 'fr', '/fr/founder']]) {
    const html = read(file);
    assert.match(html, new RegExp(`<html lang="${lang}">`), file);
    assert.match(html, new RegExp(`<link rel="canonical" href="https://agro.djalumo.com${url.replace(/\//g, '\\/')}">`), file);
    assert.match(html, /<link rel="alternate" hreflang="fr" href="https:\/\/agro\.djalumo\.com\/fr[^"]*">/, file);
    assert.match(html, /<link rel="alternate" hreflang="x-default"/, file);
    const t = html.match(/<title>([^<]*)<\/title>/)[1];
    assert.ok(t.length <= 60 && !titles.has(t), 'title ' + t);
    titles.add(t);
    const d = html.match(/<meta name="description" content="([^"]*)">/)[1];
    assert.ok(d.length >= 80 && d.length <= 160, 'description length ' + file);
    const main = html.match(/<main id="main" tabindex="-1">([\s\S]*?)<\/main>/)[1];
    assert.ok(main.replace(/<[^>]+>/g, '').length > 1500, 'prerendered text ' + file);
    assert.doesNotMatch(main, /href="#(planner|about|field|contact)"/, 'links are real paths ' + file);
    const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    const types = ld['@graph'].map((n) => n['@type']);
    assert.ok(types.includes('Organization') && types.includes('WebSite') && types.includes('Person'), file);
  }
  assert.match(read('about.html'), /Franck Junior Djandja Tomwa/);
  assert.match(read('fr/about.html'), /plus de vingt ans de travail/);
  assert.match(read('fr/contact.html'), /mailto:franck\.djandja@djalumo\.com/);
  // Insights: each publication is an article with its date, its own sharing image and a trail back to the hub.
  const art = read('insights/youth-jobs-and-agricultural-investment.html');
  assert.match(art, /<meta property="og:type" content="article">/);
  assert.match(art, /<meta property="og:image" content="https:\/\/agro\.djalumo\.com\/img\/insights\/youth-jobs-and-agricultural-investment-share\.jpg">/);
  const artLd = JSON.parse(art.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'];
  assert.ok(artLd.some((n) => n['@type'] === 'Article' && n.datePublished === '2026-11-22'));
  assert.ok(artLd.some((n) => n['@type'] === 'BreadcrumbList'));
  assert.match(read('fr/insights.html'), /Actualités et analyses/);
  // The demonstration: a desktop and a portrait phone version, and a short loop on the home page that leads to it.
  assert.match(read('demo.html'), /<source media="\(max-width:700px\)" src="\/img\/demo\/planner-demo-en-m\.mp4"/);
  assert.match(read('demo.html'), /planner-demo-en\.mp4/);
  assert.match(read('index.html'), /planner-teaser-en-m\.mp4[\s\S]*planner-teaser-en\.mp4/);
  assert.match(read('fr/index.html'), /planner-teaser-fr\.mp4/);
  // Six menu entries with clean addresses; the logo leads home.
  assert.match(read('index.html'), /<nav class="nav" aria-label="Primary"><a href="\/" data-nav="home"[^>]*>Home<\/a><a href="\/planner" data-nav="planner">[^<]*<\/a><a href="\/field"/);
  assert.match(read('fr/index.html'), /<nav class="nav" aria-label="Primary"><a href="\/fr" data-nav="home"[^>]*>Accueil<\/a><a href="\/fr\/planner" data-nav="planner">/);
  assert.equal((read('index.html').match(/<nav class="nav"[\s\S]*?<\/nav>/)[0].match(/data-nav=/g) || []).length, 7);
  // The maps and the knowledge base are separate files, preloaded only by the pages that draw them.
  assert.match(read('planner.html'), /<link rel="preload" href="\/assets\/kb\.[0-9a-f]{10}\.json" as="fetch"/);
  assert.doesNotMatch(read('insights/this-week-in-agriculture-2.html'), /rel="preload" href="\/assets\/(kb|geo|geow)\./);
  assert.match(read('about.html'), /<link rel="preload" href="\/assets\/geow\.[0-9a-f]{10}\.json"/);
  // Offline use: the service worker keeps the home pages, the planner, the script and the planner data, and never the forms.
  const sw = read('sw.js');
  assert.match(sw, /"\/planner","\/fr\/planner","\/assets\/app\.[0-9a-f]{10}\.js"/);
  assert.match(sw, /\/assets\/kb\.[0-9a-f]{10}\.json/);
  assert.match(sw, /indexOf\('\/api\/'\) === 0/);
  assert.match(read('manifest.webmanifest'), /"display": "standalone"/);
  assert.match(read('index.html'), /franck\.djandja@djalumo\.com/);
  // Offers: described without prices, with a quote request form, in both languages.
  const offers = read('offers.html'), offersFr = read('fr/offers.html');
  assert.match(offers, /id="f-quote"/); assert.match(offersFr, /Demander un devis/);
  for (const html of [offers, offersFr]) { const cards = html.match(/<div class="offer-grid[\s\S]*?<\/section>/)[0]; assert.doesNotMatch(cards, /\d\s?(USD|FCFA|\$)/, 'no price on the offer cards'); }
  assert.match(read('planner.html'), /href="\/offers"/);
  const map = read('sitemap.xml');
  assert.equal((map.match(/<url>/g) || []).length, 2 * (30 + published + topicPages));
  // Topics: an article names its topics for search engines and links to their pages; each topic page lists its articles.
  const dry = read('insights/the-dry-season-has-begun-in-west-cameroon.html');
  assert.match(dry, /<meta property="article:tag" content="Climate">/);
  assert.match(dry, /href="\/topics\/water"/);
  const tld = JSON.parse(dry.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'].find((n) => n['@type'] === 'Article');
  assert.ok(tld.keywords.includes('Water and irrigation') && tld.citation.length === 2);
  const topic = read('fr/topics/tomato.html');
  assert.match(topic, /<link rel="canonical" href="https:\/\/agro\.djalumo\.com\/fr\/topics\/tomato">/);
  assert.match(topic, /<h1[^>]*>Tomate<\/h1>/);
  assert.match(topic, /href="\/fr\/insights\/fertilizer-nearly-a-third-of-running-costs"/);
  assert.match(map, /<loc>https:\/\/agro\.djalumo\.com\/topics\/tomato<\/loc>/);
  // The founder's page is a profile page, and every article is signed with a link to it.
  assert.match(read('founder.html'), /"@type":"ProfilePage"/);
  assert.match(read('fr/insights/youth-jobs-and-agricultural-investment.html'), /<p class="ins-by">Par <a href="\/fr\/founder" rel="author">Franck Junior Djandja Tomwa<\/a>/);
  assert.match(map, /<loc>https:\/\/agro\.djalumo\.com\/fr\/crops\/cassava<\/loc>/);
  assert.match(map, /<loc>https:\/\/agro\.djalumo\.com\/fr\/field<\/loc><lastmod>\d{4}-\d{2}-\d{2}<\/lastmod><changefreq>monthly<\/changefreq><priority>0\.8<\/priority><xhtml:link rel="alternate" hreflang="en" href="https:\/\/agro\.djalumo\.com\/field"\/>/);
  // Each article lists its images, and the home page carries the date of the newest article.
  assert.match(map, /<loc>https:\/\/agro\.djalumo\.com\/insights\/youth-jobs-and-agricultural-investment<\/loc><lastmod>2026-11-22<\/lastmod>[\s\S]*?<image:loc>https:\/\/agro\.djalumo\.com\/img\/insights\/youth-jobs-and-agricultural-investment-share\.jpg<\/image:loc>/);
  // A news feed per language, announced on every page, and large image previews allowed; the error page stays out of the index.
  for (const [f, l] of [['feed.xml', ''], ['fr/feed.xml', '\\/fr']]) {
    const feed = read(f);
    assert.match(feed, /<rss version="2\.0"/); assert.ok((feed.match(/<item>/g) || []).length >= 10, f);
    assert.match(feed, new RegExp('<guid isPermaLink="true">https://agro\\.djalumo\\.com' + l + '/insights/youth-jobs-and-agricultural-investment</guid>'));
  }
  assert.match(read('fr/about.html'), /<link rel="alternate" type="application\/rss\+xml" title="[^"]+" href="https:\/\/agro\.djalumo\.com\/fr\/feed\.xml">/);
  assert.match(read('index.html'), /<meta name="robots" content="index,follow,max-image-preview:large/);
  assert.match(read('404.html'), /<meta name="robots" content="noindex">/); assert.doesNotMatch(read('404.html'), /content="index,follow/);
  // The home page links to the newest articles and to the LinkedIn page.
  assert.match(read('index.html'), /id="latest"[\s\S]*?href="\/insights\/[a-z0-9-]+"[\s\S]*?data-cta="linkedin_home"/);
  assert.match(read('fr/index.html'), /Suivre sur LinkedIn/);
  assert.ok(read('index.html').length < 120000, 'the home page stays light: the world map is drawn by the script');
});

test('every crop guide is built from the planner figures, in both languages', async () => {
  const fs = await import('node:fs');
  const read = (p) => fs.readFileSync(new URL('../public/' + p, import.meta.url), 'utf8');
  const text = (html) => html.match(/<main id="main" tabindex="-1">([\s\S]*?)<\/main>/)[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const ids = fs.readdirSync(new URL('../public/crops/', import.meta.url)).map((f) => f.replace('.html', ''));
  assert.equal(ids.length, 12);
  for (const id of ids) {
    for (const [file, lang] of [['crops/' + id + '.html', 'en'], ['fr/crops/' + id + '.html', 'fr']]) {
      const html = read(file), t = text(html);
      assert.match(t, lang === 'en' ? /What a hectare costs/ : /Ce que coûte un hectare/, file);
      assert.match(t, lang === 'en' ? /Break even price \d/ : /Prix d’équilibre \d/, file);
      assert.match(t, lang === 'en' ? /What you already have changes the budget/ : /Ce que vous avez déjà change le budget/, file);
      assert.match(t, /\[[A-Z]{1,2}\d+\]/, 'sources listed ' + file);
      assert.doesNotMatch(t, /NaN|undefined|Infinity|\$NaN/, file);
      assert.match(html, new RegExp('href="' + (lang === 'fr' ? '/fr' : '') + '/planner\\?crop=' + id + '"'), 'planner link ' + file);
    }
  }
  assert.match(text(read('crops/greenbean.html')), /Sowing with DAP in the furrow Week 1/);
});

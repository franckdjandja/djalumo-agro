/* ---------- Insights: every publication of Djalumo Agro, kept as a dated article in English and French (INSIGHTS, built from site/data/insights.txt) ---------- */
const INS = typeof INSIGHTS !== 'undefined' ? INSIGHTS : [];
const insDate = (d) => new Intl.DateTimeFormat(LANG === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(d + 'T12:00:00Z'));
const insHref = (a) => '#insights/' + a.slug;
/* Topics: a closed list shared with the LinkedIn posts; a topic is a link once it has its own page (two articles or more). */
const TOP = typeof TOPICS !== 'undefined' ? TOPICS : {}, TOP_P = typeof TOPIC_PAGES !== 'undefined' ? TOPIC_PAGES : [];
const topicCount = (t) => INS.filter((a) => (a.topics || []).includes(t)).length;
const topicChip = (t, n) => '<a class="ins-tag" href="#topics/' + t + '">' + esc(TOP[t][LANG]) + (n ? '<span class="ins-tag-n">' + n + '</span>' : '') + '</a>';
const topicRow = (a) => { const ts = (a.topics || []).filter((t) => TOP_P.indexOf(t) >= 0); return ts.length ? '<nav class="ins-tags" aria-label="' + esc(L().insights.topics) + '"><h2>' + esc(L().insights.topics) + '</h2><p>' + ts.map((t) => topicChip(t)).join('') + '</p></nav>' : ''; };
const topicBar = (cur) => TOP_P.length ? '<nav class="ins-tags ins-tags-bar rv" aria-label="' + esc(L().insights.browse) + '"><h2>' + esc(L().insights.browse) + '</h2><p>' +
  TOP_P.slice().sort((x, y) => topicCount(y) - topicCount(x)).map((t) => t === cur ? '<span class="ins-tag is-on" aria-current="page">' + esc(TOP[t][LANG]) + '<span class="ins-tag-n">' + topicCount(t) + '</span></span>' : topicChip(t, topicCount(t))).join('') + '</p></nav>' : '';
/* The LinkedIn page of Djalumo Agro, followed from the home page, the insights and the footer. */
const LI_URL = 'https://www.linkedin.com/company/djalumo-agro/';
const LI_ICON = '<svg class="li-ico" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><path fill="currentColor" d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.34V9h3.42v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13zM7.12 20.45H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0z"/></svg>';
const liBtn = (label, cls, where) => '<a class="btn btn-li ' + (cls || 'btn-ghost') + '" href="' + LI_URL + '" target="_blank" rel="noopener" data-cta="linkedin_' + (where || 'follow') + '">' + LI_ICON + '<span>' + esc(label) + '</span></a>';
const insImg = (a, eager) => '<img src="' + IMG_BASE + 'insights/' + a.slug + '.webp" alt="' + esc(a.title[LANG]) + '" width="864" height="1080" ' + (eager ? 'fetchpriority="high"' : 'loading="lazy"') + ' decoding="async">';
const insMeta = (a) => '<p class="ins-meta"><span>' + esc(a.rubric[LANG]) + '</span><span aria-hidden="true"> · </span><time datetime="' + a.date + '">' + esc(insDate(a.date)) + '</time></p>';

const insThumb = (a) => '<img src="' + IMG_BASE + 'insights/' + a.slug + '-share.jpg" alt="" width="1200" height="627" loading="lazy" decoding="async">';
function insCard(a) {
  return '<a class="ins-card" href="' + insHref(a) + '"><figure class="ins-thumb">' + insThumb(a) + '</figure><div class="ins-body">' + insMeta(a) +
    '<h3>' + esc(a.title[LANG]) + '</h3><p>' + esc(a.summary[LANG]) + '</p><span class="glink">' + esc(L().insights.read) + ARROW + '</span></div></a>';
}

function insightHub() {
  const I = L().insights;
  return pageHero('', I.h1, I.lead) +
    sec(topicBar() + '<h2 class="vh">' + esc(I.all) + '</h2><div class="ins-grid rv">' + INS.map(insCard).join('') + '</div>' +
      '<p class="ins-follow rv">' + liBtn(I.linkedin, 'btn-ghost', 'insights') + '</p>');
}

function insightPage(slug) {
  const I = L().insights, a = INS.find((x) => x.slug === slug);
  const crumbs = '<nav class="crumbs small" aria-label="' + esc(I.crumb) + '"><a href="#insights">' + esc(I.crumb) + '</a><span aria-hidden="true"> · </span><span aria-current="page">' + esc(a.rubric[LANG]) + '</span></nav>';
  const hero = '<section class="page-hero"><div class="wrap" style="position:relative">' + crumbs + '<h1 class="display ins-h1" tabindex="-1">' + esc(a.title[LANG]) + '</h1>' + insMeta(a).replace('ins-meta', 'ins-meta on-deep') + '<p class="ins-by">' + esc(I.by) + ' <a href="#founder" rel="author">' + esc(L().about.name) + '</a>, ' + esc(I.role) + '</p></div></section>';
  const body = a.body[LANG].map((p, i) => '<p' + (i === 0 ? ' class="ins-lead"' : '') + '>' + esc(p) + '</p>').join('');
  const sources = (a.sources.length ? '<div class="ins-src"><h2>' + esc(I.sources) + '</h2><ul>' + a.sources.map((s) => '<li>' + (s.url ? '<a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.label[LANG]) + '</a>' : esc(s.label[LANG])) + '</li>').join('') + '</ul></div>' : '') + topicRow(a);
  const R = I.related[a.related] || I.related.home;
  const rel = '<a class="card gcard ins-rel" href="#' + a.related + '"><h2>' + esc(R[0]) + '</h2><p>' + esc(R[1]) + '</p><span class="glink">' + esc(L().cta.more) + ARROW + '</span></a>';
  const others = INS.filter((x) => x.slug !== slug).slice(0, 3);
  return hero +
    sec('<div class="ins-art"><article class="ins-text rv">' + body + sources + '</article><aside class="ins-aside rv"><figure class="ins-visual">' + insImg(a, true) + '</figure>' + rel +
      liBtn(I.linkedin, 'btn-ghost btn-sm', 'article') + '</aside></div>') +
    (others.length ? sec(head('', I.more) + '<div class="ins-grid rv">' + others.map(insCard).join('') + '</div><p class="ins-follow rv"><a class="btn btn-ghost" href="#insights">' + esc(I.all) + ARROW + '</a></p>') : '');
}

/* The founder's page: who he is, where to find him, and every article he signed. */
function founderPage() {
  const F = L().founder, A = L().about;
  const links = F.links.map(([u, t]) => '<a href="' + u + '" target="_blank" rel="noopener me">' + esc(t) + '</a>').join('<span aria-hidden="true"> · </span>') +
    '<span aria-hidden="true"> · </span><a href="mailto:franck.djandja@djalumo.com">franck.djandja@djalumo.com</a>';
  return pageHero('', A.name, F.lead) +
    sec('<div class="founder"><figure class="rv">' + img('founder-tomato', A.photoAlt, true) + '</figure><div class="rv"><div class="titles" style="margin-top:0">' + F.titles.map((t) => '<span>' + esc(t) + '</span>').join('') + '</div>' +
      '<p class="small faint" style="margin-top:14px">' + esc(A.base) + '</p><div class="stack" style="--s:16px;margin-top:24px">' + F.bio.map((p) => '<p class="muted" style="font-size:16.5px">' + esc(p) + '</p>').join('') + '</div>' +
      '<p class="small f-links" style="margin-top:22px">' + links + '</p><p style="margin-top:16px"><a class="glink" href="#about">' + esc(F.story) + ARROW + '</a></p></div></div>') +
    sec(head('', F.artH, F.artLead(INS.length)) + '<div class="ins-grid rv">' + INS.map(insCard).join('') + '</div><p class="ins-follow rv">' + liBtn(L().insights.linkedin, 'btn-ghost', 'founder') + '</p>') +
    ctaBand();
}

/* One page per topic: what it covers, then every article that carries it, newest first. */
function topicPage(t) {
  const I = L().insights, list = INS.filter((a) => (a.topics || []).includes(t));
  const crumbs = '<nav class="crumbs small" aria-label="' + esc(I.crumb) + '"><a href="#insights">' + esc(I.crumb) + '</a><span aria-hidden="true"> · </span><span aria-current="page">' + esc(I.topic) + '</span></nav>';
  const hero = '<section class="page-hero"><div class="wrap" style="position:relative">' + crumbs + '<h1 class="display ins-h1" tabindex="-1">' + esc(TOP[t][LANG]) + '</h1><p class="lead">' + esc(TOP[t].desc[LANG]) + '</p><p class="ins-meta on-deep">' + esc(I.count(list.length)) + '</p></div></section>';
  return hero + sec('<div class="ins-grid rv">' + list.map(insCard).join('') + '</div>' + topicBar(t) +
    '<p class="ins-follow rv"><a class="btn btn-ghost" href="#insights">' + esc(I.all) + ARROW + '</a> ' + liBtn(I.linkedin, 'btn-ghost', 'topic') + '</p>');
}

function insightPages() {
  const pages = { insights: { html: insightHub }, founder: { html: founderPage } };
  INS.forEach((a) => { pages['insights/' + a.slug] = { html: () => insightPage(a.slug) }; });
  TOP_P.forEach((t) => { pages['topics/' + t] = { html: () => topicPage(t) }; });
  return pages;
}

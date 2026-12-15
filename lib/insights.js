// The site's articles, read by the server from site/data/insights.txt (the same file the static build reads).
// Used by the newsletter: titles, summaries, rubric, date and image of each article, in English and in French.
import fs from 'node:fs';

export const INSIGHTS_FILE = new URL('../site/data/insights.txt', import.meta.url);

/** Today's date in Cameroon (YYYY-MM-DD): the site publishes an article on its own date, Douala time. */
export const doualaDate = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Douala' }).format(d);
export const doualaHour = (d = new Date()) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Douala', hour: '2-digit', hourCycle: 'h23' }).format(d));
export const doualaWeekday = (d = new Date()) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Douala', weekday: 'short' }).format(d);

const frt = (t) => t.replace(/(\d) (?=\d{3}\b)/g, '$1 ').replace(/(\d) (?=(FCFA|USD|%|°C|mm|ha|kg|t|m|millions?|milliards?)\b)/g, '$1 ').replace(/ ([:;?!])/g, ' $1');

/** Parses the articles file. Same format as site/build.mjs: "@@ slug|date|rubric EN|rubric FR|visual|related". */
export function parseInsights(text) {
  const out = [];
  for (const block of String(text).split(/^@@ /m).slice(1)) {
    const lines = block.split('\n');
    const [slug, date, rubEn, rubFr] = lines[0].split('|').map((x) => x.trim());
    const pick = (tag) => lines.filter((l) => l.startsWith(tag + ': ')).map((l) => l.slice(tag.length + 2).trim());
    const [tEn, tFr] = pick('T'), [sEn, sFr] = pick('S');
    if (!slug || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !tEn || !tFr || !sEn || !sFr) continue;
    const en = block.indexOf('\nEN:\n'), fr = block.indexOf('\nFR:\n');
    // The opening paragraph, skipping a first line that only repeats the title.
    const first = (from, to, title) => {
      const paras = block.slice(from, to < 0 ? undefined : to).split(/\n\s*\n/).map((x) => x.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean);
      return paras.find((p) => !p.startsWith(title.slice(0, 24)) && p.length > 80) || '';
    };
    out.push({
      slug, date,
      rubric: { en: rubEn, fr: frt(rubFr || rubEn) },
      title: { en: tEn, fr: frt(tFr) },
      summary: { en: sEn, fr: frt(sFr) },
      lead: { en: en > 0 ? first(en + 5, fr, tEn) : '', fr: fr > 0 ? frt(first(fr + 5, block.search(/\nSRC: /), tFr)) : '' },
      topics: (pick('K')[0] || '').split(',').map((x) => x.trim()).filter(Boolean)
    });
  }
  return out.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

let cache = null;
/** Articles already published (date on or before today, Douala time), newest first. */
export function loadInsights({ file = INSIGHTS_FILE, today = doualaDate() } = {}) {
  if (!cache || cache.file !== String(file)) cache = { file: String(file), list: parseInsights(fs.readFileSync(file, 'utf8')) };
  return cache.list.filter((a) => a.date <= today);
}

export const articleUrl = (site, slug, lang) => `${site}${lang === 'fr' ? '/fr' : ''}/insights/${slug}`;
export const articlePath = (slug, lang) => `${lang === 'fr' ? '/fr' : ''}/insights/${slug}`;
export const articleImage = (site, slug) => `${site}/img/insights/${slug}-share.jpg`;

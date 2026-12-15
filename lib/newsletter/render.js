// Newsletter emails and pages, in English and in French: confirmation, reminder, welcome, daily, weekly and manual
// editions, preferences. Built like a newspaper letter: the Djalumo Agro masthead, a dated edition line, serif
// headlines, a short excerpt of the article and its link, the founder's signature. Tables and inline styles only, so
// that Gmail, Outlook and Apple Mail show the same page; a plain text version goes with each message.
import { esc } from '../email.js';

const C = {
  paper: '#FFFDF8', desk: '#EFE9DD', tint: '#F4EEE3', ink: '#14201A', ink2: '#3B4A42', muted: '#6B776F', faint: '#98A29B',
  line: '#E2DACB', green: '#0A3D2E', green2: '#1F6B4F', ochre: '#B5652C', cream: '#F5EFE1'
};
// Iowan Old Style on Apple devices, Georgia everywhere else: a newspaper serif without any web font.
const SERIF = "'Iowan Old Style','Palatino Linotype',Palatino,Georgia,'Times New Roman',serif";
const SANS = "Manrope,'Helvetica Neue',Helvetica,Arial,sans-serif";
const LINKEDIN = 'https://www.linkedin.com/company/djalumo-agro/';

export const WORDS = {
  en: {
    letter: 'The Letter', tagline: 'Agricultural intelligence for Africa', signature: 'Rooted in Africa. Grown by light.',
    view: 'View in your browser',
    edition: (n) => 'No. ' + n, daily: 'Morning edition', weekly: 'The week', manual: 'Special edition', welcomeLine: 'Welcome', confirmLine: 'Your subscription',
    hello: 'Good morning. Here is what we publish today.',
    weeklyHello: (n) => n === 1 ? 'Good morning. Here is the article we published this week, to read or read again this weekend.' : 'Good morning. Here are the ' + n + ' articles we published this week, to read or read again this weekend.',
    by: 'By Franck Junior Djandja Tomwa', minutes: (m) => m + ' min read', caption: 'Visual: Djalumo Agro',
    readFull: 'Read the full article', read: 'Read',
    thisWeek: 'This week', alsoThisWeek: 'Also this morning',
    plannerKicker: 'The Season Planner', plannerText: 'The cost, the calendar and the break even yield of a crop, with your own figures. Free, in English and in French.', plannerLink: 'Plan a season',
    signOff: 'See you tomorrow morning,', weeklySignOff: 'Have a good weekend,', welcomeSignOff: 'Happy reading,',
    founder: 'Franck Junior Djandja Tomwa', founderRole: 'Founder, Djalumo Agro',
    confirmSubject: 'Confirm your subscription to Djalumo Agro', reminderSubject: 'Reminder: confirm your subscription to Djalumo Agro',
    confirmTitle: 'One last step', reminderTitle: 'Your subscription is waiting',
    confirmLead: 'You asked to receive the Djalumo Agro letter at this address. Please confirm it: until you do, nothing will be sent to you.',
    reminderLead: 'A few days ago you asked to receive the Djalumo Agro letter at this address. It is not confirmed yet, and one click is enough.',
    confirmBtn: 'Confirm my subscription',
    confirmNote: 'If you did not ask for this, simply ignore this message. The address will be forgotten after 30 days.',
    welcomeSubject: 'Welcome to the Djalumo Agro letter',
    welcomeTitle: 'Welcome to the Djalumo Agro letter.',
    welcomeThanks: 'Thank you for subscribing.',
    welcomeAbout: 'Djalumo Agro measures what a farming season in Africa costs and what it earns. Our figures start in the field, in Foumbot, West Cameroon, and in dated public sources that we always cite.',
    welcomeDaily: 'Each morning, when an article is published, you receive it here first: a verified fact, what it changes for those who farm or finance farming, and the link to the full analysis.',
    welcomeWeekly: 'Every Friday morning you receive here the articles of the week, each with the link to the full analysis.',
    welcomeStart: 'To begin, here are our latest articles.',
    toBegin: 'To begin',
    since: (d) => 'Subscription recorded on ' + d + ' on agro.djalumo.com.',
    why: 'You receive this letter because you subscribed on agro.djalumo.com.',
    prefs: 'Preferences', unsubscribe: 'Unsubscribe', site: 'agro.djalumo.com', linkedin: 'LinkedIn',
    place: 'Djalumo Agro · Foumbot, Cameroon · Kigali, Rwanda',
    more: (n) => ' and ' + n + ' more',
    weeklySubject: (d) => 'The week on Djalumo Agro, ' + d,
    pages: {
      confirmT: 'Confirm your subscription', confirmBtn: 'Confirm my subscription',
      confirmedT: 'Your subscription is confirmed', confirmedD: 'Thank you. A welcome letter with our latest articles is on its way to your inbox.',
      alreadyT: 'Already confirmed', alreadyD: 'This address already receives the Djalumo Agro letter.',
      invalidT: 'This link is no longer valid', invalidD: 'It may have expired, or the address was unsubscribed in the meantime. You can subscribe again from the site.',
      prefsT: 'Your letter', prefsD: (e) => 'Settings for ' + e + '.', freq: 'Frequency', daily: 'Every morning, the article of the day', weekly: 'Every Friday, the articles of the week',
      lang: 'Language', en: 'English', fr: 'French', save: 'Save', savedT: 'Saved', savedD: 'Your settings are recorded.',
      leave: 'Unsubscribe from the letter', unsubT: 'You are unsubscribed', unsubD: 'You will not receive the letter any more. You can subscribe again from the site at any time.',
      busyT: 'Please try again in a moment', busyD: 'Too many attempts from this connection.', home: 'Back to agro.djalumo.com'
    }
  },
  fr: {
    letter: 'La Lettre', tagline: 'L’intelligence agricole pour l’Afrique', signature: 'Enraciné en Afrique, porté par la lumière.',
    view: 'Lire dans le navigateur',
    edition: (n) => 'N° ' + n, daily: 'Édition du matin', weekly: 'La semaine', manual: 'Édition spéciale', welcomeLine: 'Bienvenue', confirmLine: 'Votre inscription',
    hello: 'Bonjour. Voici ce que nous publions ce matin.',
    weeklyHello: (n) => n === 1 ? 'Bonjour. Voici l’article publié cette semaine, à lire ou à relire ce week-end.' : 'Bonjour. Voici les ' + n + ' articles publiés cette semaine, à lire ou à relire ce week-end.',
    by: 'Par Franck Junior Djandja Tomwa', minutes: (m) => m + ' min de lecture', caption: 'Visuel : Djalumo Agro',
    readFull: 'Lire l’article complet', read: 'Lire',
    thisWeek: 'Cette semaine', alsoThisWeek: 'Aussi ce matin',
    plannerKicker: 'Le Planificateur de saison', plannerText: 'Le coût, le calendrier et le rendement d’équilibre d’une culture, avec vos propres chiffres. Gratuit, en français et en anglais.', plannerLink: 'Planifier une saison',
    signOff: 'À demain matin,', weeklySignOff: 'Bon week-end,', welcomeSignOff: 'Bonne lecture,',
    founder: 'Franck Junior Djandja Tomwa', founderRole: 'Fondateur, Djalumo Agro',
    confirmSubject: 'Confirmez votre inscription à Djalumo Agro', reminderSubject: 'Rappel : confirmez votre inscription à Djalumo Agro',
    confirmTitle: 'Une dernière étape', reminderTitle: 'Votre inscription vous attend',
    confirmLead: 'Vous avez demandé à recevoir la lettre de Djalumo Agro à cette adresse. Merci de la confirmer : d’ici là, rien ne vous sera envoyé.',
    reminderLead: 'Il y a quelques jours, vous avez demandé à recevoir la lettre de Djalumo Agro à cette adresse. Elle n’est pas encore confirmée, et un clic suffit.',
    confirmBtn: 'Confirmer mon inscription',
    confirmNote: 'Si vous n’êtes pas à l’origine de cette demande, ignorez simplement ce message. L’adresse sera effacée au bout de 30 jours.',
    welcomeSubject: 'Bienvenue dans la lettre de Djalumo Agro',
    welcomeTitle: 'Bienvenue dans la lettre de Djalumo Agro.',
    welcomeThanks: 'Merci de votre inscription.',
    welcomeAbout: 'Djalumo Agro mesure ce que coûte et ce que rapporte une saison agricole en Afrique. Nos chiffres partent du terrain, à Foumbot, dans l’Ouest du Cameroun, et de sources publiques datées que nous citons à chaque fois.',
    welcomeDaily: 'Chaque matin, lorsqu’un article paraît, vous le recevez ici en premier : un fait vérifié, ce qu’il change pour ceux qui cultivent ou qui financent, et le lien vers l’analyse complète.',
    welcomeWeekly: 'Chaque vendredi matin, vous recevez ici les articles de la semaine, chacun avec le lien vers l’analyse complète.',
    welcomeStart: 'Pour commencer, voici nos derniers articles.',
    toBegin: 'Pour commencer',
    since: (d) => 'Inscription enregistrée le ' + d + ' sur agro.djalumo.com.',
    why: 'Vous recevez cette lettre parce que vous vous êtes inscrit sur agro.djalumo.com.',
    prefs: 'Préférences', unsubscribe: 'Se désinscrire', site: 'agro.djalumo.com', linkedin: 'LinkedIn',
    place: 'Djalumo Agro · Foumbot, Cameroun · Kigali, Rwanda',
    more: (n) => ' et ' + n + ' autre' + (n > 1 ? 's' : ''),
    weeklySubject: (d) => 'La semaine de Djalumo Agro, ' + d,
    pages: {
      confirmT: 'Confirmez votre inscription', confirmBtn: 'Confirmer mon inscription',
      confirmedT: 'Votre inscription est confirmée', confirmedD: 'Merci. Une lettre de bienvenue avec nos derniers articles arrive dans votre boîte de réception.',
      alreadyT: 'Déjà confirmée', alreadyD: 'Cette adresse reçoit déjà la lettre de Djalumo Agro.',
      invalidT: 'Ce lien n’est plus valable', invalidD: 'Il a peut-être expiré, ou l’adresse a été désinscrite entre-temps. Vous pouvez vous réinscrire depuis le site.',
      prefsT: 'Votre lettre', prefsD: (e) => 'Réglages pour ' + e + '.', freq: 'Fréquence', daily: 'Chaque matin, l’article du jour', weekly: 'Chaque vendredi, les articles de la semaine',
      lang: 'Langue', en: 'Anglais', fr: 'Français', save: 'Enregistrer', savedT: 'C’est enregistré', savedD: 'Vos réglages sont pris en compte.',
      leave: 'Se désinscrire de la lettre', unsubT: 'Vous êtes désinscrit', unsubD: 'Vous ne recevrez plus la lettre. Vous pouvez vous réinscrire depuis le site à tout moment.',
      busyT: 'Réessayez dans un instant', busyD: 'Trop de tentatives depuis cette connexion.', home: 'Retour sur agro.djalumo.com'
    }
  }
};
export const words = (lang) => WORDS[lang === 'fr' ? 'fr' : 'en'];

const isoDay = (v) => (v instanceof Date ? v.toISOString() : String(v)).slice(0, 10);
export function longDate(iso, lang) {
  const d = new Date(isoDay(iso) + 'T12:00:00Z');
  const s = new Intl.DateTimeFormat(lang === 'fr' ? 'fr-FR' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d);
  return lang === 'fr' ? s.replace(/^./, (c) => c.toUpperCase()) : s.replace(',', '');
}
export function shortDate(iso, lang) {
  const d = new Date(isoDay(iso) + 'T12:00:00Z');
  return new Intl.DateTimeFormat(lang === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d);
}

// Building blocks ------------------------------------------------------------------------------------------------
const kicker = (text, color = C.green2) => `<p style="margin:0 0 12px;font:700 11.5px/1.4 ${SANS};letter-spacing:.16em;text-transform:uppercase;color:${color}">${esc(text)}</p>`;
const prose = (text, extra = '') => `<p style="margin:0 0 18px;font:400 17.5px/1.7 ${SERIF};color:${C.ink};${extra}">${esc(text)}</p>`;
const italic = (text, extra = '') => `<p style="margin:0 0 22px;font:italic 400 19px/1.6 ${SERIF};color:${C.ink2};${extra}">${esc(text)}</p>`;
const headline = (text, href, size = 34) => `<h1 class="h1" style="margin:0 0 14px;font:700 ${size}px/1.18 ${SERIF};letter-spacing:-.01em;color:${C.ink}">${href ? `<a href="${esc(href)}" style="color:${C.ink};text-decoration:none">${esc(text)}</a>` : esc(text)}</h1>`;
const button = (href, label) => `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 6px"><tr><td style="background:${C.green};border-radius:4px">
<a href="${esc(href)}" style="display:inline-block;padding:15px 26px;font:700 15px/1 ${SANS};letter-spacing:.02em;color:${C.cream};text-decoration:none;border-radius:4px">${esc(label)}&nbsp;&nbsp;→</a></td></tr></table>`;
const textLink = (href, label) => `<a href="${esc(href)}" style="font:700 14.5px/1.4 ${SANS};color:${C.green};text-decoration:none">${esc(label)}&nbsp;→</a>`;
const space = (h) => `<div style="height:${h}px;line-height:${h}px;font-size:1px">&nbsp;</div>`;

/** The masthead: the wordmark, the line of the letter, and the edition line between two fine rules, as in a newspaper. */
function masthead(lang, site, editionLine) {
  const W = words(lang);
  return `<tr><td align="center" class="pad" style="padding:38px 40px 0">
<a href="${esc(site)}${lang === 'fr' ? '/fr' : ''}" style="text-decoration:none"><img src="${esc(site)}/img/email/djalumo-agro-wordmark.png" width="230" height="55" alt="Djalumo Agro" style="display:block;width:230px;height:auto;border:0"></a>
<p style="margin:14px 0 22px;font:600 10.5px/1.4 ${SANS};letter-spacing:.24em;text-transform:uppercase;color:${C.green2}">${esc(W.letter)} · ${esc(W.tagline)}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="border-top:2px solid ${C.ink};border-bottom:1px solid ${C.ink};padding:9px 0 8px;text-align:center;font:600 11px/1.4 ${SANS};letter-spacing:.14em;text-transform:uppercase;color:${C.ink}">${esc(editionLine)}</td></tr></table>
</td></tr>`;
}

function frame({ lang, site, preheader, editionLine, body, links = {}, since }) {
  const W = words(lang);
  const home = `${site}${lang === 'fr' ? '/fr' : ''}`;
  const a = (href, label) => `<a href="${esc(href)}" style="color:${C.muted};text-decoration:underline">${esc(label).replace(/ /g, '&nbsp;')}</a>`;
  const footLinks = [a(home, W.site), a(LINKEDIN, W.linkedin), links.prefs ? a(links.prefs, W.prefs) : null, links.unsubscribe ? a(links.unsubscribe, W.unsubscribe) : null].filter(Boolean).join('&nbsp;&nbsp;·&nbsp;&nbsp;');
  return `<!doctype html><html lang="${lang}" xmlns="http://www.w3.org/1999/xhtml"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"><title>Djalumo Agro</title>
<link href="https://fonts.googleapis.com/css2?family=Manrope:wght@500;600;700;800&amp;display=swap" rel="stylesheet">
<style>body{margin:0;padding:0;background:${C.desk};-webkit-text-size-adjust:100%}a{color:${C.green}}img{-ms-interpolation-mode:bicubic}
@media (max-width:620px){.wrap{width:100%!important}.pad{padding-left:22px!important;padding-right:22px!important}.h1{font-size:28px!important;line-height:1.2!important}.top{padding:0 14px 10px!important}}</style></head>
<body style="margin:0;padding:0;background:${C.desk}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.desk};font-size:1px;line-height:1px">${esc(preheader || '')}${'&#8199;&#847;'.repeat(60)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.desk}"><tr><td align="center" style="padding:22px 10px 44px">
<table role="presentation" class="wrap" width="620" cellpadding="0" cellspacing="0" border="0" style="width:620px;max-width:620px">
<tr><td class="top" style="padding:0 6px 12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="font:600 11px/1.4 ${SANS};letter-spacing:.08em;color:${C.muted}">Djalumo Agro</td>
<td align="right" style="font:500 11.5px/1.4 ${SANS};color:${C.muted}">${links.view ? `<a href="${esc(links.view)}" style="color:${C.muted};text-decoration:underline">${esc(W.view)}</a>` : ''}</td></tr></table></td></tr>
<tr><td style="background:${C.paper};border-radius:2px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${masthead(lang, site, editionLine)}
<tr><td class="pad" style="padding:30px 40px 34px">${body}</td></tr></table></td></tr>
<tr><td align="center" style="padding:34px 26px 0">
<img src="${esc(site)}/img/email/djalumo-icon.png" width="40" height="40" alt="" style="display:block;width:40px;height:40px;border:0;margin:0 auto 12px">
<p style="margin:0 0 16px;font:italic 400 15px/1.5 ${SERIF};color:${C.ink2}">${esc(W.signature)}</p>
<p style="margin:0 0 14px;font:500 12px/1.9 ${SANS};color:${C.muted}">${footLinks}</p>
<p style="margin:0 0 6px;font:400 11.5px/1.6 ${SANS};color:${C.faint}">${links.why === false ? '' : esc(W.why)}${since ? ' ' + esc(W.since(shortDate(since, lang))) : ''}</p>
<p style="margin:0;font:400 11.5px/1.6 ${SANS};color:${C.faint}">${esc(W.place)}</p>
</td></tr></table></td></tr></table></body></html>`;
}

/** The lead article: rubric, headline, standfirst, byline, image, excerpt, button. */
function leadArticle(a, lang, href, { excerpt = true } = {}) {
  const W = words(lang);
  const minutes = a.minutes && a.minutes[lang] ? ' · ' + W.minutes(a.minutes[lang]) : '';
  const paras = excerpt ? (a.excerpt && a.excerpt[lang] && a.excerpt[lang].length ? a.excerpt[lang] : a.lead && a.lead[lang] ? [a.lead[lang]] : []) : [];
  return `${kicker(a.rubric[lang])}${headline(a.title[lang], href)}${italic(a.summary[lang])}
<p style="margin:0 0 22px;font:600 12.5px/1.5 ${SANS};color:${C.muted}">${esc(W.by)}${esc(minutes)} · ${esc(shortDate(a.date, lang))}</p>
${a.image ? `<a href="${esc(href)}" style="text-decoration:none"><img src="${esc(a.image)}" width="540" alt="${esc(a.title[lang])}" style="display:block;width:100%;max-width:540px;height:auto;border:0;background:${C.tint}"></a>
<p style="margin:8px 0 26px;font:400 11.5px/1.5 ${SANS};color:${C.faint}">${esc(W.caption)}</p>` : ''}
${paras.map((t) => prose(t)).join('')}${button(href, W.readFull)}`;
}

/** A shorter article: number, rubric, headline, standfirst, link. */
function briefArticle(a, lang, href, n) {
  const W = words(lang);
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 6px"><tr>
<td width="52" valign="top" style="width:52px;padding:2px 0 0;font:700 30px/1 ${SERIF};color:${C.ochre}">${String(n).padStart(2, '0')}</td>
<td valign="top" style="padding:0 0 22px">${kicker(a.rubric[lang] + ' · ' + shortDate(a.date, lang), C.muted)}
<h2 style="margin:0 0 8px;font:700 21px/1.3 ${SERIF};color:${C.ink}"><a href="${esc(href)}" style="color:${C.ink};text-decoration:none">${esc(a.title[lang])}</a></h2>
<p style="margin:0 0 10px;font:400 16px/1.6 ${SERIF};color:${C.ink2}">${esc(a.summary[lang])}</p>${textLink(href, W.read)}</td></tr></table>`;
}

const sectionRule = (label) => `${space(14)}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="border-top:1px solid ${C.ink};padding-top:12px">${kicker(label, C.ink)}</td></tr></table>${space(6)}`;

function plannerBlock(lang, href) {
  const W = words(lang);
  return `${space(18)}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.tint}"><tr><td style="padding:22px 24px">
${kicker(W.plannerKicker)}<p style="margin:0 0 12px;font:400 16.5px/1.6 ${SERIF};color:${C.ink}">${esc(W.plannerText)}</p>${textLink(href, W.plannerLink)}</td></tr></table>`;
}

function signature(lang, line) {
  const W = words(lang);
  return `${space(26)}<p style="margin:0 0 4px;font:italic 400 17.5px/1.6 ${SERIF};color:${C.ink2}">${esc(line)}</p>
<p style="margin:0;font:700 14px/1.5 ${SANS};color:${C.ink}">${esc(W.founder)}</p><p style="margin:0;font:500 13px/1.5 ${SANS};color:${C.muted}">${esc(W.founderRole)}</p>`;
}

const textFooter = (lang, links) => {
  const W = words(lang);
  return `\n\n${W.why}\n${links.prefs ? W.prefs + ': ' + links.prefs + '\n' : ''}${links.unsubscribe ? W.unsubscribe + ': ' + links.unsubscribe + '\n' : ''}${W.place}`;
};
const siteOf = (links) => (links && links.site) || 'https://agro.djalumo.com';

// Messages -----------------------------------------------------------------------------------------------------
/** Confirmation (or reminder) of a new subscription. */
export function confirmMessage(lang, { confirmUrl, reminder = false, site = 'https://agro.djalumo.com' }) {
  const W = words(lang);
  const body = `${headline(reminder ? W.reminderTitle : W.confirmTitle)}${prose(reminder ? W.reminderLead : W.confirmLead)}${space(6)}${button(confirmUrl, W.confirmBtn)}${space(18)}
<p style="margin:0;font:400 13.5px/1.6 ${SANS};color:${C.muted}">${esc(W.confirmNote)}</p>`;
  return {
    subject: reminder ? W.reminderSubject : W.confirmSubject,
    html: frame({ lang, site, preheader: reminder ? W.reminderLead : W.confirmLead, editionLine: W.confirmLine, body, links: { why: false } }),
    text: `${reminder ? W.reminderTitle : W.confirmTitle}\n\n${reminder ? W.reminderLead : W.confirmLead}\n\n${W.confirmBtn}: ${confirmUrl}\n\n${W.confirmNote}\n\n${W.place}`
  };
}

/** Welcome, written as a short letter from the founder, with the latest articles. link(article) gives each tracked address. */
export function welcomeMessage(lang, { frequency, since, articles, link, plannerUrl, links }) {
  const W = words(lang);
  const site = siteOf(links);
  const [first, ...rest] = articles;
  const body = `${headline(W.welcomeTitle)}${prose(W.welcomeThanks)}${prose(W.welcomeAbout)}${prose(frequency === 'weekly' ? W.welcomeWeekly : W.welcomeDaily)}${prose(W.welcomeStart, 'margin-bottom:0')}
${signature(lang, W.welcomeSignOff)}
${first ? space(16) + sectionRule(W.toBegin) + leadArticle(first, lang, link(first), { excerpt: false }) : ''}
${rest.length ? space(30) + rest.map((a, i) => briefArticle(a, lang, link(a), i + 2)).join('') : ''}${plannerUrl ? plannerBlock(lang, plannerUrl) : ''}`;
  const text = `${W.welcomeTitle}\n\n${W.welcomeThanks}\n\n${W.welcomeAbout}\n\n${frequency === 'weekly' ? W.welcomeWeekly : W.welcomeDaily}\n\n${W.welcomeStart}\n\n${W.founder}\n${W.founderRole}\n\n` +
    articles.map((a) => `${a.title[lang]}\n${a.summary[lang]}\n${link(a)}`).join('\n\n') + textFooter(lang, links);
  return { subject: W.welcomeSubject, html: frame({ lang, site, preheader: W.welcomeAbout, editionLine: W.welcomeLine, body, links, since }), text };
}

/** An edition: daily (the article or articles of the day), weekly (the week) or manual (chosen in the admin area). */
export function editionMessage(lang, { issue, link, plannerUrl, links }) {
  const W = words(lang);
  const site = siteOf(links);
  const arts = issue.articles || [];
  const weekly = issue.kind === 'weekly';
  const custom = (lang === 'fr' ? issue.intro_fr : issue.intro_en) || '';
  const hello = custom || (weekly ? W.weeklyHello(arts.length) : W.hello);
  // Each part of the edition line stays on one line on a phone.
  const editionLine = [longDate(issue.edition_date, lang), weekly ? W.weekly : issue.kind === 'manual' ? W.manual : W.daily, issue.number ? W.edition(issue.number) : null]
    .filter(Boolean).map((x) => x.replace(/ /g, '\u00a0')).join(' · ');
  const [first, ...rest] = arts;
  const subject = (lang === 'fr' ? issue.subject_fr : issue.subject_en) || (first ? first.title[lang] : 'Djalumo Agro');
  const body = `${italic(hello, 'margin-bottom:28px')}${first ? leadArticle(first, lang, link(first)) : ''}
${rest.length ? space(22) + sectionRule(weekly ? W.thisWeek : W.alsoThisWeek) + rest.map((a, i) => briefArticle(a, lang, link(a), i + 2)).join('') : ''}
${plannerUrl ? plannerBlock(lang, plannerUrl) : ''}${signature(lang, weekly ? W.weeklySignOff : W.signOff)}`;
  const text = `${editionLine}\n\n${hello}\n\n` + arts.map((a) => `${a.rubric[lang]}\n${a.title[lang]}\n${a.summary[lang]}\n${link(a)}`).join('\n\n') + `\n\n${W.founder}\n${W.founderRole}` + textFooter(lang, links);
  return { subject, html: frame({ lang, site, preheader: first ? first.summary[lang] : hello, editionLine, body, links }), text };
}

/** Default subjects of an edition, in both languages. */
export function editionSubjects(kind, articles, editionDate) {
  if (kind === 'weekly') return { en: WORDS.en.weeklySubject(shortDate(editionDate, 'en')), fr: WORDS.fr.weeklySubject(shortDate(editionDate, 'fr')) };
  const one = (lang) => articles[0].title[lang] + (articles.length > 1 ? words(lang).more(articles.length - 1) : '');
  return { en: one('en').slice(0, 200), fr: one('fr').slice(0, 200) };
}

// Pages (confirmation, preferences) ------------------------------------------------------------------------------
export function page(lang, title, inner, home) {
  const W = words(lang);
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)} · Djalumo Agro</title>
<style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:${C.desk};color:${C.ink};font:16px/1.65 ${SANS};padding:28px 18px}
main{width:100%;max-width:560px;background:${C.paper};border-radius:2px;padding:38px 40px 34px}
.mast{text-align:center;margin-bottom:22px}.mast img{width:200px;height:auto}.mast p{margin:12px 0 0;font:600 10.5px/1.4 ${SANS};letter-spacing:.24em;text-transform:uppercase;color:${C.green2}}
.rule{border-top:2px solid ${C.ink};border-bottom:1px solid ${C.ink};height:4px;margin:0 0 28px}
h1{margin:0 0 14px;font:700 30px/1.2 ${SERIF};letter-spacing:-.01em}p{margin:0 0 16px;font:400 17px/1.65 ${SERIF};color:${C.ink2}}
button,.btn{display:inline-block;border:0;border-radius:4px;background:${C.green};color:${C.cream};padding:14px 24px;font:700 15px ${SANS};cursor:pointer;text-decoration:none}
.ghost{background:transparent;color:${C.green2};padding:8px 0;font-weight:600;text-decoration:underline}
fieldset{border:1px solid ${C.line};border-radius:4px;margin:0 0 16px;padding:12px 16px}legend{font:700 11px ${SANS};letter-spacing:.16em;text-transform:uppercase;color:${C.green2};padding:0 6px}
label{display:flex;gap:10px;align-items:flex-start;margin:7px 0;cursor:pointer;font:400 16px/1.5 ${SERIF};color:${C.ink}}input{margin-top:5px;accent-color:${C.green}}a{color:${C.green2}}
.home{margin:22px 0 0;font:600 14px ${SANS}}@media (max-width:520px){main{padding:28px 22px}h1{font-size:26px}}</style></head>
<body><main><div class="mast"><img src="/img/email/djalumo-agro-wordmark.png" alt="Djalumo Agro"><p>${esc(W.letter)} · ${esc(W.tagline)}</p></div><div class="rule"></div>
<h1>${esc(title)}</h1>${inner}${home ? `<p class="home"><a href="${esc(home)}">${esc(W.pages.home)}</a></p>` : ''}</main></body></html>`;
}

export function preferencesForm(lang, { email, frequency, language, token, action }) {
  const P = words(lang).pages;
  const radio = (name, value, label, on) => `<label><input type="radio" name="${name}" value="${value}"${on ? ' checked' : ''}><span>${esc(label)}</span></label>`;
  return `<p>${esc(P.prefsD(email))}</p><form method="post" action="${esc(action)}"><input type="hidden" name="t" value="${esc(token)}"><input type="hidden" name="do" value="save">
<fieldset><legend>${esc(P.freq)}</legend>${radio('frequency', 'daily', P.daily, frequency !== 'weekly')}${radio('frequency', 'weekly', P.weekly, frequency === 'weekly')}</fieldset>
<fieldset><legend>${esc(P.lang)}</legend>${radio('language', 'fr', P.fr, language === 'fr')}${radio('language', 'en', P.en, language !== 'fr')}</fieldset>
<button type="submit">${esc(P.save)}</button></form>
<form method="post" action="${esc(action)}" style="margin-top:10px"><input type="hidden" name="t" value="${esc(token)}"><input type="hidden" name="do" value="unsubscribe"><button class="ghost" type="submit">${esc(P.leave)}</button></form>`;
}

// Newsletter emails and pages, in English and in French: confirmation, reminder, welcome, daily and weekly editions,
// preferences. Tables and inline styles only, so that every mail client shows the same thing; a plain text version
// goes with each message.
import { esc } from '../email.js';

const C = { green: '#0A3D2E', green2: '#127A5B', cream: '#F5EFE1', paper: '#F4F1EA', ink: '#10241C', muted: '#5B6B63', line: '#E3DED2', ochre: '#C47A3A' };
const FONT = "'Manrope','Segoe UI',Helvetica,Arial,sans-serif";

export const WORDS = {
  en: {
    tagline: 'Agricultural intelligence for Africa',
    confirmSubject: 'Confirm your subscription to Djalumo Agro',
    reminderSubject: 'Reminder: confirm your subscription to Djalumo Agro',
    confirmTitle: 'One click to confirm',
    confirmLead: 'You asked to receive the Djalumo Agro newsletter at this address. Please confirm it with the button below: until then, nothing will be sent to you.',
    reminderLead: 'A few days ago you asked to receive the Djalumo Agro newsletter at this address. It is not confirmed yet: one click is enough.',
    confirmBtn: 'Confirm my subscription',
    confirmNote: 'If you did not ask for this, simply ignore this message: the address will be forgotten after 30 days.',
    welcomeSubject: 'Welcome to Djalumo Agro',
    welcomeTitle: 'Your subscription is confirmed',
    welcomeDaily: 'Each morning, when a new article is published on our site, you will receive it here early in the day, Cameroon time.',
    welcomeWeekly: 'Every Friday morning you will receive the articles of the week.',
    welcomeSince: (d) => 'Subscription recorded on ' + d + ' on agro.djalumo.com.',
    latest: 'Our latest articles',
    read: 'Read the article',
    dailyKicker: (d) => 'Today on Djalumo Agro · ' + d,
    weeklyKicker: (d) => 'The week on Djalumo Agro · ' + d,
    weeklySubject: (d) => 'The week on Djalumo Agro, ' + d,
    weeklyLead: (n) => n === 1 ? 'One article was published on our site this week.' : n + ' articles were published on our site this week.',
    more: (n) => ' and ' + n + ' more',
    planner: 'Plan a season with your own figures',
    plannerNote: 'The Season Planner gives the cost, the calendar and the break even yield of a crop, for free.',
    why: 'You receive this email because you subscribed to the Djalumo Agro newsletter on agro.djalumo.com.',
    prefs: 'Frequency and language',
    unsubscribe: 'Unsubscribe',
    place: 'Djalumo Agro · Foumbot, Cameroon',
    pages: {
      confirmT: 'Confirm your subscription', confirmD: (e) => 'Subscription of ' + e + ' to the Djalumo Agro newsletter.', confirmBtn: 'Confirm',
      confirmedT: 'Subscription confirmed', confirmedD: 'Thank you. A welcome email with our latest articles is on its way to your inbox.',
      alreadyT: 'Already confirmed', alreadyD: 'This address already receives the newsletter.',
      invalidT: 'This link is no longer valid', invalidD: 'It may have expired, or the address was unsubscribed in the meantime. You can subscribe again from the site.',
      prefsT: 'Your newsletter', prefsD: (e) => 'Settings for ' + e + '.', freq: 'Frequency', daily: 'Every morning, the article of the day', weekly: 'Every Friday, the articles of the week',
      lang: 'Language', en: 'English', fr: 'French', save: 'Save', savedT: 'Saved', savedD: 'Your settings are recorded.',
      leave: 'Unsubscribe from the newsletter', unsubT: 'You are unsubscribed', unsubD: 'You will not receive the newsletter any more. You can subscribe again from the site at any time.',
      busyT: 'Please try again in a moment', busyD: 'Too many attempts from this connection.', home: 'Back to the site'
    }
  },
  fr: {
    tagline: 'L’intelligence agricole pour l’Afrique',
    confirmSubject: 'Confirmez votre inscription à Djalumo Agro',
    reminderSubject: 'Rappel : confirmez votre inscription à Djalumo Agro',
    confirmTitle: 'Un clic pour confirmer',
    confirmLead: 'Vous avez demandé à recevoir la lettre d’information de Djalumo Agro à cette adresse. Confirmez-la avec le bouton ci-dessous : d’ici là, rien ne vous sera envoyé.',
    reminderLead: 'Il y a quelques jours, vous avez demandé à recevoir la lettre d’information de Djalumo Agro à cette adresse. Elle n’est pas encore confirmée : un clic suffit.',
    confirmBtn: 'Confirmer mon inscription',
    confirmNote: 'Si vous n’êtes pas à l’origine de cette demande, ignorez simplement ce message : l’adresse sera effacée au bout de 30 jours.',
    welcomeSubject: 'Bienvenue chez Djalumo Agro',
    welcomeTitle: 'Votre inscription est confirmée',
    welcomeDaily: 'Chaque matin, lorsqu’un nouvel article paraît sur notre site, vous le recevez ici en début de journée, heure du Cameroun.',
    welcomeWeekly: 'Chaque vendredi matin, vous recevez les articles de la semaine.',
    welcomeSince: (d) => 'Inscription enregistrée le ' + d + ' sur agro.djalumo.com.',
    latest: 'Nos derniers articles',
    read: 'Lire l’article',
    dailyKicker: (d) => 'Aujourd’hui sur Djalumo Agro · ' + d,
    weeklyKicker: (d) => 'La semaine de Djalumo Agro · ' + d,
    weeklySubject: (d) => 'La semaine de Djalumo Agro, ' + d,
    weeklyLead: (n) => n === 1 ? 'Un article a paru sur notre site cette semaine.' : n + ' articles ont paru sur notre site cette semaine.',
    more: (n) => ' et ' + n + ' autre' + (n > 1 ? 's' : ''),
    planner: 'Planifier une saison avec vos propres chiffres',
    plannerNote: 'Le Planificateur de saison donne le coût, le calendrier et le rendement d’équilibre d’une culture, gratuitement.',
    why: 'Vous recevez ce message parce que vous êtes inscrit à la lettre d’information de Djalumo Agro sur agro.djalumo.com.',
    prefs: 'Fréquence et langue',
    unsubscribe: 'Se désinscrire',
    place: 'Djalumo Agro · Foumbot, Cameroun',
    pages: {
      confirmT: 'Confirmez votre inscription', confirmD: (e) => 'Inscription de ' + e + ' à la lettre d’information de Djalumo Agro.', confirmBtn: 'Confirmer',
      confirmedT: 'Inscription confirmée', confirmedD: 'Merci. Un message de bienvenue avec nos derniers articles arrive dans votre boîte de réception.',
      alreadyT: 'Déjà confirmée', alreadyD: 'Cette adresse reçoit déjà la lettre d’information.',
      invalidT: 'Ce lien n’est plus valable', invalidD: 'Il a peut-être expiré, ou l’adresse a été désinscrite entre-temps. Vous pouvez vous réinscrire depuis le site.',
      prefsT: 'Votre lettre d’information', prefsD: (e) => 'Réglages pour ' + e + '.', freq: 'Fréquence', daily: 'Chaque matin, l’article du jour', weekly: 'Chaque vendredi, les articles de la semaine',
      lang: 'Langue', en: 'Anglais', fr: 'Français', save: 'Enregistrer', savedT: 'C’est enregistré', savedD: 'Vos réglages sont pris en compte.',
      leave: 'Se désinscrire de la lettre d’information', unsubT: 'Vous êtes désinscrit', unsubD: 'Vous ne recevrez plus la lettre d’information. Vous pouvez vous réinscrire depuis le site à tout moment.',
      busyT: 'Réessayez dans un instant', busyD: 'Trop de tentatives depuis cette connexion.', home: 'Retour au site'
    }
  }
};
export const words = (lang) => WORDS[lang === 'fr' ? 'fr' : 'en'];

const isoDay = (v) => (v instanceof Date ? v.toISOString() : String(v)).slice(0, 10);
export function longDate(iso, lang) {
  const d = new Date(isoDay(iso) + 'T12:00:00Z');
  return new Intl.DateTimeFormat(lang === 'fr' ? 'fr-FR' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d);
}
export function shortDate(iso, lang) {
  const d = new Date(isoDay(iso) + 'T12:00:00Z');
  return new Intl.DateTimeFormat(lang === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d);
}

// Building blocks ------------------------------------------------------------------------------------------------
const p = (text, style = '') => `<p style="margin:0 0 16px;font:400 16px/1.65 ${FONT};color:${C.ink};${style}">${esc(text)}</p>`;
const button = (href, label) => `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 8px"><tr><td style="border-radius:8px;background:${C.green}"><a href="${esc(href)}" style="display:inline-block;padding:13px 22px;font:700 15px ${FONT};color:${C.cream};text-decoration:none;border-radius:8px">${esc(label)}</a></td></tr></table>`;

function frame({ lang, preheader, body, footer }) {
  const W = words(lang);
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>Djalumo Agro</title></head>
<body style="margin:0;padding:0;background:${C.paper};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.paper}">${esc(preheader || '')}&#8202;&#847;&#8202;&#847;&#8202;&#847;&#8202;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.paper}"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px">
<tr><td style="background:${C.green};border-radius:14px 14px 0 0;padding:22px 28px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
    <td style="vertical-align:middle"><span style="display:inline-block;width:30px;height:30px;line-height:30px;text-align:center;border-radius:7px;background:${C.cream};color:${C.green};font:800 17px ${FONT};vertical-align:middle">D</span><span style="font:800 17px ${FONT};color:${C.cream};letter-spacing:-.01em;vertical-align:middle;padding-left:10px">Djalumo Agro</span></td>
    <td align="right" style="vertical-align:middle;font:600 11px ${FONT};letter-spacing:.12em;text-transform:uppercase;color:#9BD0A8">${esc(W.tagline)}</td>
  </tr></table>
</td></tr>
<tr><td style="background:#FFFFFF;padding:30px 28px 10px;border-left:1px solid ${C.line};border-right:1px solid ${C.line}">${body}</td></tr>
<tr><td style="background:#FFFFFF;border:1px solid ${C.line};border-top:0;border-radius:0 0 14px 14px;padding:0 28px 26px">${footer}</td></tr>
</table></td></tr></table></body></html>`;
}

function footerHtml(lang, links) {
  const W = words(lang);
  const a = (href, label) => `<a href="${esc(href)}" style="color:${C.green2};text-decoration:underline">${esc(label)}</a>`;
  const items = [links.prefs ? a(links.prefs, W.prefs) : null, links.unsubscribe ? a(links.unsubscribe, W.unsubscribe) : null].filter(Boolean).join(' &nbsp;·&nbsp; ');
  return `<div style="border-top:1px solid ${C.line};padding-top:18px;font:400 12.5px/1.6 ${FONT};color:${C.muted}">
<p style="margin:0 0 8px">${esc(links.why === false ? '' : W.why)}</p>${items ? `<p style="margin:0 0 8px">${items}</p>` : ''}<p style="margin:0;color:#8A968F">${esc(W.place)}</p></div>`;
}

function articleCard(a, lang, href, { big = true, readLabel } = {}) {
  const W = words(lang);
  const img = big && a.image ? `<a href="${esc(href)}" style="text-decoration:none"><img src="${esc(a.image)}" width="544" alt="${esc(a.title[lang])}" style="display:block;width:100%;max-width:544px;height:auto;border:0;border-radius:10px;margin:0 0 16px;background:${C.paper}"></a>` : '';
  const lead = big && a.lead && a.lead[lang] ? p(a.lead[lang], 'color:#2A3B33') : '';
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 ${big ? 26 : 18}px"><tr><td>
${img}<p style="margin:0 0 6px;font:700 11px ${FONT};letter-spacing:.12em;text-transform:uppercase;color:${C.green2}">${esc(a.rubric[lang])} · ${esc(shortDate(a.date, lang))}</p>
<h2 style="margin:0 0 10px;font:800 ${big ? 23 : 18}px/1.25 ${FONT};letter-spacing:-.01em;color:${C.ink}"><a href="${esc(href)}" style="color:${C.ink};text-decoration:none">${esc(a.title[lang])}</a></h2>
${p(a.summary[lang], big ? '' : 'font-size:15px;color:#2A3B33')}${lead}${big ? button(href, readLabel || W.read) : `<p style="margin:0"><a href="${esc(href)}" style="font:700 14px ${FONT};color:${C.green2};text-decoration:none">${esc(W.read)} →</a></p>`}
</td></tr></table>`;
}

function plannerBlock(lang, href) {
  const W = words(lang);
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 24px;background:${C.paper};border-radius:10px"><tr><td style="padding:18px 20px">
<p style="margin:0 0 4px;font:800 15px ${FONT};color:${C.ink}"><a href="${esc(href)}" style="color:${C.ink};text-decoration:none">${esc(W.planner)} →</a></p>
<p style="margin:0;font:400 14px/1.55 ${FONT};color:${C.muted}">${esc(W.plannerNote)}</p></td></tr></table>`;
}

const textFooter = (lang, links) => {
  const W = words(lang);
  return `\n\n${W.why}\n${links.prefs ? W.prefs + ': ' + links.prefs + '\n' : ''}${links.unsubscribe ? W.unsubscribe + ': ' + links.unsubscribe + '\n' : ''}${W.place}`;
};

// Messages -----------------------------------------------------------------------------------------------------
/** Confirmation (or reminder) of a new subscription. */
export function confirmMessage(lang, { confirmUrl, reminder = false }) {
  const W = words(lang);
  const body = `<h1 style="margin:0 0 14px;font:800 26px/1.2 ${FONT};letter-spacing:-.015em;color:${C.ink}">${esc(W.confirmTitle)}</h1>
${p(reminder ? W.reminderLead : W.confirmLead)}${button(confirmUrl, W.confirmBtn)}${p(W.confirmNote, `font-size:13.5px;color:${C.muted};margin-top:14px`)}`;
  return {
    subject: reminder ? W.reminderSubject : W.confirmSubject,
    html: frame({ lang, preheader: W.confirmLead, body, footer: footerHtml(lang, { why: false }) }),
    text: `${W.confirmTitle}\n\n${reminder ? W.reminderLead : W.confirmLead}\n\n${W.confirmBtn}: ${confirmUrl}\n\n${W.confirmNote}\n\n${W.place}`
  };
}

/** Welcome, with the latest articles. link(article) gives the tracked address of each article. */
export function welcomeMessage(lang, { frequency, since, articles, link, plannerUrl, links }) {
  const W = words(lang);
  const cards = articles.map((a, i) => articleCard(a, lang, link(a), { big: i === 0 })).join('');
  const body = `<h1 style="margin:0 0 14px;font:800 26px/1.2 ${FONT};letter-spacing:-.015em;color:${C.ink}">${esc(W.welcomeTitle)}</h1>
${p(frequency === 'weekly' ? W.welcomeWeekly : W.welcomeDaily)}${since ? p(W.welcomeSince(shortDate(since, lang)), `font-size:13.5px;color:${C.muted}`) : ''}
<p style="margin:24px 0 16px;font:700 12px ${FONT};letter-spacing:.12em;text-transform:uppercase;color:${C.ochre}">${esc(W.latest)}</p>${cards}${plannerUrl ? plannerBlock(lang, plannerUrl) : ''}`;
  const text = `${W.welcomeTitle}\n\n${frequency === 'weekly' ? W.welcomeWeekly : W.welcomeDaily}\n${since ? W.welcomeSince(shortDate(since, lang)) + '\n' : ''}\n${W.latest}\n\n` +
    articles.map((a) => `${a.title[lang]}\n${a.summary[lang]}\n${link(a)}`).join('\n\n') + textFooter(lang, links);
  return { subject: W.welcomeSubject, html: frame({ lang, preheader: frequency === 'weekly' ? W.welcomeWeekly : W.welcomeDaily, body, footer: footerHtml(lang, links) }), text };
}

/** An edition: daily (the article or articles of the day), weekly (the week) or manual (chosen in the admin area). */
export function editionMessage(lang, { issue, link, plannerUrl, links }) {
  const W = words(lang);
  const arts = issue.articles || [];
  const weekly = issue.kind === 'weekly';
  const intro = (lang === 'fr' ? issue.intro_fr : issue.intro_en) || (weekly ? W.weeklyLead(arts.length) : '');
  const kicker = weekly ? W.weeklyKicker(shortDate(issue.edition_date, lang)) : W.dailyKicker(longDate(issue.edition_date, lang));
  const first = arts[0];
  const subject = (lang === 'fr' ? issue.subject_fr : issue.subject_en) || (first ? first.title[lang] : 'Djalumo Agro');
  const cards = arts.map((a, i) => articleCard(a, lang, link(a), { big: !weekly || i === 0 })).join('');
  const body = `<p style="margin:0 0 18px;font:700 11px ${FONT};letter-spacing:.12em;text-transform:uppercase;color:${C.ochre}">${esc(kicker)}</p>${intro ? p(intro) : ''}${cards}${plannerUrl ? plannerBlock(lang, plannerUrl) : ''}`;
  const text = `${kicker}\n\n${intro ? intro + '\n\n' : ''}` + arts.map((a) => `${a.rubric[lang]}\n${a.title[lang]}\n${a.summary[lang]}\n${link(a)}`).join('\n\n') + textFooter(lang, links);
  return { subject, html: frame({ lang, preheader: first ? first.summary[lang] : intro, body, footer: footerHtml(lang, links) }), text };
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
<style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:${C.paper};color:${C.ink};font:16px/1.6 ${FONT};padding:24px}
main{width:100%;max-width:520px;background:#fff;border:1px solid ${C.line};border-radius:16px;overflow:hidden}
header{background:${C.green};color:${C.cream};padding:18px 24px;font-weight:800;display:flex;align-items:center;gap:10px}header b{display:inline-grid;place-items:center;width:28px;height:28px;border-radius:7px;background:${C.cream};color:${C.green}}
section{padding:26px 24px}h1{margin:0 0 10px;font-size:24px;line-height:1.25;letter-spacing:-.01em}p{margin:0 0 14px}
button,.btn{display:inline-block;border:0;border-radius:9px;background:${C.green};color:${C.cream};padding:12px 20px;font:700 15px ${FONT};cursor:pointer;text-decoration:none}
.ghost{background:transparent;color:${C.green2};padding:8px 0;font-weight:600;text-decoration:underline}
fieldset{border:1px solid ${C.line};border-radius:10px;margin:0 0 14px;padding:12px 14px}legend{font-weight:700;font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:${C.green2};padding:0 6px}
label{display:flex;gap:10px;align-items:flex-start;margin:6px 0;cursor:pointer}input{margin-top:5px;accent-color:${C.green}}small{color:${C.muted}}a{color:${C.green2}}</style></head>
<body><main><header><b>D</b>Djalumo Agro</header><section><h1>${esc(title)}</h1>${inner}${home ? `<p style="margin-top:18px"><a href="${esc(home)}">${esc(W.pages.home)}</a></p>` : ''}</section></main></body></html>`;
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

// Form endpoints: one pipeline for contact, demo, quote and newsletter.
// method -> origin -> content type -> size -> rate limit -> schema -> bot traps -> Turnstile -> context -> store -> email -> response
// The newsletter endpoint also serves the links of the newsletter emails: confirmation, preferences and tracked links.
import { getConfig } from './config.js';
import { readJson, send, MAX_BODY_BYTES, HttpError } from './http.js';
import { contactSchema, demoSchema, quoteSchema, newsletterSchema, parse } from './validation.js';
import { clientIp, clientKey, originAllowed, applyAppCors, looksAutomated, createMemoryRateStore, verifyTurnstile, LIMITS } from './security.js';
import { getSql, createRepository, createPostgresRateStore } from './db.js';
import { createNewsletterSync } from './newsletter.js';
import { captureContext } from './context.js';
import { mailerFor, newsletterFor } from './services.js';
import { checkLink } from './newsletter/engine.js';
import * as NR from './newsletter/render.js';
import { esc } from './email.js';

const SCHEMAS = { contact: contactSchema, demo: demoSchema, quote: quoteSchema, newsletter: newsletterSchema };
const memoryStore = createMemoryRateStore();

/** Production dependencies; tests pass their own. */
export function defaultDeps() {
  return {
    config: () => getConfig(),
    repo: (cfg) => createRepository(getSql(cfg.databaseUrl)),
    rateStore: (cfg) => (cfg.databaseUrl ? createPostgresRateStore(getSql(cfg.databaseUrl)) : memoryStore),
    mailer: (cfg) => mailerFor(cfg),
    newsletter: (cfg) => createNewsletterSync(cfg),
    engine: (cfg, mailer) => newsletterFor(cfg, { mailer }),
    fetch: (...a) => fetch(...a),
    log: { info: (...a) => console.info(...a), error: (...a) => console.error(...a) }
  };
}

async function processSubmission(kind, d, cfg, deps, context) {
  const repo = deps.repo(cfg);
  const at = new Date().toISOString();
  const notify = async (p) => { try { const r = await p; if (r && r.ok === false && !r.skipped) deps.log.error('[notify] provider refused', r.status || r.reason); } catch (e) { deps.log.error('[notify] failed', e && e.name); } };
  // Where the request came from is useful, never essential: a failure here does not lose the request.
  let contextId = null;
  if (repo.insertContext) { try { contextId = await repo.insertContext(context); } catch (e) { deps.log.error('[context] not stored', e && (e.code || e.name)); } }
  const mailer = deps.mailer(cfg);
  const data = { ...d, contextId, geoCountry: context && context.geo_country };
  if (kind === 'contact') {
    const row = await repo.insertInquiry(data);
    await notify(mailer.notifyInquiry({ ...data, id: row && row.id }, at));
    return { status: 'ok' };
  }
  if (kind === 'demo') {
    const row = await repo.insertDemoRequest(data);
    await notify(mailer.notifyDemo({ ...data, id: row && row.id }, at));
    return { status: 'ok' };
  }
  if (kind === 'quote') {
    const row = await repo.insertQuoteRequest(data);
    await notify(mailer.notifyQuote({ ...data, id: row && row.id }, at));
    return { status: 'ok' };
  }
  // Newsletter: double opt-in. The address is stored PENDING and the confirmation email leaves at once.
  const engine = deps.engine(cfg, mailer);
  const r = await engine.subscribe(d, { contextId, sourcePage: context && context.page_path });
  if (r.state === 'duplicate') return { status: 'duplicate' };
  if (r.state === 'pending') {
    try {
      const out = await engine.deliverNow(r.deliveryId);
      if (out !== 'sent') deps.log.error('[newsletter] confirmation not sent now', out);
    } catch (e) { deps.log.error('[newsletter] confirmation failed', e && (e.code || e.name)); }
    await notify(deps.newsletter(cfg).add({ email: d.email, language: d.language }));
    if (cfg.notifyOnNewsletter) await notify(mailer.notifySubscriber({ ...d, id: r.id, country: context && context.geo_country }, at));
  }
  return { status: 'pending' };
}

export function createFormHandler(kind, deps = defaultDeps()) {
  const schema = SCHEMAS[kind];
  return async function handler(req, res) {
    const cfg = deps.config();
    applyAppCors(req, res);
    if (req.method === 'OPTIONS') { res.statusCode = 204; res.setHeader('Allow', 'POST, OPTIONS'); return res.end(); }
    if (req.method !== 'POST') return send(res, 405, { status: 'error', error: 'method_not_allowed' }, { Allow: 'POST, OPTIONS' });
    if (!originAllowed(req, cfg.allowedOrigins)) return send(res, 403, { status: 'error', error: 'forbidden' });
    if (!String(req.headers['content-type'] || '').toLowerCase().startsWith('application/json')) return send(res, 415, { status: 'error', error: 'unsupported_media_type' });

    let body;
    try { body = await readJson(req); }
    catch (e) { return send(res, e.status || 400, { status: 'error', error: e.code || 'bad_request' }); }

    const ip = clientIp(req), key = clientKey(ip, cfg.rateLimitSalt), lim = LIMITS[kind];
    let count = 0;
    try { count = await deps.rateStore(cfg).hit(`${kind}:${key}`, lim.windowMs); }
    catch (e) { deps.log.error('[rate] store unavailable', e && e.name); count = await memoryStore.hit(`${kind}:${key}`, lim.windowMs); }
    if (count > lim.max) return send(res, 429, { status: 'error', error: 'rate_limited' }, { 'Retry-After': String(Math.ceil(lim.windowMs / 1000)) });

    const parsed = parse(schema, body);
    if (!parsed.ok) return send(res, 422, { status: 'error', error: 'invalid', fields: parsed.fields });
    const data = parsed.data;

    if (looksAutomated(data, cfg.minFillMs)) return send(res, 200, { status: 'ok' });

    const challenge = await verifyTurnstile(data.turnstileToken, ip, cfg.turnstileSecret, deps.fetch);
    if (!challenge.ok) return send(res, 403, { status: 'error', error: 'challenge_failed' });

    const context = captureContext(req, { salt: cfg.rateLimitSalt, ctx: data.ctx, uiLang: data.uiLanguage });
    try {
      return send(res, 200, await processSubmission(kind, data, cfg, deps, context));
    } catch (e) {
      deps.log.error(`[${kind}] could not be stored`, e && (e.code || e.name));
      return send(res, 500, { status: 'error', error: 'server_error' });
    }
  };
}

export function createUnsubscribeHandler(deps = defaultDeps()) {
  return async function handler(req, res) {
    const cfg = deps.config();
    const url = new URL(req.url, 'http://local');
    const token = url.searchParams.get('token') || '';
    let done = null;
    if (/^[A-Za-z0-9_-]{20,64}$/.test(token) && (req.method === 'GET' || req.method === 'POST')) {
      try { done = await deps.repo(cfg).unsubscribe(token); } catch (e) { deps.log.error('[unsubscribe] failed', e && e.name); }
    }
    const lang = done && done.language === 'fr' ? 'fr' : done ? 'en' : null;
    const home = cfg.siteUrl || '/';
    // Unknown language (the link was already used): both languages on the page.
    const body = lang
      ? `<p>${esc(NR.words(lang).pages.unsubD)}</p>`
      : `<p>${esc(NR.WORDS.en.pages.invalidD)}</p><p lang="fr">${esc(NR.WORDS.fr.pages.invalidD)}</p>`;
    return sendPage(res, 200, NR.page(lang || 'en', lang ? NR.words(lang).pages.unsubT : 'This link is no longer active · Ce lien n’est plus actif', body, home + (lang === 'fr' ? '/fr' : '')));
  };
}

function sendPage(res, status, html, headers = {}) {
  res.statusCode = status;
  const base = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' };
  for (const [k, v] of Object.entries({ ...base, ...headers })) res.setHeader(k, v);
  res.end(html);
}

async function readForm(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  let raw;
  if (typeof req.body === 'string') raw = req.body;
  else if (Buffer.isBuffer(req.body)) raw = req.body.toString('utf8');
  else {
    let size = 0; const chunks = [];
    for await (const c of req) { size += c.length; if (size > MAX_BODY_BYTES) throw new HttpError(413, 'too_large'); chunks.push(c); }
    raw = Buffer.concat(chunks).toString('utf8');
  }
  return Object.fromEntries(new URLSearchParams(raw));
}

/**
 * /api/newsletter
 *   POST (JSON)                     subscription from the site
 *   GET|POST ?a=confirm&t=...       confirmation (GET shows a button, POST acts: mail scanners that open links never confirm)
 *   GET|POST ?a=prefs&t=...         frequency, language, unsubscribe
 *   GET ?a=go&d=...&p=...&s=...     tracked link of an email: records the click, then opens the page on the site
 */
export function createNewsletterHandler(deps = defaultDeps()) {
  const form = createFormHandler('newsletter', deps);
  return async function handler(req, res) {
    const url = new URL(req.url, 'http://local');
    const action = url.searchParams.get('a');
    if (!action) return form(req, res);
    const cfg = deps.config();
    const site = cfg.siteUrl || '';
    if (!cfg.databaseUrl) return sendPage(res, 503, NR.page('en', 'Service unavailable', '<p>Please try again later.</p>', site));
    const engine = deps.engine(cfg, deps.mailer(cfg));
    const ip = clientIp(req), key = clientKey(ip, cfg.rateLimitSalt);
    const limited = async () => {
      try { return (await deps.rateStore(cfg).hit(`newsletter-action:${key}`, 10 * 60000)) > 40; }
      catch { return (await memoryStore.hit(`newsletter-action:${key}`, 10 * 60000)) > 40; }
    };
    try {
      if (action === 'go') {
        if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { status: 'error', error: 'method_not_allowed' });
        const d = url.searchParams.get('d') || '', p = url.searchParams.get('p') || '/', sig = url.searchParams.get('s') || '';
        if (!checkLink(cfg.newsletterSecret, d, p, sig)) { res.statusCode = 302; res.setHeader('Location', site + '/'); res.setHeader('Cache-Control', 'no-store'); return res.end(); }
        let campaign = 'newsletter';
        if (req.method === 'GET' && !(await limited())) {
          const ctx = captureContext(req, { salt: cfg.rateLimitSalt });
          try { const c = await engine.click(d, p, ctx); if (c) campaign = c.campaign; } catch (e) { deps.log.error('[newsletter] click not recorded', e && (e.code || e.name)); }
        }
        const target = new URL(site + p);
        target.searchParams.set('utm_source', 'newsletter'); target.searchParams.set('utm_medium', 'email'); target.searchParams.set('utm_campaign', campaign);
        res.statusCode = 302; res.setHeader('Location', target.toString()); res.setHeader('Cache-Control', 'no-store'); res.setHeader('Referrer-Policy', 'no-referrer');
        return res.end();
      }

      if (action === 'view') {
        const d = url.searchParams.get('d') || '', sig = url.searchParams.get('s') || '';
        if (!checkLink(cfg.newsletterSecret, d, '/view', sig) || (await limited())) return sendPage(res, 404, NR.page('fr', NR.WORDS.fr.pages.invalidT, `<p>${esc(NR.WORDS.fr.pages.invalidD)}</p>`, site));
        const html = await engine.view(d);
        if (!html) return sendPage(res, 404, NR.page('fr', NR.WORDS.fr.pages.invalidT, `<p>${esc(NR.WORDS.fr.pages.invalidD)}</p>`, site));
        return sendPage(res, 200, html);
      }

      if (action === 'confirm') {
        const body = req.method === 'POST' ? await readForm(req) : null;
        const t = body ? body.t : url.searchParams.get('t');
        const L = url.searchParams.get('l') === 'en' ? 'en' : 'fr';
        if (req.method !== 'POST') {
          if (typeof t !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(t)) return sendPage(res, 400, NR.page(L, NR.words(L).pages.invalidT, `<p>${esc(NR.words(L).pages.invalidD)}</p>`, site));
          const P = NR.words(L).pages;
          return sendPage(res, 200, NR.page(L, P.confirmT, `<p>${esc(NR.words(L).confirmLead)}</p><form method="post" action="/api/newsletter?a=confirm&amp;l=${L}"><input type="hidden" name="t" value="${esc(t)}"><button type="submit">${esc(NR.words(L).confirmBtn)}</button></form>`, null));
        }
        if (await limited()) return sendPage(res, 429, NR.page(L, NR.words(L).pages.busyT, `<p>${esc(NR.words(L).pages.busyD)}</p>`, site));
        const r = await engine.confirm(t);
        const lang = r.subscriber && r.subscriber.language === 'en' ? 'en' : r.subscriber ? 'fr' : L;
        const P = NR.words(lang).pages, home = site + (lang === 'fr' ? '/fr' : '');
        if (r.state === 'confirmed') {
          if (r.welcomeId) { try { await engine.deliverNow(r.welcomeId); } catch (e) { deps.log.error('[newsletter] welcome failed', e && (e.code || e.name)); } }
          deps.log.info('[newsletter] confirmed');
          return sendPage(res, 200, NR.page(lang, P.confirmedT, `<p>${esc(P.confirmedD)}</p>`, home));
        }
        if (r.state === 'already') return sendPage(res, 200, NR.page(lang, P.alreadyT, `<p>${esc(P.alreadyD)}</p>`, home));
        return sendPage(res, 400, NR.page(lang, P.invalidT, `<p>${esc(P.invalidD)}</p>`, home));
      }

      if (action === 'prefs') {
        const body = req.method === 'POST' ? await readForm(req) : null;
        const t = body ? body.t : url.searchParams.get('t');
        const s = await engine.byToken(t);
        const lang = s && s.language === 'en' ? 'en' : 'fr';
        const P = NR.words(lang).pages, home = site + (lang === 'fr' ? '/fr' : '');
        if (!s || s.status !== 'SUBSCRIBED') return sendPage(res, 400, NR.page(lang, P.invalidT, `<p>${esc(P.invalidD)}</p>`, home));
        if (body) {
          if (await limited()) return sendPage(res, 429, NR.page(lang, P.busyT, `<p>${esc(P.busyD)}</p>`, home));
          if (body.do === 'unsubscribe') { await engine.unsubscribe(t, 'user'); return sendPage(res, 200, NR.page(lang, P.unsubT, `<p>${esc(P.unsubD)}</p>`, home)); }
          const saved = await engine.savePreferences(t, { frequency: body.frequency, language: body.language });
          const L2 = saved && saved.language === 'en' ? 'en' : 'fr', P2 = NR.words(L2).pages;
          return sendPage(res, 200, NR.page(L2, P2.savedT, `<p>${esc(P2.savedD)}</p>` + NR.preferencesForm(L2, { email: saved.email, frequency: saved.frequency, language: saved.language, token: t, action: '/api/newsletter?a=prefs' }), site + (L2 === 'fr' ? '/fr' : '')));
        }
        return sendPage(res, 200, NR.page(lang, P.prefsT, NR.preferencesForm(lang, { email: s.email, frequency: s.frequency, language: s.language, token: t, action: '/api/newsletter?a=prefs' }), home));
      }
      return send(res, 404, { status: 'error', error: 'not_found' });
    } catch (e) {
      deps.log.error('[newsletter] action failed', action, e && (e.code || e.message));
      return sendPage(res, 500, NR.page('fr', NR.WORDS.fr.pages.busyT, `<p>${esc(NR.WORDS.fr.pages.busyD)}</p>`, site));
    }
  };
}

export function createHealthHandler(deps = defaultDeps()) {
  return async function handler(req, res) {
    const cfg = deps.config();
    let database = cfg.databaseUrl ? 'configured' : 'not_configured';
    if (cfg.databaseUrl) { try { await deps.repo(cfg).ping(); database = 'ok'; } catch { database = 'unreachable'; } }
    const out = { status: 'ok', database, email: cfg.emailProvider, reports: cfg.reportsEnabled ? 'on' : 'off', turnstile: cfg.turnstileSecret ? 'on' : 'off' };
    // ?mail=verify logs in to the mail server (nothing is sent), a few times per window at most.
    if (/[?&]mail=verify\b/.test(req.url || '')) {
      const n = await memoryStore.hit('health:mail', 10 * 60 * 1000);
      if (n > 6) out.mail = 'rate_limited';
      else { const v = await deps.mailer(cfg).verify(); out.mail = v.ok ? 'ok' : v.reason || 'failed'; }
    }
    send(res, database === 'unreachable' ? 503 : 200, out);
  };
}

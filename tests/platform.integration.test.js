// Platform features against a real PostgreSQL (TEST_DATABASE_URL; skipped otherwise): where requests come from, the
// newsletter from subscription to click, the journal of emails, the traceability of PDF documents, the Season Planner
// statistics, the timeline and score of each person, erasure, and the admin routes that show all of it.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import postgres from 'postgres';
import { migrate } from '../lib/migrations.js';
import { createRepository, createPostgresRateStore, createEmailJournal } from '../lib/db.js';
import { createNewsletter, linkSignature } from '../lib/newsletter/engine.js';
import { createFormHandler, createNewsletterHandler, createUnsubscribeHandler } from '../lib/handlers.js';
import { createEventHandler, createCronHandler } from '../lib/jobs.js';
import { createAdminHandler } from '../lib/admin/handler.js';
import { createMailer } from '../lib/email.js';
import { getConfig } from '../lib/config.js';
import { createMemoryRateStore } from '../lib/security.js';

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && 'TEST_DATABASE_URL not set' };
const SITE = 'https://agro.example.test';
let sql, lock, repo;
const outbox = [];
let failMail = null; // when set, the fake mail server refuses messages to that address
let now = new Date('2026-12-15T05:30:00Z'); // 06:30 in Douala, a Tuesday

const ARTICLES = [
  { slug: 'article-of-today', date: '2026-12-15' },
  { slug: 'article-of-yesterday', date: '2026-12-14' },
  { slug: 'article-of-friday', date: '2026-12-11' },
  { slug: 'article-of-next-week', date: '2026-12-22' }
].map((a) => ({ ...a, rubric: { en: 'The numbers', fr: 'Les chiffres' }, title: { en: 'Title ' + a.slug, fr: 'Titre ' + a.slug }, summary: { en: 'Summary ' + a.slug, fr: 'Résumé ' + a.slug }, lead: { en: 'Lead', fr: 'Chapeau' }, topics: [] }));
const insights = ({ today }) => ARTICLES.filter((a) => a.date <= today).sort((a, b) => (a.date < b.date ? 1 : -1));

const env = { DATABASE_URL: url, SITE_URL: SITE, EMAIL_PROVIDER: 'console', RATE_LIMIT_SALT: 'test', NEWSLETTER_SIGNING_SECRET: 'sign-test', NEWSLETTER_CHECK_LIVE: 'false' };
const cfg = () => getConfig(env);
const quiet = { info() {}, error: (...a) => (process.env.DEBUG_TESTS ? console.error(...a) : null) };
// A real mailer (console provider) with its journal, behind a fake mail server that can refuse an address.
function mailer() {
  const journal = createEmailJournal(sql);
  const real = createMailer(cfg(), fetch, quiet, journal);
  return { ...real, async send(m) {
    if (failMail && m.to.includes(failMail)) {
      const meta = m.meta || {};
      await journal({ category: meta.category || 'other', to: m.to.join(', '), subject: m.subject, entityType: meta.entityType || null, entityId: meta.entityId || null, contactId: null,
        provider: 'smtp', status: 'FAILED', error: 'smtp_550', messageId: null, attachments: 0, bytes: 0 });
      return { ok: false, reason: 'smtp_550' };
    }
    outbox.push(m); return real.send(m);
  } };
}
const engine = () => createNewsletter({ sql, cfg: cfg(), mailer: mailer(), log: quiet, clock: () => now, insights });
const rate = createMemoryRateStore();
const formDeps = () => ({ config: cfg, repo: () => repo, rateStore: () => rate, mailer: () => mailer(), newsletter: () => ({ add: async () => ({ ok: true, skipped: true }) }),
  engine: () => engine(), fetch: async () => ({ json: async () => ({ success: true }) }), log: quiet });

function call(handler, { method = 'POST', path = '/api/x', body, form, headers = {}, ip = '10.9.0.1' } = {}) {
  const payload = form ? new URLSearchParams(form).toString() : body === undefined ? '' : JSON.stringify(body);
  const req = Readable.from(payload ? [Buffer.from(payload)] : []);
  req.method = method; req.url = path;
  req.headers = { 'x-forwarded-for': ip, 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0', ...(payload ? { 'content-type': form ? 'application/x-www-form-urlencoded' : 'application/json', 'content-length': String(Buffer.byteLength(payload)) } : {}), ...headers };
  return new Promise((resolve) => {
    const res = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
      end(b) { const text = Buffer.isBuffer(b) ? b : String(b || ''); let json = null; try { json = JSON.parse(text); } catch {} resolve({ status: this.statusCode, headers: this.headers, json, text: String(text), raw: b }); } };
    handler(req, res);
  });
}
const lastTo = (addr) => [...outbox].reverse().find((m) => m.to.includes(addr));

before(async () => {
  if (!url) return;
  lock = postgres(url, { max: 1, onnotice: () => {} });
  await lock`select pg_advisory_lock(20261211)`;
  sql = postgres(url, { max: 4, onnotice: () => {} });
  await sql.unsafe('drop schema public cascade; create schema public;');
  await migrate(sql);
  repo = createRepository(sql);
});
after(async () => {
  if (sql) await sql.end();
  if (lock) { await lock`select pg_advisory_unlock(20261211)`; await lock.end(); }
});

test('forms keep where they come from; the person takes the country seen by the network', opts, async () => {
  const h = createFormHandler('quote', formDeps());
  const r = await call(h, { body: { offer: 'EXPERT', name: 'Amina Bello', email: 'amina@coop.example', country: 'NG', profile: 'COOPERATIVE', message: 'A quote for two hectares of tomato near Kano, please.', consent: true, elapsedMs: 9000,
    ctx: { page: '/offers', landing: '/insights/what-dangotes-fertiliser-plan-means-for-one-hectare', ref: 'https://www.linkedin.com/', utm_source: 'linkedin', utm_campaign: 'dangote' } },
    headers: { 'x-vercel-ip-country': 'NG', 'x-vercel-ip-country-region': 'KN', 'x-vercel-ip-city': 'Kano', 'user-agent': 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile Chrome/131.0' } });
  assert.equal(r.status, 200);
  const [q] = await sql`select q.contact_id, rc.* from quote_requests q join request_contexts rc on rc.id = q.context_id`;
  assert.equal(q.geo_country, 'NG'); assert.equal(q.geo_city, 'Kano'); assert.equal(q.device, 'mobile'); assert.equal(q.os, 'Android');
  assert.equal(q.landing_path, '/insights/what-dangotes-fertiliser-plan-means-for-one-hectare'); assert.equal(q.referrer_host, 'linkedin.com'); assert.equal(q.utm_campaign, 'dangote');
  const [c] = await sql`select geo_country, geo_city from contacts where id = ${q.contact_id}`;
  assert.deepEqual({ ...c }, { geo_country: 'NG', geo_city: 'Kano' });
  const [i] = await sql`select geo_country from admin_inbox where kind = 'quote'`;
  assert.equal(i.geo_country, 'NG');
  const [e] = await sql`select category, status, contact_id from email_messages where category = 'form_notification'`;
  assert.equal(e.status, 'SENT'); assert.equal(e.contact_id, null); // team notifications stay off personal timelines
});

test('newsletter: subscription, confirmation link, welcome with the latest articles, journal', opts, async () => {
  outbox.length = 0;
  const h = createNewsletterHandler(formDeps());
  const r = await call(h, { path: '/api/newsletter', body: { email: 'Franck@Djalumo.example', language: 'fr', consent: true, elapsedMs: 5000 }, headers: { 'x-vercel-ip-country': 'KE', 'x-vercel-ip-city': 'Mombasa' } });
  assert.deepEqual(r.json, { status: 'pending' });
  const mail = lastTo('franck@djalumo.example');
  assert.equal(mail.subject, 'Confirmez votre inscription à Djalumo Agro');
  const link = mail.text.match(/https:\/\/agro\.example\.test\/api\/newsletter\?a=confirm&l=fr&t=([A-Za-z0-9_-]{43})/);
  assert.ok(link, 'confirmation link in the email');
  let [s] = await sql`select status, confirmed_at, confirm_token_hash from newsletter_subscribers where email_normalized = 'franck@djalumo.example'`;
  assert.equal(s.status, 'PENDING'); assert.equal(s.confirmed_at, null); assert.ok(!s.confirm_token_hash.includes(link[1]));

  // Opening the link shows a button; mail scanners that open links never confirm.
  const page = await call(h, { method: 'GET', path: `/api/newsletter?a=confirm&l=fr&t=${link[1]}` });
  assert.equal(page.status, 200); assert.match(page.text, /<form method="post"/);
  [s] = await sql`select status from newsletter_subscribers where email_normalized = 'franck@djalumo.example'`;
  assert.equal(s.status, 'PENDING');
  const done = await call(h, { path: '/api/newsletter?a=confirm&l=fr', form: { t: link[1] } });
  assert.equal(done.status, 200); assert.match(done.text, /Votre inscription est confirmée/);
  [s] = await sql`select status, confirmed_at, welcome_sent_at, sends from newsletter_subscribers where email_normalized = 'franck@djalumo.example'`;
  assert.equal(s.status, 'SUBSCRIBED'); assert.ok(s.confirmed_at); assert.ok(s.welcome_sent_at); assert.equal(s.sends, 1);
  const welcome = lastTo('franck@djalumo.example');
  assert.equal(welcome.subject, 'Bienvenue dans la lettre de Djalumo Agro');
  assert.match(welcome.html, /Titre article-of-today/); assert.doesNotMatch(welcome.html, /article-of-next-week/);
  assert.match(welcome.headers['List-Unsubscribe'], /api\/unsubscribe\?token=/);
  const journal = await sql`select category, status from email_messages where to_email = 'franck@djalumo.example' order by created_at`;
  assert.deepEqual(journal.map((x) => x.category), ['newsletter_confirm', 'newsletter_welcome']);
  assert.ok(journal.every((x) => x.status === 'SENT'));
  const [ctx] = await sql`select rc.geo_country, rc.geo_city from newsletter_subscribers s join request_contexts rc on rc.id = s.context_id where s.email_normalized = 'franck@djalumo.example'`;
  assert.deepEqual({ ...ctx }, { geo_country: 'KE', geo_city: 'Mombasa' });
});

test('newsletter: the daily edition goes once, to confirmed readers only, and never repeats the welcome', opts, async () => {
  // Three more readers: one confirmed long ago (welcome sent), one weekly, one never confirmed.
  for (const [email, freq, status] of [['old@reader.example', 'daily', 'SUBSCRIBED'], ['weekly@reader.example', 'weekly', 'SUBSCRIBED'], ['pending@reader.example', 'daily', 'PENDING']]) {
    await sql`insert into newsletter_subscribers (email, email_normalized, status, language, frequency, consent, consent_text, consent_at, confirmed_at, welcome_sent_at, unsubscribe_token, confirm_sent_at)
              values (${email}, ${email}, ${status}, 'en', ${freq}, true, 'ok', now() - interval '10 days', ${status === 'SUBSCRIBED' ? sql`now() - interval '10 days'` : null},
                      ${status === 'SUBSCRIBED' ? sql`now() - interval '9 days'` : null}, ${'tok-' + email.replace(/\W/g, '') + '-0123456789'}, now() - interval '3 days')`;
  }
  outbox.length = 0;
  const nl = engine();
  now = new Date('2026-12-15T04:30:00Z'); // 05:30 in Douala: too early for the edition
  let out = await nl.run();
  assert.equal(out.planned.daily, null);
  assert.equal(out.planned.reminders, 1); // the unconfirmed reader is reminded once
  assert.match(lastTo('pending@reader.example').subject, /Reminder: confirm/);
  now = new Date('2026-12-15T05:30:00Z');
  out = await nl.run();
  assert.equal(out.planned.daily.recipients, 1); // old@reader only: Franck has just received the article in his welcome
  assert.deepEqual(out.planned.daily.articles, ['article-of-today']); // first edition: today only
  assert.equal(out.sent.sent, 1);
  const ed = lastTo('old@reader.example');
  assert.equal(ed.subject, 'Title article-of-today');
  assert.match(ed.html, /Tuesday\u00a015\u00a0December\u00a02026 · Morning\u00a0edition · No\.\u00a0\d+/);
  assert.match(ed.html, /a=view&amp;d=[0-9a-f-]{36}&amp;s=/); // view in the browser
  // A second run the same day sends nothing more.
  out = await nl.run();
  assert.equal(out.planned.daily, null); assert.equal(out.sent.sent, 0);
  const [issue] = await sql`select number, status, recipients, sent from newsletter_issues where kind = 'daily'`;
  assert.deepEqual({ ...issue }, { number: issue.number, status: 'SENT', recipients: 1, sent: 1 });
  // Next morning, nothing new published: no edition.
  now = new Date('2026-12-16T06:00:00Z');
  out = await nl.run();
  assert.equal(out.planned.daily, null);
});

test('newsletter: tracked links count real clicks and open the site with campaign tags', opts, async () => {
  const h = createNewsletterHandler(formDeps());
  const [d] = await sql`select d.id from newsletter_deliveries d join newsletter_issues i on i.id = d.issue_id where d.email = 'old@reader.example'`;
  await sql`update newsletter_deliveries set sent_at = now() - interval '1 hour' where id = ${d.id}`;
  const path = '/insights/article-of-today';
  const sig = linkSignature('sign-test', d.id, path);
  const go = await call(h, { method: 'GET', path: `/api/newsletter?a=go&d=${d.id}&p=${encodeURIComponent(path)}&s=${sig}`, headers: { 'x-vercel-ip-country': 'CM' } });
  assert.equal(go.status, 302);
  assert.match(go.headers.location, /^https:\/\/agro\.example\.test\/insights\/article-of-today\?utm_source=newsletter&utm_medium=email&utm_campaign=edition-\d+$/);
  const bent = await call(h, { method: 'GET', path: `/api/newsletter?a=go&d=${d.id}&p=${encodeURIComponent('/admin')}&s=${sig}` });
  assert.equal(bent.headers.location, SITE + '/'); // a signature only opens its own page
  const bot = await call(h, { method: 'GET', path: `/api/newsletter?a=go&d=${d.id}&p=${encodeURIComponent(path)}&s=${sig}`, headers: { 'user-agent': 'Mozilla/5.0 (compatible; bingbot/2.0)' } });
  assert.equal(bot.status, 302);
  const [c] = await sql`select d.clicks, s.clicks as sub_clicks, i.clicks as issue_clicks, (select geo_country from newsletter_clicks limit 1) as country
                        from newsletter_deliveries d join newsletter_subscribers s on s.id = d.subscriber_id join newsletter_issues i on i.id = d.issue_id where d.id = ${d.id}`;
  assert.deepEqual({ ...c }, { clicks: 1, sub_clicks: 1, issue_clicks: 1, country: 'CM' });
});

test('newsletter: preferences, weekly edition on Friday, unsubscribe', opts, async () => {
  const h = createNewsletterHandler(formDeps());
  const [{ unsubscribe_token: t }] = await sql`select unsubscribe_token from newsletter_subscribers where email_normalized = 'franck@djalumo.example'`;
  const page = await call(h, { method: 'GET', path: `/api/newsletter?a=prefs&t=${t}` });
  assert.match(page.text, /Votre lettre/);
  const saved = await call(h, { path: '/api/newsletter?a=prefs', form: { t, do: 'save', frequency: 'weekly', language: 'fr' } });
  assert.match(saved.text, /C’est enregistré/);
  await sql`update newsletter_deliveries set sent_at = now() - interval '3 days' where kind = 'welcome'`;
  outbox.length = 0;
  now = new Date('2026-12-18T05:20:00Z'); // Friday 06:20 in Douala
  const out = await engine().run();
  assert.equal(out.planned.weekly.recipients, 2); // weekly@reader and Franck
  assert.deepEqual(out.planned.weekly.articles, ['article-of-today', 'article-of-yesterday']); // the seven days that end today
  assert.match(lastTo('franck@djalumo.example').subject, /La semaine de Djalumo Agro, 18 décembre 2026/);
  const bye = await call(createUnsubscribeHandler(formDeps()), { method: 'POST', path: `/api/unsubscribe?token=${t}` });
  assert.match(bye.text, /Vous êtes désinscrit/);
  const [s] = await sql`select status, unsubscribe_reason from newsletter_subscribers where email_normalized = 'franck@djalumo.example'`;
  assert.deepEqual({ ...s }, { status: 'UNSUBSCRIBED', unsubscribe_reason: 'user' });
});

test('newsletter: a refused address is tried three times, then set aside after repeated failures', opts, async () => {
  await sql`update newsletter_subscribers set failures = 2 where email_normalized = 'old@reader.example'`;
  failMail = 'old@reader.example';
  const nl = engine();
  const issue = await nl.manualIssue({ slugs: ['article-of-yesterday'], audience: 'daily' }, null);
  assert.equal(issue.recipients, 1);
  for (let i = 0; i < 3; i++) {
    await sql`update newsletter_deliveries set not_before = now() where status = 'QUEUED'`;
    await nl.drain();
  }
  failMail = null;
  const [d] = await sql`select status, attempts, last_error from newsletter_deliveries where issue_id = ${issue.id}`;
  assert.deepEqual({ ...d }, { status: 'FAILED', attempts: 3, last_error: 'smtp_550' });
  const [s] = await sql`select status, unsubscribe_reason from newsletter_subscribers where email_normalized = 'old@reader.example'`;
  assert.deepEqual({ ...s }, { status: 'UNSUBSCRIBED', unsubscribe_reason: 'bounce' });
  const failed = await sql`select count(*)::int as n from email_messages where status = 'FAILED' and to_email = 'old@reader.example'`;
  assert.equal(failed[0].n, 3);
});

test('documents: each PDF recorded, the delivered copy kept byte for byte, every download traced', opts, async () => {
  const q = { ref: 'DJ-2612-TEST', name: 'Amina Bello', email: 'amina@coop.example', phone: null, profile: 'COOPERATIVE', place: 'Kano', lang: 'en', ui: 'en', input: { crop: 'tomato', mode: 'crop', area: 1 } };
  await repo.insertReportRequest(q, { crop: 'tomato' });
  await sql`update report_requests set status = 'SENT' where ref = ${q.ref}`;
  const review = await repo.recordDocument({ ref: q.ref, purpose: 'review', lang: 'en', fileName: 'Djalumo Agro Tomato DJ-2612-TEST.pdf', pages: 9, buffer: Buffer.from('%PDF-review') });
  const pdf = Buffer.from('%PDF-1.7 delivered copy');
  const delivered = await repo.recordDocument({ ref: q.ref, purpose: 'delivery', lang: 'en', fileName: 'Djalumo Agro Tomato DJ-2612-TEST.pdf', pages: 9, buffer: pdf, keep: true });
  await repo.documentEvent({ ref: q.ref, documentId: delivered.id, event: 'emailed', detail: { to: 'requester' } });
  const ctx = await repo.insertContext({ channel: 'web', geo_country: 'NG', device: 'mobile' });
  await repo.documentEvent({ ref: q.ref, documentId: delivered.id, event: 'downloaded', contextId: ctx });
  const kept = await repo.deliveredDocument(q.ref);
  assert.equal(Buffer.from(kept.content).toString(), pdf.toString());
  const [r] = await sql`select downloads, last_download_at, delivered_document_id from report_requests where ref = ${q.ref}`;
  assert.equal(r.downloads, 1); assert.ok(r.last_download_at); assert.equal(r.delivered_document_id, delivered.id);
  const [rv] = await sql`select content is null as no_copy, sha256 from documents where id = ${review.id}`;
  assert.equal(rv.no_copy, true); assert.equal(rv.sha256.length, 64);
  const events = await sql`select event from document_events where report_id = (select id from report_requests where ref = ${q.ref}) order by id`;
  assert.deepEqual(events.map((e) => e.event), ['generated', 'generated', 'emailed', 'downloaded']);
});

test('season planner: anonymous runs with the country seen by the network; robots ignored', opts, async () => {
  const h = createEventHandler({ config: cfg, repo: () => repo, rateStore: () => createPostgresRateStore(sql), log: quiet });
  const plan = { crop: 'tomato', mode: 'crop', area: 1, currency: 'XAF', water: 'pump', system: 'open', land: 'rent', market: 'local', start: '2027-01-04' };
  const r = await call(h, { path: '/api/event', body: { type: 'planner', session: 'sess-123456', state: 'ok', uiLanguage: 'fr', plan }, headers: { 'x-vercel-ip-country': 'CM' } });
  assert.equal(r.status, 204);
  await call(h, { path: '/api/event', body: { type: 'planner', plan }, headers: { 'user-agent': 'Googlebot/2.1' } });
  const bad = await call(h, { path: '/api/event', body: { type: 'planner', plan: { ...plan, crop: 'DROP TABLE' } } });
  assert.equal(bad.status, 422);
  const rows = await sql`select crop, area_ha::float as area, start_month::text, geo_country, ui_lang, session_hash from planner_runs`;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].start_month, '2027-01-01'); assert.equal(rows[0].geo_country, 'CM'); assert.equal(rows[0].area, 1);
  assert.notEqual(rows[0].session_hash, 'sess-123456');
});

test('cron: refuses without the secret when one is set; runs and is idempotent otherwise', opts, async () => {
  const deps = { config: () => getConfig({ ...env, CRON_SECRET: 'cron-test' }), sql: () => sql, newsletter: () => engine(), log: quiet };
  assert.equal((await call(createCronHandler(deps), { method: 'GET', path: '/api/cron' })).status, 401);
  const ok = await call(createCronHandler(deps), { method: 'GET', path: '/api/cron', headers: { authorization: 'Bearer cron-test' } });
  assert.equal(ok.status, 200); assert.equal(ok.json.status, 'ok');
  const open = { ...deps, config: cfg };
  await sql`delete from rate_limits`;
  assert.equal((await call(createCronHandler(open), { method: 'GET', path: '/api/cron' })).status, 200);
  assert.equal((await call(createCronHandler(open), { method: 'GET', path: '/api/cron' })).status, 429); // one open run a minute
});

test('admin: newsletter, documents, emails, planner, timeline and score of a person', opts, async () => {
  const mails = [];
  const handler = createAdminHandler({ config: cfg, sql: () => sql, mailer: () => ({ send: async (m) => { mails.push(m); return { ok: true }; } }), newsletter: () => engine(), log: quiet });
  const adm = (opt) => call(handler, { ...opt, path: '/api/admin' + (opt.query ? '?' + opt.query : ''), headers: { ...(opt.cookie ? { cookie: `__Host-dj_admin=${opt.cookie}` } : {}), ...(opt.method === 'POST' ? { 'x-dj-admin': '1', origin: SITE } : {}) } });
  await sql`delete from rate_limits`;
  await adm({ method: 'POST', body: { action: 'login_request', email: 'franck.djandja@djalumo.com' } });
  const token = mails.at(-1).text.match(/#t=([A-Za-z0-9_-]{43})/)[1];
  const v = await adm({ method: 'POST', body: { action: 'verify', token } });
  const cookie = v.headers['set-cookie'].match(/__Host-dj_admin=([^;]+)/)[1];
  const get = (query) => adm({ method: 'GET', query, cookie });

  const ov = await get('r=overview');
  assert.equal(ov.status, 200);
  assert.ok(ov.json.counts.newsletter_sent30 >= 4); assert.equal(ov.json.counts.planner30, 1); assert.equal(ov.json.counts.documents_total, 2);
  assert.ok(ov.json.countries.some((c) => c.country === 'NG'));
  const nl = await get('r=newsletter_overview');
  assert.equal(nl.json.stats.bounced, 1); assert.ok(nl.json.issues.length >= 3);
  const daily = nl.json.issues.find((i) => i.kind === 'daily');
  const issue = await get('r=issue&id=' + daily.id);
  assert.equal(issue.json.deliveries.length, 1); assert.equal(issue.json.paths[0].clicks, 1);
  const prev = await get(`r=issue_preview&id=${daily.id}&lang=fr`);
  assert.match(prev.json.html, /Édition\u00a0du\u00a0matin/);
  const arts = await get('r=articles');
  assert.equal(arts.json.articles.find((a) => a.slug === 'article-of-today').lastSent, '2026-12-18'); // last in the weekly edition

  const docs = await get('r=documents');
  const kept = docs.json.rows.find((d) => d.kept);
  const file = await get('r=document_file&id=' + kept.id);
  assert.equal(file.headers['content-type'], 'application/pdf'); assert.equal(String(file.raw), '%PDF-1.7 delivered copy');
  const [ev] = await sql`select event, actor_id from document_events where event = 'admin_download'`;
  assert.ok(ev.actor_id);

  const em = await get('r=emails&category=newsletter_issue');
  assert.ok(em.json.total >= 3);
  const pl = await get('r=planner&days=30');
  assert.equal(pl.json.totals.runs, 1); assert.equal(pl.json.crops[0].key, 'tomato');

  const [amina] = await sql`select id from contacts where email_normalized = 'amina@coop.example'`;
  const person = await get('r=contact&id=' + amina.id);
  assert.ok(person.json.timeline.some((t) => t.type === 'submission' && t.subtype === 'quote'));
  assert.ok(person.json.timeline.some((t) => t.type === 'document' && t.subtype === 'downloaded'));
  assert.ok(person.json.engagement.score >= 50); assert.equal(person.json.contact.level, 'hot');
  assert.equal(person.json.places[0].geo_country, 'NG');
  const item = await get("r=item&kind=report&id=" + (await sql`select id from report_requests limit 1`)[0].id);
  assert.equal(item.json.item.documents.length, 2); assert.deepEqual(item.json.item.events.map((e) => e.event), ['generated', 'generated', 'emailed', 'downloaded', 'admin_download']);

  const csv = await get('r=export&what=planner');
  assert.match(csv.text, /tomato/);
});

test('erasure reaches the new tables: emails, deliveries, stored PDFs, places', opts, async () => {
  const [amina] = await sql`select id from contacts where email_normalized = 'amina@coop.example'`;
  const [r] = await sql`select erase_contact(${amina.id}) as done`;
  assert.equal(r.done, true);
  const [doc] = await sql`select count(*)::int as n from documents where content is not null`;
  assert.equal(doc.n, 0);
  const left = await sql`select count(*)::int as n from email_messages where to_email = 'amina@coop.example'`;
  assert.equal(left[0].n, 0);
  const [ctx] = await sql`select geo_city, geo_country from request_contexts rc join quote_requests q on q.context_id = rc.id where q.contact_id = ${amina.id}`;
  assert.equal(ctx.geo_city, null); assert.equal(ctx.geo_country, 'NG'); // the country stays for statistics, the city goes
});

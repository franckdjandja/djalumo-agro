// The newsletter, from subscription to delivery.
//
//   subscribe   -> the address is stored PENDING and a confirmation email leaves at once (double opt-in)
//   confirm     -> SUBSCRIBED; a welcome email with the latest articles leaves at once
//   plan        -> each morning (Cameroon time) an edition is made of the articles published that day; on Friday a
//                  weekly edition for those who chose it; welcomes and one reminder are queued as needed
//   drain       -> queued emails are sent in batches; a failed email is tried again later, three times at most
//
// Every step is idempotent: an edition exists once per day and kind, a subscriber receives an edition once, a run can
// be repeated or interrupted without sending anything twice. Each email is claimed for ten minutes before it is sent,
// so two runs at the same time never send the same message.
import crypto from 'node:crypto';
import { loadInsights, doualaDate, doualaHour, doualaWeekday, articlePath, articleImage, articleUrl } from '../insights.js';
import { CONSENT_TEXT } from '../db.js';
import { confirmMessage, welcomeMessage, editionMessage, editionSubjects } from './render.js';

export const MAX_ATTEMPTS = 3;
export const BOUNCE_LIMIT = 3;           // consecutive failed emails before an address is set aside
export const CONFIRM_DAYS = 30;          // a confirmation link works for 30 days
export const RESEND_GAP_SEC = 120;       // a second subscription request within two minutes sends nothing more
const PRIORITY = { confirm: 0, reminder: 1, welcome: 2, issue: 3 };

const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const newToken = () => crypto.randomBytes(32).toString('base64url');
const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

/** Signature of a tracked link: the delivery and the page it opens, so that a link cannot be bent elsewhere. */
export const linkSignature = (secret, deliveryId, path) => crypto.createHmac('sha256', secret).update(deliveryId + '|' + path).digest('base64url').slice(0, 22);
export function checkLink(secret, deliveryId, path, sig) {
  if (!secret || !/^[0-9a-f-]{36}$/.test(String(deliveryId)) || typeof sig !== 'string' || !/^\/[^/\\]/.test(String(path)) && path !== '/') return false;
  const want = Buffer.from(linkSignature(secret, deliveryId, path)), got = Buffer.from(sig);
  return want.length === got.length && crypto.timingSafeEqual(want, got);
}

/** The articles of an edition as they were sent: kept in the edition itself, so later edits change nothing. */
export const snapshot = (a, site) => ({ slug: a.slug, date: a.date, rubric: a.rubric, title: a.title, summary: a.summary, lead: a.lead, excerpt: a.excerpt, minutes: a.minutes, image: articleImage(site, a.slug) });

export function createNewsletter({ sql, cfg, mailer, fetchImpl = fetch, log = console, clock = () => new Date(), insights = (opts) => loadInsights(opts) }) {
  const site = cfg.siteUrl;
  const links = (s, deliveryId) => ({
    site,
    prefs: `${site}/api/newsletter?a=prefs&t=${encodeURIComponent(s.unsubscribe_token)}`,
    unsubscribe: `${site}/api/unsubscribe?token=${encodeURIComponent(s.unsubscribe_token)}`,
    view: deliveryId && cfg.newsletterSecret ? `${site}/api/newsletter?a=view&d=${deliveryId}&s=${linkSignature(cfg.newsletterSecret, deliveryId, '/view')}` : null
  });
  const tracked = (deliveryId, path) => (cfg.newsletterSecret
    ? `${site}/api/newsletter?a=go&d=${deliveryId}&p=${encodeURIComponent(path)}&s=${linkSignature(cfg.newsletterSecret, deliveryId, path)}`
    : `${site}${path}`);

  /** True unless the site answers 404 for the article: an article is never announced before its page is online. */
  async function live(slug) {
    if (!cfg.newsletterCheckLive) return true;
    try {
      const r = await fetchImpl(articleUrl(site, slug, 'en'), { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(6000) });
      return r.status !== 404 && r.status !== 410;
    } catch { return true; }
  }

  // Subscription ------------------------------------------------------------------------------------------------
  /** Stores the request and queues the confirmation email. state: 'pending', 'duplicate' or 'throttled'. */
  async function subscribe(d, { contextId = null, sourcePage = null } = {}) {
    const consentText = CONSENT_TEXT.newsletter[d.language] || CONSENT_TEXT.newsletter.en;
    const frequency = d.frequency === 'weekly' ? 'weekly' : 'daily';
    return sql.begin(async (tx) => {
      const [s] = await tx`select id, status, confirm_sent_at from newsletter_subscribers where email_normalized = ${d.email} for update`;
      let id;
      if (s && s.status === 'SUBSCRIBED') {
        if (contextId) await tx`update newsletter_subscribers set context_id = coalesce(context_id, ${contextId}) where id = ${s.id}`;
        return { state: 'duplicate', id: s.id };
      }
      if (s && s.status === 'PENDING') {
        if (s.confirm_sent_at && Date.now() - new Date(s.confirm_sent_at).getTime() < RESEND_GAP_SEC * 1000) return { state: 'throttled', id: s.id };
        await tx`update newsletter_subscribers set language = ${d.language}, frequency = ${frequency}, context_id = coalesce(${contextId}, context_id),
                 consent_at = now(), consent_text = ${consentText}, confirm_sent_at = now() where id = ${s.id}`;
        id = s.id;
      } else if (s) {
        await tx`update newsletter_subscribers set status = 'PENDING', language = ${d.language}, frequency = ${frequency}, consent = true,
                 consent_text = ${consentText}, consent_at = now(), unsubscribed_at = null, unsubscribe_reason = null, confirmed_at = null,
                 confirm_sent_at = now(), confirm_reminders = 0, failures = 0, unsubscribe_token = ${newToken()},
                 context_id = coalesce(${contextId}, context_id), source_page = coalesce(${sourcePage}, source_page) where id = ${s.id}`;
        id = s.id;
      } else {
        const [row] = await tx`
          insert into newsletter_subscribers (email, email_normalized, status, language, frequency, consent, consent_text, consent_at,
                                              unsubscribe_token, confirm_sent_at, context_id, source_page)
          values (${d.email}, ${d.email}, 'PENDING', ${d.language}, ${frequency}, true, ${consentText}, now(), ${newToken()}, now(), ${contextId}, ${sourcePage})
          on conflict (email_normalized) do nothing returning id`;
        if (!row) return { state: 'duplicate' };
        id = row.id;
      }
      const [q] = await tx`insert into newsletter_deliveries (kind, subscriber_id, email, language) values ('confirm', ${id}, ${d.email}, ${d.language}) returning id`;
      return { state: 'pending', id, deliveryId: q.id };
    });
  }

  /** Confirms an address from the link of the confirmation email. */
  async function confirm(token) {
    if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) return { state: 'invalid' };
    const h = sha(token);
    const [s] = await sql`update newsletter_subscribers set status = 'SUBSCRIBED', confirmed_at = now()
                          where confirm_token_hash = ${h} and status = 'PENDING' and confirm_sent_at > now() - make_interval(days => ${CONFIRM_DAYS})
                          returning id, email, language, frequency`;
    if (s) {
      const [w] = await sql`insert into newsletter_deliveries (kind, subscriber_id, email, language) values ('welcome', ${s.id}, ${s.email}, ${s.language})
                            on conflict (subscriber_id) where kind = 'welcome' do nothing returning id`;
      return { state: 'confirmed', subscriber: s, welcomeId: w ? w.id : null };
    }
    const [x] = await sql`select id, email, language, status from newsletter_subscribers where confirm_token_hash = ${h}`;
    return x && x.status === 'SUBSCRIBED' ? { state: 'already', subscriber: x } : { state: 'invalid', subscriber: x || null };
  }

  const byToken = async (token) => {
    if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
    const [s] = await sql`select id, email, language, frequency, status from newsletter_subscribers where unsubscribe_token = ${token}`;
    return s || null;
  };
  async function savePreferences(token, { frequency, language }) {
    const [s] = await sql`update newsletter_subscribers set frequency = ${frequency === 'weekly' ? 'weekly' : 'daily'}, language = ${language === 'fr' ? 'fr' : 'en'}
                          where unsubscribe_token = ${token} and status = 'SUBSCRIBED' returning id, email, language, frequency`;
    return s || null;
  }
  async function unsubscribe(token, reason = 'user') {
    const [s] = await sql`update newsletter_subscribers set status = 'UNSUBSCRIBED', unsubscribed_at = now(), unsubscribe_reason = ${reason}, confirm_token_hash = null
                          where unsubscribe_token = ${token} and status <> 'UNSUBSCRIBED' returning id, language`;
    if (s) await sql`update newsletter_deliveries set status = 'SKIPPED', last_error = 'unsubscribed' where subscriber_id = ${s.id} and status = 'QUEUED'`;
    return s || null;
  }

  /** A click on a tracked link: recorded unless it looks like a mail scanner (a robot, or within seconds of sending). */
  async function click(deliveryId, path, ctx = {}) {
    const [d] = await sql`select d.id, d.kind, d.sent_at, i.number from newsletter_deliveries d left join newsletter_issues i on i.id = d.issue_id where d.id = ${deliveryId}`;
    if (!d) return null;
    const scanner = ctx.device === 'bot' || (d.sent_at && Date.now() - new Date(d.sent_at).getTime() < 20000);
    if (!scanner) await sql`insert into newsletter_clicks (delivery_id, path, geo_country, device) values (${deliveryId}, ${path}, ${ctx.geo_country || null}, ${ctx.device || null})`;
    return { campaign: d.kind === 'issue' ? 'edition-' + d.number : d.kind, counted: !scanner };
  }

  // Composition ---------------------------------------------------------------------------------------------------
  async function compose(row) {
    const lang = row.sub_language === 'fr' ? 'fr' : 'en';
    const sub = { unsubscribe_token: row.unsubscribe_token };
    const unsubHeaders = { 'List-Unsubscribe': `<${links(sub).unsubscribe}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click', 'List-Id': 'Djalumo Agro <newsletter.agro.djalumo.com>' };
    const planner = tracked(row.id, lang === 'fr' ? '/fr/planner' : '/planner');
    const link = (a) => tracked(row.id, articlePath(a.slug, lang));
    if (row.kind === 'confirm' || row.kind === 'reminder') {
      const token = newToken();
      const [ok] = await sql`update newsletter_subscribers set confirm_token_hash = ${sha(token)}, confirm_sent_at = now(),
                             confirm_reminders = confirm_reminders + ${row.kind === 'reminder' ? 1 : 0}
                             where id = ${row.subscriber_id} and status = 'PENDING' returning id`;
      if (!ok) return null;
      return { category: row.kind === 'reminder' ? 'newsletter_reminder' : 'newsletter_confirm', lang, ...confirmMessage(lang, { site, confirmUrl: `${site}/api/newsletter?a=confirm&l=${lang}&t=${token}`, reminder: row.kind === 'reminder' }) };
    }
    if (row.sub_status !== 'SUBSCRIBED') return null;
    if (row.kind === 'welcome') {
      const today = doualaDate(clock());
      const list = [];
      for (const a of insights({ today })) { if (list.length >= 3) break; if (a.date < today || await live(a.slug)) list.push(snapshot(a, site)); }
      return { category: 'newsletter_welcome', lang, headers: unsubHeaders,
        ...welcomeMessage(lang, { frequency: row.frequency, since: row.consent_at, articles: list, link, plannerUrl: planner, links: links(sub, row.id) }) };
    }
    const issue = { kind: row.issue_kind, number: row.issue_number, edition_date: row.edition_date, articles: row.articles, subject_en: row.subject_en, subject_fr: row.subject_fr, intro_en: row.intro_en, intro_fr: row.intro_fr };
    return { category: 'newsletter_issue', lang, headers: unsubHeaders, ...editionMessage(lang, { issue, link, plannerUrl: planner, links: links(sub, row.id) }) };
  }

  const ROW = (where) => sql`
    select d.id, d.kind, d.issue_id, d.subscriber_id, d.attempts, s.email, s.status as sub_status, s.language as sub_language, s.frequency,
           s.unsubscribe_token, s.consent_at, s.contact_id, i.kind as issue_kind, i.number as issue_number, i.edition_date::text as edition_date, i.articles,
           i.subject_en, i.subject_fr, i.intro_en, i.intro_fr
    from newsletter_deliveries d join newsletter_subscribers s on s.id = d.subscriber_id left join newsletter_issues i on i.id = d.issue_id
    ${where}`;

  /** Sends one claimed email and records the outcome. */
  async function sendClaimed(row) {
    let msg = null, err = null;
    try { msg = await compose(row); } catch (e) { err = 'compose_' + (e && (e.code || e.name)); log.error('[newsletter] compose failed', row.kind, e && e.message); }
    if (!msg && !err) {
      await sql`update newsletter_deliveries set status = 'SKIPPED', last_error = 'not_applicable' where id = ${row.id}`;
      return 'skipped';
    }
    let r = { ok: false, reason: err };
    if (msg) {
      r = await mailer.send({ to: [row.email], from: cfg.newsletterFrom || undefined, subject: msg.subject, html: msg.html, text: msg.text, replyTo: cfg.contactEmail, headers: msg.headers,
        meta: { category: msg.category, entityType: 'newsletter_delivery', entityId: row.id, contactId: row.contact_id } });
    }
    if (r && r.ok) {
      await sql`update newsletter_deliveries set status = 'SENT', sent_at = now(), message_id = ${r.id ? String(r.id).slice(0, 300) : null}, language = ${msg.lang}, last_error = null where id = ${row.id}`;
      if (row.kind === 'welcome') await sql`update newsletter_subscribers set welcome_sent_at = now() where id = ${row.subscriber_id}`;
      return 'sent';
    }
    const reason = String((r && (r.reason || r.status)) || 'refused').slice(0, 300);
    if (r && r.skipped) {
      // No email provider: the message stays in the queue, untouched, until sending is possible.
      await sql`update newsletter_deliveries set attempts = greatest(attempts - 1, 0), not_before = now() + interval '30 minutes', last_error = ${reason} where id = ${row.id}`;
      return 'deferred';
    }
    if (row.attempts >= MAX_ATTEMPTS) {
      await sql`update newsletter_deliveries set status = 'FAILED', last_error = ${reason} where id = ${row.id}`;
      const [s] = await sql`select failures from newsletter_subscribers where id = ${row.subscriber_id}`;
      if (s && s.failures >= BOUNCE_LIMIT) {
        await sql`update newsletter_subscribers set status = 'UNSUBSCRIBED', unsubscribed_at = now(), unsubscribe_reason = 'bounce' where id = ${row.subscriber_id} and status = 'SUBSCRIBED'`;
        await sql`update newsletter_deliveries set status = 'SKIPPED', last_error = 'address_set_aside' where subscriber_id = ${row.subscriber_id} and status = 'QUEUED'`;
      }
      return 'failed';
    }
    await sql`update newsletter_deliveries set status = 'QUEUED', last_error = ${reason}, not_before = now() + make_interval(mins => ${20 * row.attempts}) where id = ${row.id}`;
    return 'retry';
  }

  /** Claims due emails (most urgent first) for ten minutes, so that no other run sends them meanwhile. */
  async function claim(limit, onlyId = null) {
    const ids = await sql`
      with c as (
        select id from newsletter_deliveries
        where status = 'QUEUED' and not_before <= now() ${onlyId ? sql`and id = ${onlyId}` : sql``}
        order by case kind when 'confirm' then 0 when 'reminder' then 1 when 'welcome' then 2 else 3 end, not_before
        limit ${limit} for update skip locked)
      update newsletter_deliveries d set attempts = d.attempts + 1, not_before = now() + interval '10 minutes'
      from c where d.id = c.id returning d.id`;
    if (!ids.length) return [];
    const rows = await ROW(sql`where d.id in ${sql(ids.map((x) => x.id))}`);
    const issues = [...new Set(rows.filter((r) => r.issue_id).map((r) => r.issue_id))];
    if (issues.length) await sql`update newsletter_issues set status = 'SENDING', started_at = coalesce(started_at, now()) where id in ${sql(issues)} and status = 'QUEUED'`;
    return rows.sort((a, b) => PRIORITY[a.kind] - PRIORITY[b.kind]);
  }

  async function closeIssues() {
    await sql`update newsletter_issues i set status = 'SENT', completed_at = now()
              where i.status in ('QUEUED', 'SENDING') and not exists (select 1 from newsletter_deliveries d where d.issue_id = i.id and d.status = 'QUEUED')`;
  }

  /** Sends one email now (confirmation or welcome right after the person's action). */
  async function deliverNow(deliveryId) {
    const [row] = await claim(1, deliveryId);
    if (!row) return 'not_due';
    const out = await sendClaimed(row);
    if (row.issue_id) await closeIssues();
    return out;
  }

  /** Sends what is due, within a time budget. */
  async function drain({ limit = cfg.newsletterBatch, deadline = Date.now() + 40000 } = {}) {
    const tally = { sent: 0, failed: 0, retry: 0, skipped: 0, deferred: 0 };
    const rows = await claim(limit);
    for (let i = 0; i < rows.length; i++) {
      if (Date.now() > deadline) {
        const rest = rows.slice(i).map((r) => r.id);
        await sql`update newsletter_deliveries set attempts = greatest(attempts - 1, 0), not_before = now() where id in ${sql(rest)}`;
        break;
      }
      tally[await sendClaimed(rows[i])] += 1;
    }
    await closeIssues();
    const [{ n }] = await sql`select count(*)::int as n from newsletter_deliveries where status = 'QUEUED'`;
    return { ...tally, remaining: n };
  }

  // Editions --------------------------------------------------------------------------------------------------------
  async function createIssue({ kind, editionDate, articles, subjects, intro = {}, audience, createdBy = null }) {
    return sql.begin(async (tx) => {
      const [issue] = await tx`
        insert into newsletter_issues (kind, edition_date, subject_en, subject_fr, intro_en, intro_fr, articles, created_by)
        values (${kind}, ${editionDate}, ${subjects.en}, ${subjects.fr}, ${intro.en || null}, ${intro.fr || null}, ${tx.json(articles)}, ${createdBy})
        on conflict do nothing returning id, number`;
      if (!issue) return null;
      for (const [i, a] of articles.entries()) await tx`insert into newsletter_issue_articles (issue_id, slug, position) values (${issue.id}, ${a.slug}, ${i})`;
      // Audience: confirmed subscribers of that frequency; a person whose welcome is pending or just sent already has these articles.
      const freq = audience === 'all' ? tx`` : tx`and s.frequency = ${audience}`;
      const rows = await tx`
        insert into newsletter_deliveries (kind, issue_id, subscriber_id, email, language)
        select 'issue', ${issue.id}, s.id, s.email, s.language from newsletter_subscribers s
        where s.status = 'SUBSCRIBED' and s.confirmed_at is not null ${freq}
          and not exists (select 1 from newsletter_deliveries w where w.subscriber_id = s.id and w.kind = 'welcome'
                          and (w.status = 'QUEUED' or (w.status = 'SENT' and w.sent_at > now() - interval '6 hours')))
        on conflict do nothing returning id`;
      await tx`update newsletter_issues set recipients = ${rows.length}, status = ${rows.length ? 'QUEUED' : 'SENT'},
                completed_at = case when ${rows.length}::int = 0 then now() end where id = ${issue.id}`;
      return { id: issue.id, number: issue.number, recipients: rows.length, articles: articles.map((a) => a.slug) };
    });
  }

  /** Queues what the day calls for. Safe to call at any time and as often as needed. */
  async function plan() {
    const now = clock();
    const today = doualaDate(now), hour = doualaHour(now);
    const out = { today, welcome: 0, reminders: 0, daily: null, weekly: null };
    out.welcome = (await sql`
      insert into newsletter_deliveries (kind, subscriber_id, email, language)
      select 'welcome', id, email, language from newsletter_subscribers where status = 'SUBSCRIBED' and confirmed_at is not null and welcome_sent_at is null
      on conflict (subscriber_id) where kind = 'welcome' do nothing returning id`).length;
    out.reminders = (await sql`
      insert into newsletter_deliveries (kind, subscriber_id, email, language)
      select 'reminder', s.id, s.email, s.language from newsletter_subscribers s
      where s.status = 'PENDING' and s.confirm_reminders = 0 and s.confirm_sent_at < now() - interval '48 hours' and s.created_at > now() - interval '25 days'
        and not exists (select 1 from newsletter_deliveries d where d.subscriber_id = s.id and d.kind = 'reminder')
      returning id`).length;
    if (hour < cfg.newsletterHour) return out;

    // Daily: the articles published since the last daily edition (two days back at most), never twice.
    const [last] = await sql`select max(edition_date)::text as d from newsletter_issues where kind = 'daily'`;
    const since = last && last.d ? (addDays(last.d, 1) > addDays(today, -2) ? addDays(last.d, 1) : addDays(today, -2)) : today;
    const published = insights({ today });
    const candidates = published.filter((a) => a.date >= since).reverse();
    const done = candidates.length ? new Set((await sql`
      select ia.slug from newsletter_issue_articles ia join newsletter_issues i on i.id = ia.issue_id
      where i.kind in ('daily', 'manual') and ia.slug in ${sql(candidates.map((a) => a.slug))}`).map((r) => r.slug)) : new Set();
    const fresh = [];
    for (const a of candidates) if (!done.has(a.slug) && await live(a.slug)) fresh.push(snapshot(a, site));
    if (fresh.length) out.daily = await createIssue({ kind: 'daily', editionDate: today, articles: fresh, subjects: editionSubjects('daily', fresh, today), audience: 'daily' });

    // Weekly, on Friday: the seven days that end today.
    if (doualaWeekday(now) === 'Fri') {
      const week = published.filter((a) => a.date > addDays(today, -7)).map((a) => snapshot(a, site));
      if (week.length) out.weekly = await createIssue({ kind: 'weekly', editionDate: today, articles: week, subjects: editionSubjects('weekly', week, today), audience: 'weekly' });
    }
    return out;
  }

  /** One scheduled run: plan, then send within the time budget. */
  async function run({ deadline = Date.now() + 40000, limit } = {}) {
    const planned = await plan();
    const sent = await drain({ deadline, limit });
    await sql`select purge_expired()`.catch(() => {});
    return { planned, sent };
  }

  /** A manual edition from the admin area: chosen articles, optional subject and introduction, chosen audience. */
  async function manualIssue({ slugs, subjectEn, subjectFr, introEn, introFr, audience = 'all' }, actorId) {
    const today = doualaDate(clock());
    const all = insights({ today });
    const articles = slugs.map((s) => all.find((a) => a.slug === s)).filter(Boolean).map((a) => snapshot(a, site));
    if (!articles.length) return null;
    const subjects = editionSubjects('daily', articles, today);
    return createIssue({ kind: 'manual', editionDate: today, articles, subjects: { en: subjectEn || subjects.en, fr: subjectFr || subjects.fr }, intro: { en: introEn, fr: introFr }, audience, createdBy: actorId });
  }

  /** A welcome or an edition already sent, shown in the browser ("View in your browser"). Nothing is recorded. */
  async function view(deliveryId) {
    const [row] = await ROW(sql`where d.id = ${deliveryId} and d.kind in ('welcome', 'issue')`);
    if (!row) return null;
    const msg = await compose({ ...row, sub_status: 'SUBSCRIBED' });
    return msg ? msg.html : null;
  }

  /** The email of an edition as a subscriber would receive it (admin preview), without tracking. */
  function preview(issue, lang) {
    const fake = { unsubscribe_token: 'preview' };
    return editionMessage(lang, { issue, link: (a) => `${site}${articlePath(a.slug, lang)}`, plannerUrl: `${site}${lang === 'fr' ? '/fr/planner' : '/planner'}`, links: links(fake) });
  }

  /** Published articles, newest first (admin composer). */
  const articles = (limit = 40) => insights({ today: doualaDate(clock()) }).slice(0, limit);

  return { articles, view, subscribe, confirm, byToken, savePreferences, unsubscribe, click, deliverNow, drain, plan, run, manualIssue, preview, closeIssues };
}

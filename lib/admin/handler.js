// /api/admin: one serverless function for the whole admin area.
// GET  /api/admin?r=<route>&...       reads (session required, except none)
// POST /api/admin {action: ..., ...}  login, logout and changes (custom header + same origin required)
// Every request: session from the HttpOnly cookie -> role check -> validated input -> query -> audit when it changes something.
import { z } from 'zod';
import { getConfig } from '../config.js';
import { readJson, send } from '../http.js';
import { clientIp, clientKey } from '../security.js';
import { getSql, createPostgresRateStore } from '../db.js';
import { layout, esc } from '../email.js';
import { mailerFor } from '../services.js';
import { createNewsletter } from '../newsletter/engine.js';
import { createAdminRepository, KINDS, NOTE_TYPES } from './repo.js';
import { hashPassword, verifyPassword, passwordProblem, PASSWORD_MAX } from './password.js';
import { generateRegistrationOptions, verifyRegistrationResponse, generateAuthenticationOptions, verifyAuthenticationResponse } from '@simplewebauthn/server';
import { COOKIE, LOGIN_TTL_MIN, SESSION_TTL_HOURS, SESSION_IDLE_MIN, PASSKEY_SESSION_HOURS, PASSKEY_IDLE_MIN, ROLES, newSecret, sha256, isSecret, hasRole, readCookie, sessionCookie, clearCookie, sameSiteRequest, toCsv } from './security.js';

const uuid = z.string().uuid();
const email = z.string().trim().toLowerCase().max(254).email();
const kind = z.enum(Object.keys(KINDS));
const page = z.coerce.number().int().min(1).max(10000).optional();
const q = z.string().trim().max(100).optional().transform((s) => s || undefined);

export function defaultAdminDeps() {
  return {
    config: () => getConfig(),
    sql: (cfg) => getSql(cfg.databaseUrl),
    mailer: (cfg) => mailerFor(cfg),
    log: { info: (...a) => console.info(...a), error: (...a) => console.error(...a) }
  };
}
const EXPORTS = ['inbox', 'contacts', 'subscribers', 'emails', 'planner', 'documents'];
const CATEGORIES = ['form_notification', 'newsletter_confirm', 'newsletter_reminder', 'newsletter_welcome', 'newsletter_issue', 'report_confirm', 'report_review', 'report_delivery', 'report_refusal', 'admin_login', 'other'];
const blank = (schema) => schema.optional().or(z.literal('').transform(() => undefined));

// Passkeys (WebAuthn). The relying party is the site's own host: a passkey made on agro.djalumo.com works only there.
const b64u = z.string().regex(/^[A-Za-z0-9_-]{1,8000}$/);
const credentialJson = z.object({
  id: b64u, rawId: b64u, type: z.literal('public-key'),
  response: z.object({}).passthrough(),
  clientExtensionResults: z.object({}).passthrough().default({}),
  authenticatorAttachment: z.enum(['platform', 'cross-platform']).optional().nullable().transform((v) => v || undefined)
});
const relyingParty = (cfg) => { const u = new URL(cfg.siteUrl); return { rpID: u.hostname, origin: u.origin }; };
const TRANSPORTS = new Set(['ble', 'cable', 'hybrid', 'internal', 'nfc', 'smart-card', 'usb']);
const username = z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{3,32}$/);
const identifier = z.string().trim().toLowerCase().min(3).max(254);
const password = z.string().min(1).max(PASSWORD_MAX);
// While a temporary password has not been replaced, only these actions are allowed.
const WHILE_TEMPORARY = new Set(['me', 'logout', 'password_change']);

function loginEmail(link, admin) {
  const body = `<p style="font:15px/1.6 system-ui,sans-serif;color:#0B100E;margin:0 0 18px">Bonjour${admin.display_name ? ' ' + esc(admin.display_name) : ''},<br>voici votre lien de connexion à l’espace d’administration de Djalumo Agro. Il fonctionne une seule fois, pendant ${LOGIN_TTL_MIN} minutes.</p>
<p style="margin:0 0 22px"><a href="${esc(link)}" style="display:inline-block;background:#0A3D2E;color:#F5EFE1;padding:12px 20px;border-radius:8px;font:600 15px system-ui,sans-serif;text-decoration:none">Ouvrir l’administration</a></p>
<p style="font:13px/1.6 system-ui,sans-serif;color:#6F7C76;margin:0">Si vous n’avez pas demandé ce lien, ignorez ce message : personne ne peut se connecter sans lui.</p>`;
  return {
    subject: 'Votre lien de connexion · Djalumo Agro',
    html: layout('Connexion à l’administration', body),
    text: `Lien de connexion à l’administration de Djalumo Agro (valable ${LOGIN_TTL_MIN} minutes, une seule fois) :\n${link}\n\nSi vous n’avez pas demandé ce lien, ignorez ce message.`
  };
}

export function createAdminHandler(deps = defaultAdminDeps()) {
  return async function handler(req, res) {
    const cfg = deps.config();
    res.setHeader('X-Robots-Tag', 'noindex');
    if (!cfg.databaseUrl) return send(res, 503, { status: 'error', error: 'db_not_configured' });
    const sql = deps.sql(cfg);
    const repo = deps.repo ? deps.repo(sql) : createAdminRepository(sql);
    const limits = deps.limits ? deps.limits(sql) : createPostgresRateStore(sql);
    const ip = clientIp(req), ipHash = clientKey(ip, cfg.rateLimitSalt);
    const fail = (status, error, extra = {}, headers = {}) => send(res, status, { status: 'error', error, ...extra }, headers);

    let route, input;
    if (req.method === 'GET') {
      const url = new URL(req.url, 'http://local');
      route = url.searchParams.get('r') || '';
      input = Object.fromEntries(url.searchParams);
    } else if (req.method === 'POST') {
      if (!sameSiteRequest(req, cfg.siteUrl)) return fail(403, 'forbidden');
      if (!String(req.headers['content-type'] || '').toLowerCase().startsWith('application/json')) return fail(415, 'unsupported_media_type');
      try { input = await readJson(req); } catch (e) { return fail(e.status || 400, e.code || 'bad_request'); }
      if (!input || typeof input !== 'object') return fail(400, 'bad_request');
      route = String(input.action || '');
    } else {
      return send(res, 405, { status: 'error', error: 'method_not_allowed' }, { Allow: 'GET, POST' });
    }

    try {
      // Public actions ------------------------------------------------------------------------
      if (req.method === 'POST' && route === 'login_request') {
        if (await limits.hit(`admin-login:${ipHash}`, 15 * 60000) > 5) return fail(429, 'rate_limited');
        const parsed = email.safeParse(input.email);
        if (!parsed.success) return fail(422, 'invalid_email');
        const address = parsed.data;
        // Same answer whether or not the address has an account: the page never reveals who is an administrator.
        if (await limits.hit(`admin-login-mail:${sha256(address)}`, 15 * 60000) > 3) return send(res, 200, { status: 'ok' });
        const admin = await repo.activeAdmin(address);
        if (admin) {
          const secret = newSecret();
          await repo.createLoginToken(admin.id, sha256(secret), ipHash, LOGIN_TTL_MIN);
          const link = `${cfg.siteUrl}/admin#t=${secret}`;
          const m = loginEmail(link, admin);
          let sent = { ok: false };
          // A message from the site's mailbox to itself may stay in its Sent folder: the backup mailboxes get the link too.
          const to = admin.email === String(cfg.contactEmail || '').toLowerCase() ? [...new Set([admin.email, ...(cfg.adminLoginBackup || [])])] : [admin.email];
          try { sent = await deps.mailer(cfg).send({ to, ...m, meta: { category: 'admin_login', entityType: 'admin', entityId: admin.id } }); } catch (e) { deps.log.error('[admin] login email failed', e && e.name); }
          if (cfg.emailProvider === 'console' && process.env.VERCEL_ENV !== 'production') deps.log.info(`[admin] login link for ${admin.email}: ${link}`);
          await repo.audit(admin, sent.ok ? 'auth.link_sent' : 'auth.link_failed', 'admin', admin.id, sent.ok ? {} : { reason: sent.reason || 'not_sent' }, ipHash);
        }
        repo.purgeExpired().catch(() => {});
        return send(res, 200, { status: 'ok' });
      }
      if (req.method === 'POST' && route === 'password_login') {
        if (await limits.hit(`admin-pw:${ipHash}`, 15 * 60000) > 20) return fail(429, 'rate_limited');
        const p = z.object({ identifier, password }).safeParse(input);
        if (!p.success) return fail(422, 'invalid_credentials');
        // Ten wrong passwords for one identifier in 15 minutes lock it for the rest of the window, from any network.
        const bucket = `admin-pw-fail:${sha256(p.data.identifier)}`;
        if (limits.count && (await limits.count(bucket)) >= 10) return fail(429, 'rate_limited');
        const admin = await repo.adminForPassword(p.data.identifier);
        const good = await verifyPassword(p.data.password, admin && admin.password_hash);
        if (!admin || !good) {
          await limits.hit(bucket, 15 * 60000);
          await repo.audit(admin ? { id: admin.id, email: admin.email } : null, 'auth.password_failed', admin ? 'admin' : null, admin ? admin.id : null, {}, ipHash);
          return fail(401, 'invalid_credentials');
        }
        const secret = newSecret();
        const who = { id: admin.id, email: admin.email, role: admin.role, display_name: admin.display_name, username: admin.username, must_change_password: admin.must_change_password, has_password: true };
        await repo.createSession(who, sha256(secret), SESSION_TTL_HOURS, ipHash, req.headers['user-agent'], 'password', null);
        await repo.audit(who, 'auth.password_login', 'admin', admin.id, {}, ipHash);
        return send(res, 200, { status: 'ok', admin: who, passkeys: await repo.passkeyCount(admin.id) }, { 'Set-Cookie': sessionCookie(secret, SESSION_TTL_HOURS * 3600) });
      }
      if (req.method === 'POST' && route === 'passkey_login_options') {
        if (await limits.hit(`admin-passkey:${ipHash}`, 15 * 60000) > 30) return fail(429, 'rate_limited');
        const { rpID } = relyingParty(cfg);
        // No account is named: the device offers the passkeys it holds for this site (discoverable credentials).
        const options = await generateAuthenticationOptions({ rpID, userVerification: 'required', timeout: 120000 });
        await repo.createChallenge('login', options.challenge, null, ipHash);
        return send(res, 200, { status: 'ok', options });
      }
      if (req.method === 'POST' && route === 'passkey_login_verify') {
        if (await limits.hit(`admin-passkey:${ipHash}`, 15 * 60000) > 30) return fail(429, 'rate_limited');
        const p = credentialJson.safeParse(input.credential);
        if (!p.success) return fail(422, 'invalid');
        const found = await repo.passkeyByCredential(p.data.id);
        if (!found) { await repo.audit(null, 'auth.passkey_unknown', null, null, {}, ipHash); return fail(400, 'passkey_unknown'); }
        const { rpID, origin } = relyingParty(cfg);
        let v;
        try {
          v = await verifyAuthenticationResponse({
            response: p.data, expectedChallenge: (c) => repo.consumeChallenge('login', c), expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true,
            credential: { id: found.passkey.credentialId, publicKey: found.passkey.publicKey, counter: found.passkey.counter, transports: found.passkey.transports }
          });
        } catch (e) { v = { verified: false }; deps.log.info('[admin] passkey refused', e && e.message); }
        if (!v.verified) { await repo.audit(found.admin, 'auth.passkey_failed', 'admin', found.admin.id, {}, ipHash); return fail(400, 'passkey_failed'); }
        await repo.usePasskey(found.passkey.id, v.authenticationInfo.newCounter, v.authenticationInfo.credentialBackedUp);
        const secret = newSecret();
        await repo.createSession(found.admin, sha256(secret), PASSKEY_SESSION_HOURS, ipHash, req.headers['user-agent'], 'passkey', PASSKEY_IDLE_MIN);
        await repo.audit(found.admin, 'auth.passkey_login', 'admin', found.admin.id, { passkey: found.passkey.id }, ipHash);
        return send(res, 200, { status: 'ok', admin: found.admin, passkeys: await repo.passkeyCount(found.admin.id) }, { 'Set-Cookie': sessionCookie(secret, PASSKEY_SESSION_HOURS * 3600) });
      }
      if (req.method === 'POST' && route === 'verify') {
        if (await limits.hit(`admin-verify:${ipHash}`, 15 * 60000) > 20) return fail(429, 'rate_limited');
        const admin = isSecret(input.token) ? await repo.consumeLoginToken(sha256(input.token)) : null;
        if (!admin) { await repo.audit(null, 'auth.link_invalid', null, null, {}, ipHash); return fail(400, 'link_invalid'); }
        const secret = newSecret();
        await repo.createSession(admin, sha256(secret), SESSION_TTL_HOURS, ipHash, req.headers['user-agent']);
        await repo.audit(admin, 'auth.login', 'admin', admin.id, {}, ipHash);
        return send(res, 200, { status: 'ok', admin, passkeys: await repo.passkeyCount(admin.id) }, { 'Set-Cookie': sessionCookie(secret, SESSION_TTL_HOURS * 3600) });
      }

      // Everything else needs a session -----------------------------------------------------------
      const cookie = readCookie(req, COOKIE);
      const current = isSecret(cookie) ? await repo.session(sha256(cookie), SESSION_IDLE_MIN) : null;
      if (!current) return fail(401, 'not_authenticated', {}, cookie ? { 'Set-Cookie': clearCookie() } : {});
      const me = current.admin;
      if (me.must_change_password && !WHILE_TEMPORARY.has(route)) return fail(403, 'password_change_required');
      const need = (role) => hasRole(me.role, role);
      const ok = (payload) => send(res, 200, { status: 'ok', ...payload });
      const engine = () => (deps.newsletter ? deps.newsletter(cfg) : createNewsletter({ sql, cfg, mailer: deps.mailer(cfg), log: deps.log }));

      if (req.method === 'POST' && route === 'logout') {
        await repo.revokeSession(current.sessionId, me.id);
        await repo.audit(me, 'auth.logout', 'admin', me.id, {}, ipHash);
        return send(res, 200, { status: 'ok' }, { 'Set-Cookie': clearCookie() });
      }

      if (req.method === 'GET') {
        switch (route) {
          case 'me': return ok({ admin: me, passkeys: await repo.passkeyCount(me.id) });
          case 'passkeys': return ok({ passkeys: (await repo.passkeys(me.id)).map(({ credential_id, ...k }) => k) });
          case 'overview': return ok(await repo.overview());
          case 'inbox': {
            const p = z.object({ kind: kind.optional().or(z.literal('').transform(() => undefined)), status: z.string().regex(/^[A-Z_]{3,20}$/).optional().or(z.literal('').transform(() => undefined)), q, page }).safeParse(input);
            if (!p.success) return fail(422, 'invalid');
            return ok(await repo.inbox(p.data));
          }
          case 'item': {
            const p = z.object({ kind, id: uuid }).safeParse(input);
            if (!p.success) return fail(422, 'invalid');
            const item = await repo.item(p.data.kind, p.data.id);
            return item ? ok({ item, canEdit: need('editor') }) : fail(404, 'not_found');
          }
          case 'contacts': {
            const p = z.object({ q, page }).safeParse(input);
            if (!p.success) return fail(422, 'invalid');
            return ok(await repo.contacts(p.data));
          }
          case 'contact': {
            const p = z.object({ id: uuid }).safeParse(input);
            if (!p.success) return fail(422, 'invalid');
            const c = await repo.contact(p.data.id);
            return c ? ok({ ...c, canEdit: need('editor'), canErase: need('owner') }) : fail(404, 'not_found');
          }
          case 'subscribers': {
            const p = z.object({ status: z.enum(['SUBSCRIBED', 'UNSUBSCRIBED', 'PENDING']).optional().or(z.literal('').transform(() => undefined)), q, page }).safeParse(input);
            if (!p.success) return fail(422, 'invalid');
            return ok(await repo.subscribers(p.data));
          }
          case 'newsletter_overview': return ok(await repo.newsletterOverview());
          case 'issue': {
            const p = z.object({ id: uuid }).safeParse(input);
            if (!p.success) return fail(422, 'invalid');
            const r = await repo.issue(p.data.id);
            return r ? ok(r) : fail(404, 'not_found');
          }
          case 'issue_preview': {
            const p = z.object({ id: uuid, lang: z.enum(['en', 'fr']).default('fr') }).safeParse(input);
            if (!p.success) return fail(422, 'invalid');
            const r = await repo.issue(p.data.id);
            if (!r) return fail(404, 'not_found');
            const i = r.issue;
            const m = engine().preview({ ...i, edition_date: new Date(i.edition_date).toISOString().slice(0, 10) }, p.data.lang);
            // Images from the same origin as the admin page, whatever its address, so that its security policy allows them.
            return ok({ subject: m.subject, html: m.html.replace(/https?:\/\/[a-z0-9.-]+(:\d+)?\/img\/insights\//gi, '/img/insights/') });
          }
          case 'articles': {
            const list = engine().articles(40).map((a) => ({ slug: a.slug, date: a.date, title: a.title, rubric: a.rubric }));
            const sent = list.length ? await sql`select ia.slug, max(i.edition_date)::text as last from newsletter_issue_articles ia join newsletter_issues i on i.id = ia.issue_id
                                                 where ia.slug in ${sql(list.map((a) => a.slug))} and i.status <> 'CANCELLED' group by 1` : [];
            const last = Object.fromEntries(sent.map((r) => [r.slug, r.last]));
            return ok({ articles: list.map((a) => ({ ...a, lastSent: last[a.slug] || null })) });
          }
          case 'documents': {
            const p = z.object({ q, page }).safeParse(input);
            if (!p.success) return fail(422, 'invalid');
            return ok(await repo.documents(p.data));
          }
          case 'document_file': {
            const p = z.object({ id: uuid }).safeParse(input);
            if (!p.success) return fail(422, 'invalid');
            const d = await repo.documentFile(me, p.data.id, ipHash);
            if (!d) return fail(404, 'not_found');
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/pdf');
            res.setHeader('Content-Disposition', `${input.inline === '1' ? 'inline' : 'attachment'}; filename="${String(d.file_name).replace(/[^A-Za-z0-9 ._-]/g, '')}"`);
            res.setHeader('Cache-Control', 'private, no-store');
            return res.end(Buffer.from(d.content));
          }
          case 'emails': {
            const p = z.object({ category: blank(z.enum(CATEGORIES)), status: blank(z.enum(['SENT', 'FAILED', 'SKIPPED'])), q, page }).safeParse(input);
            if (!p.success) return fail(422, 'invalid');
            return ok(await repo.emails(p.data));
          }
          case 'planner': {
            const p = z.object({ days: z.coerce.number().int().refine((d) => [7, 30, 90, 365].includes(d)).optional() }).safeParse(input);
            if (!p.success) return fail(422, 'invalid');
            return ok(await repo.planner({ days: p.data.days || 90 }));
          }
          case 'sessions': return ok({ sessions: await repo.sessions(me.id), current: current.sessionId });
          case 'export': {
            if (!need('editor')) return fail(403, 'forbidden_role');
            const what = EXPORTS.includes(input.what) ? input.what : null;
            if (!what) return fail(422, 'invalid');
            const { columns, rows } = await repo.exportRows(what);
            await repo.audit(me, 'data.export', 'export', what, { rows: rows.length }, ipHash);
            res.statusCode = 200;
            res.setHeader('Content-Type', 'text/csv; charset=utf-8');
            res.setHeader('Content-Disposition', `attachment; filename="djalumo-agro_${what}_${new Date().toISOString().slice(0, 10)}.csv"`);
            res.setHeader('Cache-Control', 'no-store');
            return res.end(toCsv(columns, rows));
          }
          case 'team': if (!need('owner')) return fail(403, 'forbidden_role'); return ok({ team: await repo.team() });
          case 'audit': {
            if (!need('owner')) return fail(403, 'forbidden_role');
            const p = z.object({ page, action: z.string().regex(/^[a-z_.]{1,40}$/).optional().or(z.literal('').transform(() => undefined)) }).safeParse(input);
            if (!p.success) return fail(422, 'invalid');
            return ok(await repo.auditLog(p.data));
          }
          case 'database': if (!need('owner')) return fail(403, 'forbidden_role'); return ok(await repo.database());
          default: return fail(404, 'unknown_route');
        }
      }

      // Changes -------------------------------------------------------------------------------
      switch (route) {
        case 'set_status': {
          if (!need('editor')) return fail(403, 'forbidden_role');
          const p = z.object({ kind, id: uuid, status: z.string() }).safeParse(input);
          if (!p.success || !KINDS[p.data.kind].settable.includes(p.data.status)) return fail(422, 'invalid');
          return (await repo.setStatus(me, p.data.kind, p.data.id, p.data.status)) ? ok({}) : fail(404, 'not_found');
        }
        case 'add_note': {
          if (!need('editor')) return fail(403, 'forbidden_role');
          const p = z.object({ entityType: z.enum(NOTE_TYPES), entityId: uuid, body: z.string().trim().min(1).max(4000) }).safeParse(input);
          if (!p.success) return fail(422, 'invalid');
          if (!(await repo.exists(p.data.entityType, p.data.entityId))) return fail(404, 'not_found');
          return ok({ note: await repo.addNote(me, p.data.entityType, p.data.entityId, p.data.body) });
        }
        case 'erase_contact': {
          if (!need('owner')) return fail(403, 'forbidden_role');
          const p = z.object({ id: uuid, confirm: email }).safeParse(input);
          if (!p.success) return fail(422, 'invalid');
          const c = await repo.contact(p.data.id);
          if (!c) return fail(404, 'not_found');
          if (String(c.contact.email).toLowerCase() !== p.data.confirm) return fail(422, 'confirmation_mismatch');
          return (await repo.erase(me, p.data.id, ipHash)) ? ok({}) : fail(409, 'already_erased');
        }
        case 'team_add': {
          if (!need('owner')) return fail(403, 'forbidden_role');
          const p = z.object({ email, role: z.enum(ROLES), displayName: z.string().trim().max(80).optional(), username: blank(username), password: blank(z.string().max(PASSWORD_MAX)) }).safeParse(input);
          if (!p.success) return fail(422, 'invalid');
          if (p.data.password) {
            const problem = passwordProblem(p.data.password, { email: p.data.email, username: p.data.username });
            if (problem) return fail(422, problem);
          }
          const id = await repo.teamAdd(me, { ...p.data, passwordHash: p.data.password ? await hashPassword(p.data.password) : null });
          return id ? ok({ id }) : fail(409, 'already_exists');
        }
        case 'team_update': {
          if (!need('owner')) return fail(403, 'forbidden_role');
          const p = z.object({ id: uuid, role: z.enum(ROLES).optional(), active: z.boolean().optional(), displayName: z.string().trim().max(80).optional(), username: username.or(z.literal('')).optional() }).safeParse(input);
          if (!p.success) return fail(422, 'invalid');
          try {
            return (await repo.teamUpdate(me, p.data.id, p.data)) ? ok({}) : fail(404, 'not_found');
          } catch (e) {
            if (String(e && e.message).includes('last_owner')) return fail(409, 'last_owner');
            if (e && e.code === '23505') return fail(409, 'username_taken');
            throw e;
          }
        }
        case 'revoke_session': {
          const p = z.object({ id: uuid }).safeParse(input);
          if (!p.success) return fail(422, 'invalid');
          const done = need('owner') ? await repo.revokeSession(p.data.id) : await repo.revokeSession(p.data.id, me.id);
          if (done) await repo.audit(me, 'auth.revoke', 'session', p.data.id, {}, ipHash);
          return done ? ok({}) : fail(404, 'not_found');
        }
        case 'newsletter_run': {
          if (!need('editor')) return fail(403, 'forbidden_role');
          if (await limits.hit('admin-newsletter-run', 60000) > 2) return fail(429, 'rate_limited');
          const out = await engine().run({ deadline: Date.now() + 40000 });
          await repo.audit(me, 'newsletter.run', 'newsletter', null, { daily: out.planned.daily && out.planned.daily.number, weekly: out.planned.weekly && out.planned.weekly.number, welcome: out.planned.welcome, ...out.sent }, ipHash);
          return ok(out);
        }
        case 'newsletter_issue': {
          if (!need('editor')) return fail(403, 'forbidden_role');
          const text = (n) => z.string().trim().max(n).optional().transform((v) => v || undefined);
          const p = z.object({ slugs: z.array(z.string().regex(/^[a-z0-9-]{3,120}$/)).min(1).max(8), subjectEn: text(200), subjectFr: text(200), introEn: text(600), introFr: text(600),
            audience: z.enum(['all', 'daily', 'weekly']).default('all') }).safeParse(input);
          if (!p.success) return fail(422, 'invalid');
          const nl = engine();
          const issue = await nl.manualIssue(p.data, me.id);
          if (!issue) return fail(422, 'invalid');
          await repo.audit(me, 'newsletter.issue', 'newsletter_issue', issue.id, { number: issue.number, recipients: issue.recipients, articles: issue.articles }, ipHash);
          const sent = await nl.drain({ deadline: Date.now() + 35000 });
          return ok({ issue, sent });
        }
        case 'newsletter_cancel': {
          if (!need('editor')) return fail(403, 'forbidden_role');
          const p = z.object({ id: uuid }).safeParse(input);
          if (!p.success) return fail(422, 'invalid');
          return (await repo.cancelIssue(me, p.data.id)) ? ok({}) : fail(409, 'not_cancellable');
        }
        case 'password_change': {
          const p = z.object({ current: password.optional(), next: z.string().max(PASSWORD_MAX) }).safeParse(input);
          if (!p.success) return fail(422, 'invalid');
          const problem = passwordProblem(p.data.next, { email: me.email, username: me.username });
          if (problem) return fail(422, problem);
          const existing = await repo.passwordHash(me.id);
          // The current password is asked for, except right after logging in with a temporary one or when there is none yet.
          if (existing && !me.must_change_password) {
            if (await limits.hit(`admin-pw-change:${me.id}`, 15 * 60000) > 10) return fail(429, 'rate_limited');
            if (!(await verifyPassword(p.data.current || '', existing))) return fail(401, 'invalid_current_password');
          }
          if (existing && (await verifyPassword(p.data.next, existing))) return fail(422, 'password_unchanged');
          await repo.setPassword(me, me.id, await hashPassword(p.data.next), { mustChange: false, keepSession: current.sessionId });
          return ok({});
        }
        case 'team_password': {
          if (!need('owner')) return fail(403, 'forbidden_role');
          const p = z.object({ id: uuid, password: z.string().max(PASSWORD_MAX) }).safeParse(input);
          if (!p.success) return fail(422, 'invalid');
          if (p.data.id === me.id) return fail(422, 'use_password_change');
          const target = (await repo.team()).find((r) => r.id === p.data.id);
          if (!target) return fail(404, 'not_found');
          const problem = passwordProblem(p.data.password, { email: target.email, username: target.username });
          if (problem) return fail(422, problem);
          await repo.setPassword(me, p.data.id, await hashPassword(p.data.password), { mustChange: true });
          return ok({});
        }
        case 'passkey_register_options': {
          if (await limits.hit(`admin-passkey-reg:${me.id}`, 15 * 60000) > 10) return fail(429, 'rate_limited');
          const { rpID } = relyingParty(cfg);
          const existing = await repo.passkeys(me.id);
          const options = await generateRegistrationOptions({
            rpName: 'Djalumo Agro', rpID, userName: me.email, userDisplayName: me.display_name || me.email,
            userID: new TextEncoder().encode(me.id), attestationType: 'none', timeout: 120000,
            excludeCredentials: existing.map((k) => ({ id: k.credential_id, transports: (k.transports || []).filter((t) => TRANSPORTS.has(t)) })),
            authenticatorSelection: { residentKey: 'required', userVerification: 'required' }
          });
          await repo.createChallenge('register', options.challenge, me.id, ipHash);
          return ok({ options });
        }
        case 'passkey_register_verify': {
          const p = z.object({ credential: credentialJson, name: z.string().trim().max(80).optional() }).safeParse(input);
          if (!p.success) return fail(422, 'invalid');
          const { rpID, origin } = relyingParty(cfg);
          let v;
          try {
            v = await verifyRegistrationResponse({ response: p.data.credential, expectedChallenge: (c) => repo.consumeChallenge('register', c, me.id), expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true });
          } catch (e) { v = { verified: false }; deps.log.info('[admin] passkey registration refused', e && e.message); }
          if (!v.verified) return fail(400, 'passkey_failed');
          const c = v.registrationInfo.credential;
          let id;
          try {
            id = await repo.addPasskey(me.id, { credentialId: c.id, publicKey: c.publicKey, counter: c.counter, transports: (c.transports || []).filter((t) => TRANSPORTS.has(t)),
              deviceType: v.registrationInfo.credentialDeviceType, backedUp: v.registrationInfo.credentialBackedUp, name: p.data.name || '' });
          } catch (e) {
            if (e && e.code === '23505') return fail(409, 'passkey_exists');
            throw e;
          }
          await repo.audit(me, 'auth.passkey_added', 'passkey', id, { name: p.data.name || '' }, ipHash);
          return ok({ id });
        }
        case 'passkey_remove': {
          const p = z.object({ id: uuid }).safeParse(input);
          if (!p.success) return fail(422, 'invalid');
          const done = await repo.removePasskey(p.data.id, me.id);
          if (done) await repo.audit(me, 'auth.passkey_removed', 'passkey', p.data.id, {}, ipHash);
          return done ? ok({}) : fail(404, 'not_found');
        }
        case 'revoke_others': {
          const n = await repo.revokeOtherSessions(me.id, current.sessionId);
          await repo.audit(me, 'auth.revoke_others', 'admin', me.id, { sessions: n }, ipHash);
          return ok({ revoked: n });
        }
        default: return fail(404, 'unknown_route');
      }
    } catch (e) {
      deps.log.error('[admin] failed', route, e && (e.code || e.message));
      return fail(500, 'server_error');
    }
  };
}

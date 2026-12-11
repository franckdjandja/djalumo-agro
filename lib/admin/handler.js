// /api/admin: one serverless function for the whole admin area.
// GET  /api/admin?r=<route>&...       reads (session required, except none)
// POST /api/admin {action: ..., ...}  login, logout and changes (custom header + same origin required)
// Every request: session from the HttpOnly cookie -> role check -> validated input -> query -> audit when it changes something.
import { z } from 'zod';
import { getConfig } from '../config.js';
import { readJson, send } from '../http.js';
import { clientIp, clientKey } from '../security.js';
import { getSql, createPostgresRateStore } from '../db.js';
import { createMailer, layout, esc } from '../email.js';
import { createAdminRepository, KINDS, NOTE_TYPES } from './repo.js';
import { COOKIE, LOGIN_TTL_MIN, SESSION_TTL_HOURS, SESSION_IDLE_MIN, ROLES, newSecret, sha256, isSecret, hasRole, readCookie, sessionCookie, clearCookie, sameSiteRequest, toCsv } from './security.js';

const uuid = z.string().uuid();
const email = z.string().trim().toLowerCase().max(254).email();
const kind = z.enum(Object.keys(KINDS));
const page = z.coerce.number().int().min(1).max(10000).optional();
const q = z.string().trim().max(100).optional().transform((s) => s || undefined);

export function defaultAdminDeps() {
  return {
    config: () => getConfig(),
    sql: (cfg) => getSql(cfg.databaseUrl),
    mailer: (cfg) => createMailer(cfg),
    log: { info: (...a) => console.info(...a), error: (...a) => console.error(...a) }
  };
}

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
    const repo = createAdminRepository(sql);
    const limits = createPostgresRateStore(sql);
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
          try { sent = await deps.mailer(cfg).send({ to: [admin.email], ...m }); } catch (e) { deps.log.error('[admin] login email failed', e && e.name); }
          if (cfg.emailProvider === 'console' && process.env.VERCEL_ENV !== 'production') deps.log.info(`[admin] login link for ${admin.email}: ${link}`);
          await repo.audit(admin, sent.ok ? 'auth.link_sent' : 'auth.link_failed', 'admin', admin.id, sent.ok ? {} : { reason: sent.reason || 'not_sent' }, ipHash);
        }
        repo.purgeExpired().catch(() => {});
        return send(res, 200, { status: 'ok' });
      }
      if (req.method === 'POST' && route === 'verify') {
        if (await limits.hit(`admin-verify:${ipHash}`, 15 * 60000) > 20) return fail(429, 'rate_limited');
        const admin = isSecret(input.token) ? await repo.consumeLoginToken(sha256(input.token)) : null;
        if (!admin) { await repo.audit(null, 'auth.link_invalid', null, null, {}, ipHash); return fail(400, 'link_invalid'); }
        const secret = newSecret();
        await repo.createSession(admin, sha256(secret), SESSION_TTL_HOURS, ipHash, req.headers['user-agent']);
        await repo.audit(admin, 'auth.login', 'admin', admin.id, {}, ipHash);
        return send(res, 200, { status: 'ok', admin }, { 'Set-Cookie': sessionCookie(secret, SESSION_TTL_HOURS * 3600) });
      }

      // Everything else needs a session -----------------------------------------------------------
      const cookie = readCookie(req, COOKIE);
      const current = isSecret(cookie) ? await repo.session(sha256(cookie), SESSION_IDLE_MIN) : null;
      if (!current) return fail(401, 'not_authenticated', {}, cookie ? { 'Set-Cookie': clearCookie() } : {});
      const me = current.admin;
      const need = (role) => hasRole(me.role, role);
      const ok = (payload) => send(res, 200, { status: 'ok', ...payload });

      if (req.method === 'POST' && route === 'logout') {
        await repo.revokeSession(current.sessionId, me.id);
        await repo.audit(me, 'auth.logout', 'admin', me.id, {}, ipHash);
        return send(res, 200, { status: 'ok' }, { 'Set-Cookie': clearCookie() });
      }

      if (req.method === 'GET') {
        switch (route) {
          case 'me': return ok({ admin: me });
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
          case 'sessions': return ok({ sessions: await repo.sessions(me.id), current: current.sessionId });
          case 'export': {
            if (!need('editor')) return fail(403, 'forbidden_role');
            const what = ['inbox', 'contacts', 'subscribers'].includes(input.what) ? input.what : null;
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
          const p = z.object({ email, role: z.enum(ROLES), displayName: z.string().trim().max(80).optional() }).safeParse(input);
          if (!p.success) return fail(422, 'invalid');
          const id = await repo.teamAdd(me, p.data);
          return id ? ok({ id }) : fail(409, 'already_exists');
        }
        case 'team_update': {
          if (!need('owner')) return fail(403, 'forbidden_role');
          const p = z.object({ id: uuid, role: z.enum(ROLES).optional(), active: z.boolean().optional(), displayName: z.string().trim().max(80).optional() }).safeParse(input);
          if (!p.success) return fail(422, 'invalid');
          try {
            return (await repo.teamUpdate(me, p.data.id, p.data)) ? ok({}) : fail(404, 'not_found');
          } catch (e) {
            if (String(e && e.message).includes('last_owner')) return fail(409, 'last_owner');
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

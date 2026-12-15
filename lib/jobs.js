// Scheduled work and anonymous usage events.
//   GET|POST /api/cron    newsletter: editions of the day, welcomes, reminders, sending; housekeeping.
//                         With CRON_SECRET set (recommended), only a request carrying it runs; without it, a run is
//                         harmless (everything is idempotent) and limited to one a minute.
//   POST /api/event       anonymous use of the Season Planner: the settings of a plan, never a person.
import crypto from 'node:crypto';
import { z } from 'zod';
import { getConfig } from './config.js';
import { readJson, send } from './http.js';
import { getSql, createRepository, createPostgresRateStore } from './db.js';
import { clientIp, clientKey, originAllowed, applyAppCors, createMemoryRateStore, LIMITS } from './security.js';
import { captureContext } from './context.js';
import { newsletterFor } from './services.js';

const memoryStore = createMemoryRateStore();

export function defaultJobDeps() {
  return {
    config: () => getConfig(),
    sql: (cfg) => getSql(cfg.databaseUrl),
    newsletter: (cfg) => newsletterFor(cfg),
    log: { info: (...a) => console.info(...a), error: (...a) => console.error(...a) }
  };
}

const safeEqual = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

export function createCronHandler(deps = defaultJobDeps()) {
  return async function handler(req, res) {
    const cfg = deps.config();
    if (req.method !== 'GET' && req.method !== 'POST') return send(res, 405, { status: 'error', error: 'method_not_allowed' }, { Allow: 'GET, POST' });
    if (!cfg.databaseUrl) return send(res, 503, { status: 'error', error: 'db_not_configured' });
    if (cfg.cronSecret) {
      const auth = String(req.headers.authorization || '');
      if (!safeEqual(auth, 'Bearer ' + cfg.cronSecret)) return send(res, 401, { status: 'error', error: 'unauthorized' });
    } else {
      const n = await createPostgresRateStore(deps.sql(cfg)).hit('cron:run', 60000).catch(() => memoryStore.hit('cron:run', 60000));
      if (n > 1) return send(res, 429, { status: 'error', error: 'rate_limited' }, { 'Retry-After': '60' });
    }
    const t0 = Date.now();
    try {
      const out = await deps.newsletter(cfg).run({ deadline: t0 + 45000 });
      deps.log.info('[cron] done', JSON.stringify({ ms: Date.now() - t0, daily: out.planned.daily && out.planned.daily.recipients, weekly: out.planned.weekly && out.planned.weekly.recipients, ...out.sent }));
      return send(res, 200, { status: 'ok', ms: Date.now() - t0, ...out });
    } catch (e) {
      deps.log.error('[cron] failed', e && (e.code || e.message));
      return send(res, 500, { status: 'error', error: 'server_error' });
    }
  };
}

const short = (n) => z.string().max(n).nullable().optional().transform((v) => v || null);
export const eventSchema = z.object({
  type: z.literal('planner'),
  session: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/).optional(),
  state: short(40),
  uiLanguage: z.enum(['en', 'fr']).optional(),
  plan: z.object({
    crop: z.string().regex(/^[a-z]{2,20}$/),
    product: z.string().regex(/^[a-z_]{2,20}$/).nullable().optional(),
    mode: z.enum(['budget', 'crop']),
    area: z.number().finite().min(0).max(100000).optional(),
    capital: z.number().finite().min(0).max(1e12).optional(),
    currency: z.enum(['USD', 'XAF', 'EUR', 'RWF', 'KES', 'NGN']).optional(),
    water: short(20), system: short(20), land: short(20), market: short(20),
    start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()
  })
});

export function createEventHandler(deps = { ...defaultJobDeps(), repo: (cfg) => createRepository(getSql(cfg.databaseUrl)), rateStore: (cfg) => createPostgresRateStore(getSql(cfg.databaseUrl)) }) {
  return async function handler(req, res) {
    const cfg = deps.config();
    applyAppCors(req, res);
    if (req.method === 'OPTIONS') { res.statusCode = 204; res.setHeader('Allow', 'POST, OPTIONS'); return res.end(); }
    if (req.method !== 'POST') return send(res, 405, { status: 'error', error: 'method_not_allowed' }, { Allow: 'POST, OPTIONS' });
    if (!originAllowed(req, cfg.allowedOrigins)) return send(res, 403, { status: 'error', error: 'forbidden' });
    if (!cfg.databaseUrl) { res.statusCode = 204; return res.end(); }
    let body;
    try { body = await readJson(req); } catch (e) { return send(res, e.status || 400, { status: 'error', error: e.code || 'bad_request' }); }
    const key = clientKey(clientIp(req), cfg.rateLimitSalt);
    let n = 0;
    try { n = await deps.rateStore(cfg).hit(`event:${key}`, LIMITS.event.windowMs); } catch { n = await memoryStore.hit(`event:${key}`, LIMITS.event.windowMs); }
    if (n > LIMITS.event.max) { res.statusCode = 204; return res.end(); }
    const r = eventSchema.safeParse(body);
    if (!r.success) return send(res, 422, { status: 'error', error: 'invalid' });
    const e = r.data, ctx = captureContext(req, { salt: cfg.rateLimitSalt, uiLang: e.uiLanguage });
    if (ctx.device === 'bot') { res.statusCode = 204; return res.end(); }
    try {
      await deps.repo(cfg).insertPlannerRun({
        session_hash: e.session ? crypto.createHash('sha256').update(cfg.rateLimitSalt + '|' + e.session).digest('hex').slice(0, 32) : null,
        crop: e.plan.crop, product: e.plan.product, mode: e.plan.mode, area_ha: e.plan.mode === 'crop' ? e.plan.area : null, capital: e.plan.mode === 'budget' ? e.plan.capital : null,
        currency: e.plan.currency, water: e.plan.water, system: e.plan.system, land: e.plan.land, market: e.plan.market,
        start_month: e.plan.start ? e.plan.start.slice(0, 7) + '-01' : null, state: e.state, ui_lang: e.uiLanguage, geo_country: ctx.geo_country, device: ctx.device, channel: ctx.channel
      });
    } catch (err) { deps.log.error('[event] not stored', err && (err.code || err.name)); }
    res.statusCode = 204; res.setHeader('Cache-Control', 'no-store');
    return res.end();
  };
}

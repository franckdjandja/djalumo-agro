// Identifier and password for the admin area, without a database: hashing, rules, and the whole flow of a team member
// who receives a temporary password, logs in from abroad and chooses their own.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { hashPassword, verifyPassword, passwordProblem } from '../lib/admin/password.js';
import { createAdminHandler } from '../lib/admin/handler.js';
import { getConfig } from '../lib/config.js';
import { sha256 } from '../lib/admin/security.js';

const SITE = 'https://agro.djalumo.com';

test('password hash: scrypt with salt, never the password, verified in constant time', async () => {
  const h1 = await hashPassword('Kq7mXp3tWz9vNc4R');
  const h2 = await hashPassword('Kq7mXp3tWz9vNc4R');
  assert.match(h1, /^scrypt\$32768\$8\$1\$[A-Za-z0-9_-]{22}\$[A-Za-z0-9_-]{43}$/);
  assert.notEqual(h1, h2, 'a new salt each time');
  assert.equal(h1.includes('Kq7m'), false);
  assert.equal(await verifyPassword('Kq7mXp3tWz9vNc4R', h1), true);
  assert.equal(await verifyPassword('kq7mXp3tWz9vNc4R', h1), false);
  assert.equal(await verifyPassword('Kq7mXp3tWz9vNc4R', null), false, 'no account: false, after the same work');
  assert.equal(await verifyPassword('Kq7mXp3tWz9vNc4R', 'scrypt$1$1$1$x$y'), false);
  assert.equal(await verifyPassword('', h1), false);
});

test('password rules: 12 characters, not trivial, not the address or the identifier', () => {
  assert.equal(passwordProblem('court'), 'password_too_short');
  assert.equal(passwordProblem('a'.repeat(129)), 'password_too_long');
  assert.equal(passwordProblem('aaaaaaaaaaaaaa'), 'password_too_weak');
  assert.equal(passwordProblem('motdepasse123'), 'password_too_weak');
  assert.equal(passwordProblem('amina.k2026!!x', { username: 'amina.k' }), 'password_too_weak');
  assert.equal(passwordProblem('Franck.Djandja#77', { email: 'franck.djandja@djalumo.com' }), 'password_too_weak');
  assert.equal(passwordProblem('Kq7mXp3tWz9vNc4R', { email: 'amina@example.com', username: 'amina.k' }), null);
});

function memory() {
  const owner = { id: crypto.randomUUID(), email: 'franck.djandja@djalumo.com', role: 'owner', display_name: 'Franck', username: null, password_hash: null, must_change_password: false, active: true };
  const users = [owner];
  const sessions = [], audit = [], buckets = new Map();
  const pub = (u) => ({ id: u.id, email: u.email, role: u.role, display_name: u.display_name, username: u.username, must_change_password: u.must_change_password, has_password: !!u.password_hash });
  const repo = () => ({
    audit: async (actor, action, type, id, detail) => { audit.push({ action, detail }); },
    passkeyCount: async () => 0,
    adminForPassword: async (idf) => { const u = users.find((x) => x.active && (x.email === idf || x.username === idf)); return u ? { ...pub(u), password_hash: u.password_hash } : null; },
    passwordHash: async (id) => users.find((x) => x.id === id).password_hash,
    setPassword: async (actor, id, hash, { mustChange = false, keepSession = null } = {}) => {
      const u = users.find((x) => x.id === id); u.password_hash = hash; u.must_change_password = mustChange;
      for (const s of sessions) if (s.admin.id === id && (keepSession ? s.id !== keepSession : actor.id !== id)) s.revoked = true;
      audit.push({ action: actor.id === id ? 'auth.password_changed' : 'admin.password_set', detail: { temporary: mustChange } });
      return true;
    },
    team: async () => users.map((u) => ({ ...pub(u), active: u.active, passkeys: 0 })),
    teamAdd: async (actor, { email, role, displayName, username, passwordHash }) => {
      if (users.some((u) => u.email === email || (username && u.username === username))) return null;
      const u = { id: crypto.randomUUID(), email, role, display_name: displayName || null, username: username || null, password_hash: passwordHash || null, must_change_password: !!passwordHash, active: true };
      users.push(u); return u.id;
    },
    createSession: async (admin, tokenHash, hours, ip, ua, method) => { const id = crypto.randomUUID(); sessions.push({ id, admin: users.find((u) => u.id === admin.id), tokenHash, hours, method }); return id; },
    session: async (tokenHash) => { const s = sessions.find((x) => x.tokenHash === tokenHash && !x.revoked); return s ? { sessionId: s.id, method: s.method, admin: pub(s.admin) } : null; },
    overview: async () => ({ counts: {} })
  });
  const limits = () => ({
    hit: async (b) => { const n = (buckets.get(b) || 0) + 1; buckets.set(b, n); return n; },
    count: async (b) => buckets.get(b) || 0
  });
  return { owner, users, sessions, audit, repo, limits };
}

function setup() {
  const mem = memory();
  const handler = createAdminHandler({
    config: () => getConfig({ DATABASE_URL: 'postgres://memory/test', SITE_URL: SITE }),
    sql: () => ({}), repo: mem.repo, limits: mem.limits,
    mailer: () => ({ send: async () => ({ ok: true }) }), log: { info() {}, error() {} }
  });
  const call = (method, body, cookie, url = '/api/admin', ip = '10.0.0.1') => new Promise((resolve) => {
    const headers = { 'x-dj-admin': '1', origin: SITE, 'content-type': 'application/json', 'x-forwarded-for': ip };
    if (cookie) headers.cookie = '__Host-dj_admin=' + cookie;
    const res = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { resolve({ status: this.statusCode, headers: this.headers, body: JSON.parse(b) }); } };
    handler({ method, url, headers, body }, res);
  });
  const cookieOf = (r) => r.headers['Set-Cookie'].match(/__Host-dj_admin=([^;]+)/)[1];
  const ownerCookie = crypto.randomBytes(32).toString('base64url');
  mem.sessions.push({ id: crypto.randomUUID(), admin: mem.owner, tokenHash: sha256(ownerCookie), method: 'passkey' });
  return { mem, call, cookieOf, ownerCookie };
}

test('team member abroad: temporary password from the owner, login with the identifier, own password chosen first', async () => {
  const { mem, call, cookieOf, ownerCookie } = setup();
  const added = await call('POST', { action: 'team_add', email: 'amina@example.com', username: 'Amina.K', displayName: 'Amina', role: 'editor', password: 'Hq7tZm4KpW2xNc9R' }, ownerCookie);
  assert.equal(added.status, 200, JSON.stringify(added.body));
  const amina = mem.users.find((u) => u.email === 'amina@example.com');
  assert.equal(amina.username, 'amina.k'); assert.equal(amina.must_change_password, true); assert.match(amina.password_hash, /^scrypt\$/);
  const team = await call('GET', undefined, ownerCookie, '/api/admin?r=team');
  assert.equal(JSON.stringify(team.body).includes('scrypt'), false, 'the hash never leaves the server');

  assert.equal((await call('POST', { action: 'password_login', identifier: 'amina.k', password: 'wrong-password' }, null, undefined, '10.2.0.1')).status, 401);
  const login = await call('POST', { action: 'password_login', identifier: 'AMINA.K', password: 'Hq7tZm4KpW2xNc9R' }, null, undefined, '10.2.0.1');
  assert.equal(login.status, 200); assert.equal(login.body.admin.must_change_password, true);
  assert.match(login.headers['Set-Cookie'], /Max-Age=43200/);
  const c = cookieOf(login);
  assert.equal(mem.sessions.at(-1).method, 'password');

  const blocked = await call('GET', undefined, c, '/api/admin?r=overview');
  assert.equal(blocked.status, 403); assert.equal(blocked.body.error, 'password_change_required');
  assert.equal((await call('POST', { action: 'password_change', next: 'court' }, c)).body.error, 'password_too_short');
  assert.equal((await call('POST', { action: 'password_change', next: 'Hq7tZm4KpW2xNc9R' }, c)).body.error, 'password_unchanged');
  const changed = await call('POST', { action: 'password_change', next: 'Lavande du Noun 2027' }, c);
  assert.equal(changed.status, 200, JSON.stringify(changed.body));
  assert.equal(amina.must_change_password, false);
  assert.equal((await call('GET', undefined, c, '/api/admin?r=me')).body.admin.has_password, true);
  assert.equal((await call('POST', { action: 'password_login', identifier: 'amina@example.com', password: 'Lavande du Noun 2027' }, null, undefined, '10.2.0.2')).status, 200, 'the email works as identifier too');

  // From now on, changing it again asks for the current one.
  assert.equal((await call('POST', { action: 'password_change', next: 'Autre phrase longue 88' }, c)).body.error, 'invalid_current_password');
  assert.equal((await call('POST', { action: 'password_change', current: 'Lavande du Noun 2027', next: 'Autre phrase longue 88' }, c)).status, 200);
});

test('owner resets a member: new temporary password, the member is logged out everywhere', async () => {
  const { mem, call, cookieOf, ownerCookie } = setup();
  await call('POST', { action: 'team_add', email: 'yao@example.com', username: 'yao', role: 'viewer', password: 'Hq7tZm4KpW2xNc9R' }, ownerCookie);
  const yao = mem.users.find((u) => u.username === 'yao');
  const c = cookieOf(await call('POST', { action: 'password_login', identifier: 'yao', password: 'Hq7tZm4KpW2xNc9R' }));
  const r = await call('POST', { action: 'team_password', id: yao.id, password: 'Zr8pLm2QwX5tKc7V' }, ownerCookie);
  assert.equal(r.status, 200);
  assert.equal((await call('GET', undefined, c, '/api/admin?r=me')).status, 401, 'old session closed');
  assert.equal(yao.must_change_password, true);
  assert.equal((await call('POST', { action: 'team_password', id: mem.owner.id, password: 'Zr8pLm2QwX5tKc7V' }, ownerCookie)).body.error, 'use_password_change');
  const viewer = cookieOf(await call('POST', { action: 'password_login', identifier: 'yao', password: 'Zr8pLm2QwX5tKc7V' }));
  await call('POST', { action: 'password_change', next: 'Une phrase solide 2027' }, viewer);
  assert.equal((await call('POST', { action: 'team_password', id: mem.owner.id, password: 'Zr8pLm2QwX5tKc7V' }, viewer)).status, 403, 'only an owner gives passwords');
});

test('ten wrong passwords lock the identifier for 15 minutes, from any network', async () => {
  const { call, ownerCookie } = setup();
  await call('POST', { action: 'team_add', email: 'kofi@example.com', username: 'kofi', role: 'viewer', password: 'Hq7tZm4KpW2xNc9R' }, ownerCookie);
  for (let i = 0; i < 10; i++) assert.equal((await call('POST', { action: 'password_login', identifier: 'kofi', password: 'nope-' + i }, null, undefined, `10.3.${i}.1`)).status, 401);
  const locked = await call('POST', { action: 'password_login', identifier: 'kofi', password: 'Hq7tZm4KpW2xNc9R' }, null, undefined, '10.4.0.1');
  assert.equal(locked.status, 429);
  const unknown = await call('POST', { action: 'password_login', identifier: 'personne', password: 'Hq7tZm4KpW2xNc9R' }, null, undefined, '10.5.0.1');
  assert.equal(unknown.status, 401); assert.equal(unknown.body.error, 'invalid_credentials', 'same answer for an unknown identifier');
});

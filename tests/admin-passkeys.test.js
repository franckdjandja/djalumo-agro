// Passkeys of the admin area, end to end with a software authenticator (P-256), without a database:
// the repository and the rate limiter are kept in memory, the WebAuthn checks are the real ones.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { softAuthenticator } from './helpers/webauthn.js';
import { createAdminHandler } from '../lib/admin/handler.js';
import { getConfig } from '../lib/config.js';
import { sha256 } from '../lib/admin/security.js';

const SITE = 'https://agro.djalumo.com';
const OWNER = { id: '0b8f6f62-2f4e-4c55-9d43-6f0c1f2a7e10', email: 'franck.djandja@djalumo.com', role: 'owner', display_name: 'Franck Djandja' };
const EDITOR = { id: '5d1c3a2b-7e8f-4a90-8b1c-2d3e4f5a6b7c', email: 'editor@example.com', role: 'editor', display_name: '' };

function memoryRepo() {
  const db = { challenges: [], passkeys: [], sessions: [], audit: [] };
  const admins = [OWNER, EDITOR];
  return {
    db,
    repo: () => ({
      audit: async (actor, action) => { db.audit.push(action); },
      activeAdmin: async (email) => admins.find((a) => a.email === email) || null,
      createLoginToken: async () => {},
      purgeExpired: async () => {},
      createChallenge: async (kind, challenge, adminId) => { db.challenges.push({ kind, challenge, adminId, used: false, expires: Date.now() + 300000 }); },
      consumeChallenge: async (kind, challenge, adminId = null) => {
        const c = db.challenges.find((x) => x.challenge === challenge && x.kind === kind && !x.used && x.expires > Date.now() && x.adminId === adminId);
        if (!c) return false;
        c.used = true; return true;
      },
      passkeys: async (adminId) => db.passkeys.filter((k) => k.admin_id === adminId && !k.revoked).map((k) => ({ id: k.id, credential_id: k.credential_id, transports: k.transports, name: k.name, backed_up: k.backed_up, created_at: k.created_at, last_used_at: k.last_used_at })),
      passkeyCount: async (adminId) => db.passkeys.filter((k) => k.admin_id === adminId && !k.revoked).length,
      passkeyByCredential: async (id) => {
        const k = db.passkeys.find((x) => x.credential_id === id && !x.revoked);
        if (!k) return null;
        return { passkey: { id: k.id, credentialId: k.credential_id, publicKey: k.public_key, counter: k.sign_count, transports: k.transports }, admin: admins.find((a) => a.id === k.admin_id) };
      },
      addPasskey: async (adminId, k) => {
        if (db.passkeys.some((x) => x.credential_id === k.credentialId)) throw Object.assign(new Error('dup'), { code: '23505' });
        const id = crypto.randomUUID();
        db.passkeys.push({ id, admin_id: adminId, credential_id: k.credentialId, public_key: k.publicKey, sign_count: k.counter, transports: k.transports, name: k.name, backed_up: k.backedUp, created_at: new Date().toISOString(), last_used_at: null });
        return id;
      },
      usePasskey: async (id, counter) => { const k = db.passkeys.find((x) => x.id === id); k.sign_count = Math.max(k.sign_count, counter); k.last_used_at = new Date().toISOString(); },
      removePasskey: async (id, adminId) => { const k = db.passkeys.find((x) => x.id === id && x.admin_id === adminId && !x.revoked); if (!k) return false; k.revoked = true; return true; },
      createSession: async (admin, tokenHash, hours, ipHash, ua, method = 'link', idleMin = null) => { const id = crypto.randomUUID(); db.sessions.push({ id, admin, tokenHash, hours, method, idleMin }); return id; },
      session: async (tokenHash) => { const s = db.sessions.find((x) => x.tokenHash === tokenHash); return s ? { sessionId: s.id, admin: s.admin } : null; }
    })
  };
}

function setup(env = {}) {
  const mem = memoryRepo();
  const mails = [];
  const handler = createAdminHandler({
    config: () => getConfig({ DATABASE_URL: 'postgres://memory/test', SITE_URL: SITE, CONTACT_NOTIFICATION_EMAIL: 'backup@example.com', ...env }),
    sql: () => ({}), repo: mem.repo, limits: () => ({ hit: async () => 1 }),
    mailer: () => ({ send: async (m) => { mails.push(m); return { ok: true }; } }),
    log: { info() {}, error() {} }
  });
  const call = (method, body, cookie, url = '/api/admin') => new Promise((resolve) => {
    const headers = { 'x-dj-admin': '1', origin: SITE, 'content-type': 'application/json', 'user-agent': 'test' };
    if (cookie) headers.cookie = '__Host-dj_admin=' + cookie;
    const res = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { resolve({ status: this.statusCode, headers: this.headers, body: JSON.parse(b) }); } };
    handler({ method, url, headers, body }, res);
  });
  // An email-link session of the owner, as after the first login.
  const cookie = crypto.randomBytes(32).toString('base64url');
  mem.db.sessions.push({ id: crypto.randomUUID(), admin: OWNER, tokenHash: sha256(cookie), method: 'link' });
  return { mem, mails, call, cookie };
}

test('passkey: register on the device, then log in with it for 30 days, without any email', async () => {
  const { mem, mails, call, cookie } = setup();
  const device = softAuthenticator();

  const reg = await call('POST', { action: 'passkey_register_options' }, cookie);
  assert.equal(reg.status, 200);
  assert.equal(reg.body.options.rp.id, 'agro.djalumo.com');
  assert.equal(reg.body.options.authenticatorSelection.userVerification, 'required');
  const added = await call('POST', { action: 'passkey_register_verify', name: 'iPhone, Safari', credential: device.create(reg.body.options) }, cookie);
  assert.equal(added.status, 200, JSON.stringify(added.body));
  assert.equal(mem.db.passkeys.length, 1);
  assert.equal(mem.db.passkeys[0].backed_up, true);

  const list = await call('GET', undefined, cookie, '/api/admin?r=passkeys');
  assert.equal(list.body.passkeys.length, 1);
  assert.equal(list.body.passkeys[0].name, 'iPhone, Safari');
  assert.equal('credential_id' in list.body.passkeys[0], false);

  const opts = await call('POST', { action: 'passkey_login_options' });
  assert.equal(opts.status, 200);
  const assertion = device.get(opts.body.options);
  const login = await call('POST', { action: 'passkey_login_verify', credential: assertion });
  assert.equal(login.status, 200, JSON.stringify(login.body));
  assert.equal(login.body.admin.email, OWNER.email);
  assert.match(login.headers['Set-Cookie'], /Max-Age=2592000/);
  const session = mem.db.sessions.at(-1);
  assert.equal(session.method, 'passkey'); assert.equal(session.hours, 720); assert.equal(session.idleMin, 10080);
  assert.ok(mem.db.audit.includes('auth.passkey_login'));
  assert.equal(mails.length, 0);

  // The same signed answer cannot be played twice: its challenge is single use.
  const replay = await call('POST', { action: 'passkey_login_verify', credential: assertion });
  assert.equal(replay.status, 400); assert.equal(replay.body.error, 'passkey_failed');
});

test('passkey: a foreign site, an unknown key or a removed key cannot log in', async () => {
  const { call, cookie } = setup();
  const device = softAuthenticator();
  const reg = await call('POST', { action: 'passkey_register_options' }, cookie);
  const added = await call('POST', { action: 'passkey_register_verify', credential: device.create(reg.body.options) }, cookie);
  assert.equal(added.status, 200);

  const o1 = await call('POST', { action: 'passkey_login_options' });
  const phishing = await call('POST', { action: 'passkey_login_verify', credential: device.get(o1.body.options, 'https://agro-djalumo.com') });
  assert.equal(phishing.status, 400); assert.equal(phishing.body.error, 'passkey_failed');

  const o2 = await call('POST', { action: 'passkey_login_options' });
  const stranger = await call('POST', { action: 'passkey_login_verify', credential: softAuthenticator().get(o2.body.options) });
  assert.equal(stranger.status, 400); assert.equal(stranger.body.error, 'passkey_unknown');

  const removed = await call('POST', { action: 'passkey_remove', id: added.body.id }, cookie);
  assert.equal(removed.status, 200);
  const o3 = await call('POST', { action: 'passkey_login_verify', credential: device.get((await call('POST', { action: 'passkey_login_options' })).body.options) });
  assert.equal(o3.status, 400); assert.equal(o3.body.error, 'passkey_unknown');
});

test('passkey: registering needs a session, and a malformed answer is refused', async () => {
  const { call } = setup();
  const anon = await call('POST', { action: 'passkey_register_options' });
  assert.equal(anon.status, 401);
  const bad = await call('POST', { action: 'passkey_login_verify', credential: { id: 'x' } });
  assert.equal(bad.status, 422);
});

test('login link: the site address also gets it in the backup mailbox, other accounts only in their own', async () => {
  const { mails, call } = setup();
  const own = await call('POST', { action: 'login_request', email: OWNER.email });
  assert.equal(own.status, 200);
  assert.deepEqual(mails[0].to, [OWNER.email, 'backup@example.com']);
  await call('POST', { action: 'login_request', email: EDITOR.email });
  assert.deepEqual(mails[1].to, [EDITOR.email]);
  await call('POST', { action: 'login_request', email: 'nobody@example.com' });
  assert.equal(mails.length, 2);
});

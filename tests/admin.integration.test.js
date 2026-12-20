// Administration area against a real PostgreSQL (TEST_DATABASE_URL; skipped otherwise).
// Covers the migrations, the database rules (contacts, audit, last owner, erasure) and the /api/admin handler end to end.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import postgres from 'postgres';
import { migrate, listMigrations, ensureOwners } from '../lib/migrations.js';
import { createRepository } from '../lib/db.js';
import { createAdminHandler } from '../lib/admin/handler.js';
import { getConfig } from '../lib/config.js';
import { softAuthenticator } from './helpers/webauthn.js';

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && 'TEST_DATABASE_URL not set' };
const SITE = 'https://agro.example.test';
const OWNER = 'franck.djandja@djalumo.com';
let sql, lock, repo, handler;
const mails = [];

before(async () => {
  if (!url) return;
  lock = postgres(url, { max: 1, onnotice: () => {} });
  await lock`select pg_advisory_lock(20261211)`; // the database test files share one database: one at a time
  sql = postgres(url, { max: 4, onnotice: () => {} });
  await sql.unsafe('drop schema public cascade; create schema public;');
  await migrate(sql);
  repo = createRepository(sql);
  handler = createAdminHandler({
    config: () => getConfig({ DATABASE_URL: url, SITE_URL: SITE, EMAIL_PROVIDER: 'console', RATE_LIMIT_SALT: 'test' }),
    sql: () => sql,
    mailer: () => ({ send: async (m) => { mails.push(m); return { ok: true }; } }),
    log: { info() {}, error: (...a) => process.env.DEBUG_ADMIN && console.error(...a) }
  });
});
after(async () => {
  if (sql) await sql.end();
  if (lock) { await lock`select pg_advisory_unlock(20261211)`; await lock.end(); }
});

function call({ method = 'GET', query = '', body, cookie, headers = {}, ip = '10.1.0.1' }) {
  const payload = body === undefined ? '' : JSON.stringify(body);
  const req = Readable.from(payload ? [Buffer.from(payload)] : []);
  req.method = method;
  req.url = '/api/admin' + (query ? '?' + query : '');
  req.headers = {
    'x-forwarded-for': ip, 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) Chrome/131.0',
    ...(method === 'POST' ? { 'content-type': 'application/json', 'content-length': String(Buffer.byteLength(payload)), 'x-dj-admin': '1', origin: SITE } : {}),
    ...(cookie ? { cookie: `__Host-dj_admin=${cookie}` } : {}),
    ...headers
  };
  return new Promise((resolve) => {
    const res = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
      end(b) { const text = String(b || ''); let json = null; try { json = JSON.parse(text); } catch {} resolve({ status: this.statusCode, headers: this.headers, json, text }); } };
    handler(req, res);
  });
}
const linkToken = () => mails.at(-1).text.match(/#t=([A-Za-z0-9_-]{43})/)[1];
async function signIn(email, ip) {
  await sql`delete from rate_limits`; // the tests sign in more often than the limits allow
  mails.length = 0;
  const r = await call({ method: 'POST', body: { action: 'login_request', email }, ip });
  assert.equal(r.status, 200);
  assert.equal(mails.length, 1, 'one login email');
  const v = await call({ method: 'POST', body: { action: 'verify', token: linkToken() }, ip });
  assert.equal(v.status, 200);
  const cookie = v.headers['set-cookie'].match(/__Host-dj_admin=([^;]+)/)[1];
  assert.match(v.headers['set-cookie'], /HttpOnly; Secure; SameSite=Strict/);
  return cookie;
}

// Database --------------------------------------------------------------------------------------------
test('migrations: recorded with checksums, a second run applies nothing, an edited migration stops the run', opts, async () => {
  const rows = await sql`select version, checksum from schema_migrations order by version`;
  assert.deepEqual(rows.map((r) => r.version), listMigrations().map((m) => m.version));
  assert.deepEqual((await migrate(sql)).applied, []);
  await sql`update schema_migrations set checksum = ${'0'.repeat(64)} where version = 1`;
  await assert.rejects(migrate(sql), /was changed after it was applied/);
  await sql`update schema_migrations set checksum = ${listMigrations()[0].checksum} where version = 1`;
});

test('contacts: one record per address, linked by the database to every form', opts, async () => {
  await repo.insertInquiry({ name: 'Ada Ngono', email: 'Ada@Example.org', organization: 'Coop Noun', country: 'CM', phone: null, organizationType: 'COOPERATIVE', subject: 'PILOT', message: 'We would like to join the Foumbot pilot season in 2027.', uiLanguage: 'fr' });
  await repo.insertQuoteRequest({ offer: 'ESSENTIAL', name: 'Ada Ngono', email: 'ada@example.org ', organization: null, country: 'CM', phone: '+237 699 00 00 00', profile: 'FARMER', crop: 'Tomato', budget: null, timing: null, message: 'A quote for one hectare of tomato under drip irrigation please.', uiLanguage: 'fr' });
  await sql`insert into newsletter_subscribers (email, email_normalized, status, language, consent, consent_text, consent_at, confirmed_at, unsubscribe_token)
            values ('ada@example.org', 'ada@example.org', 'SUBSCRIBED', 'fr', true, 'ok', now(), now(), 'tok-ada-0123456789abcdef')`;
  const contacts = await sql`select * from contacts`;
  assert.equal(contacts.length, 1);
  assert.equal(contacts[0].email_normalized, 'ada@example.org');
  assert.equal(contacts[0].organization, 'Coop Noun'); // kept when a later form leaves it empty
  assert.equal(contacts[0].phone, '+237 699 00 00 00');
  const [{ n }] = await sql`select count(*)::int as n from admin_inbox where contact_id = ${contacts[0].id}`;
  assert.equal(n, 3);
});

test('audit: status changes are logged by trigger, with the actor or as console; the log cannot be changed', opts, async () => {
  const [m] = await sql`select id from contact_inquiries limit 1`;
  await sql`update contact_inquiries set status = 'CONTACTED' where id = ${m.id}`;
  const [e] = await sql`select actor_email, action, detail from audit_log where entity_id = ${m.id} order by id desc limit 1`;
  assert.equal(e.actor_email, 'console'); assert.equal(e.action, 'status.change'); assert.deepEqual(e.detail, { from: 'NEW', to: 'CONTACTED' });
  await assert.rejects(sql`update audit_log set action = 'x.y' where true`, /append only/);
  await assert.rejects(sql`delete from audit_log`, /append only/);
});

test('owners: the seeded owner exists and the last active owner is protected', opts, async () => {
  const [o] = await sql`select role, active from admin_users where email = ${OWNER}`;
  assert.deepEqual({ ...o }, { role: 'owner', active: true });
  await assert.rejects(sql`update admin_users set role = 'editor' where email = ${OWNER}`, /last_owner/);
  await assert.rejects(sql`update admin_users set active = false where email = ${OWNER}`, /last_owner/);
  await assert.rejects(sql`insert into admin_users (email) values ('Not.Lower@Example.org')`, /admin_users_email_normalized/);
  assert.equal(await ensureOwners(sql, 'second.owner@example.org, bad address'), 1);
  await sql`update admin_users set active = false where email = 'second.owner@example.org'`; // allowed: another owner remains
});

// API -----------------------------------------------------------------------------------------------------
test('login: same answer for unknown addresses, single use links, no session without the cookie', opts, async () => {
  mails.length = 0;
  const unknown = await call({ method: 'POST', body: { action: 'login_request', email: 'stranger@example.org' }, ip: '10.9.0.1' });
  assert.equal(unknown.status, 200); assert.deepEqual(unknown.json, { status: 'ok' }); assert.equal(mails.length, 0);
  const cookie = await signIn(OWNER, '10.9.0.2');
  const reuse = await call({ method: 'POST', body: { action: 'verify', token: 'A'.repeat(43) } });
  assert.equal(reuse.status, 400);
  assert.equal((await call({ query: 'r=me' })).status, 401);
  assert.equal((await call({ query: 'r=me', cookie: 'B'.repeat(43) })).status, 401);
  const me = await call({ query: 'r=me', cookie });
  assert.equal(me.json.admin.email, OWNER);
  const [t] = await sql`select count(*)::int as n from admin_login_tokens where used_at is not null`;
  assert.ok(t.n >= 1);
  const [s] = await sql`select token_hash from admin_sessions order by created_at desc limit 1`;
  assert.notEqual(s.token_hash, cookie); assert.equal(s.token_hash.length, 64); // only the hash is stored
});

test('changes need the admin header and the site origin (CSRF), and a JSON body', opts, async () => {
  const cookie = await signIn(OWNER, '10.9.1.1');
  const noHeader = await call({ method: 'POST', body: { action: 'revoke_others' }, cookie, headers: { 'x-dj-admin': '' } });
  assert.equal(noHeader.status, 403);
  const foreign = await call({ method: 'POST', body: { action: 'revoke_others' }, cookie, headers: { origin: 'https://evil.example' } });
  assert.equal(foreign.status, 403);
  const form = await call({ method: 'POST', body: { action: 'revoke_others' }, cookie, headers: { 'content-type': 'application/x-www-form-urlencoded' } });
  assert.equal(form.status, 415);
});

test('owner journey: overview, inbox, item, status, note, export, team, journal, database', opts, async () => {
  const cookie = await signIn(OWNER, '10.9.2.1');
  const ov = await call({ query: 'r=overview', cookie });
  assert.equal(ov.json.counts.message_total, 1); assert.equal(ov.json.weeks.length, 12);
  const inbox = await call({ query: 'r=inbox&q=ada', cookie });
  assert.equal(inbox.json.total, 3);
  const quote = inbox.json.rows.find((r) => r.kind === 'quote');
  const it = await call({ query: `r=item&kind=quote&id=${quote.id}`, cookie });
  assert.equal(it.json.item.record.email.trim(), 'ada@example.org');
  assert.equal(it.json.item.others.length, 2);
  assert.equal((await call({ method: 'POST', body: { action: 'set_status', kind: 'quote', id: quote.id, status: 'IN_PROGRESS' }, cookie })).status, 200);
  assert.equal((await call({ method: 'POST', body: { action: 'set_status', kind: 'quote', id: quote.id, status: 'SENT' }, cookie })).status, 422);
  const [log] = await sql`select actor_email, detail from audit_log where entity_type = 'quote' and entity_id = ${quote.id} order by id desc limit 1`;
  assert.equal(log.actor_email, OWNER); assert.deepEqual(log.detail, { from: 'NEW', to: 'IN_PROGRESS' });
  assert.equal((await call({ method: 'POST', body: { action: 'add_note', entityType: 'quote', entityId: quote.id, body: 'Called on WhatsApp, visit planned.' }, cookie })).status, 200);
  assert.equal((await call({ method: 'POST', body: { action: 'add_note', entityType: 'quote', entityId: '00000000-0000-4000-8000-000000000000', body: 'x' }, cookie })).status, 404);
  const csv = await call({ query: 'r=export&what=inbox', cookie });
  assert.match(csv.headers['content-type'], /text\/csv/);
  assert.ok(csv.text.startsWith('﻿"kind"')); assert.match(csv.text, /"'\+237|ada@example\.org/);
  const add = await call({ method: 'POST', body: { action: 'team_add', email: 'Editor@Example.org', role: 'editor', displayName: 'Test Editor' }, cookie });
  assert.equal(add.status, 200);
  assert.equal((await call({ method: 'POST', body: { action: 'team_add', email: 'editor@example.org', role: 'viewer' }, cookie })).status, 409);
  const team = await call({ query: 'r=team', cookie });
  const self = team.json.team.find((t) => t.email === OWNER);
  assert.equal((await call({ method: 'POST', body: { action: 'team_update', id: self.id, role: 'viewer' }, cookie })).json.error, 'last_owner');
  const journal = await call({ query: 'r=audit&action=admin', cookie });
  assert.ok(journal.json.rows.some((r) => r.action === 'admin.add'));
  const db = await call({ query: 'r=database', cookie });
  assert.ok(db.json.tables.some((t) => t.name === 'contacts' && t.rows === 1));
  assert.equal(db.json.migrations.length, listMigrations().length);
});

test('roles: a viewer reads but cannot change, export or see the owner pages', opts, async () => {
  const owner = await signIn(OWNER, '10.9.3.1');
  await call({ method: 'POST', body: { action: 'team_add', email: 'viewer@example.org', role: 'viewer' }, cookie: owner });
  const cookie = await signIn('viewer@example.org', '10.9.3.2');
  assert.equal((await call({ query: 'r=inbox', cookie })).status, 200);
  const [m] = await sql`select id from contact_inquiries limit 1`;
  assert.equal((await call({ method: 'POST', body: { action: 'set_status', kind: 'message', id: m.id, status: 'ARCHIVED' }, cookie })).status, 403);
  assert.equal((await call({ query: 'r=export&what=contacts', cookie })).status, 403);
  for (const r of ['team', 'audit', 'database']) assert.equal((await call({ query: 'r=' + r, cookie })).status, 403);
  // Removing the access ends the open sessions at once
  const team = (await call({ query: 'r=team', cookie: owner })).json.team;
  await call({ method: 'POST', body: { action: 'team_update', id: team.find((t) => t.email === 'viewer@example.org').id, active: false }, cookie: owner });
  assert.equal((await call({ query: 'r=me', cookie })).status, 401);
});

test('sessions: logout and closing other sessions', opts, async () => {
  const a = await signIn(OWNER, '10.9.4.1');
  const b = await signIn(OWNER, '10.9.4.2');
  const r = await call({ method: 'POST', body: { action: 'revoke_others' }, cookie: b });
  assert.ok(r.json.revoked >= 1);
  assert.equal((await call({ query: 'r=me', cookie: a })).status, 401);
  const out = await call({ method: 'POST', body: { action: 'logout' }, cookie: b });
  assert.match(out.headers['set-cookie'], /Max-Age=0/);
  assert.equal((await call({ query: 'r=me', cookie: b })).status, 401);
});

test('erasure: confirmation required, personal data replaced everywhere, the fact is journaled', opts, async () => {
  const cookie = await signIn(OWNER, '10.9.5.1');
  const [c] = await sql`select id from contacts where email_normalized = 'ada@example.org'`;
  assert.equal((await call({ method: 'POST', body: { action: 'erase_contact', id: c.id, confirm: 'someone@else.org' }, cookie })).json.error, 'confirmation_mismatch');
  assert.equal((await call({ method: 'POST', body: { action: 'erase_contact', id: c.id, confirm: 'ada@example.org' }, cookie })).status, 200);
  const left = await sql`select email, name from admin_inbox where contact_id = ${c.id}`;
  assert.ok(left.length === 3 && left.every((r) => r.email.startsWith('erased-') && (r.name === null || r.name === 'Erased')));
  const [{ n }] = await sql`select count(*)::int as n from notes`;
  assert.equal(n, 0);
  const [e] = await sql`select actor_email from audit_log where action = 'person.erase'`;
  assert.equal(e.actor_email, OWNER);
  assert.equal((await call({ method: 'POST', body: { action: 'erase_contact', id: c.id, confirm: 'ada@example.org' }, cookie })).json.error, 'confirmation_mismatch');
  // The same person can still write again later: a fresh contact is created
  await repo.insertInquiry({ name: 'Ada Ngono', email: 'ada@example.org', organization: null, country: 'CM', phone: null, organizationType: null, subject: 'OTHER', message: 'Hello again, I have a new question about the planner.', uiLanguage: 'fr' });
  const [{ m }] = await sql`select count(*)::int as m from contacts where email_normalized = 'ada@example.org' and erased_at is null`;
  assert.equal(m, 1);
});

test('login requests are rate limited per address (silently) and per network address', opts, async () => {
  await sql`delete from rate_limits`;
  mails.length = 0;
  for (let i = 0; i < 4; i++) assert.equal((await call({ method: 'POST', body: { action: 'login_request', email: OWNER }, ip: '10.7.0.' + i })).status, 200);
  assert.equal(mails.length, 3, 'the fourth request in 15 minutes sends nothing');
  let last;
  for (let i = 0; i < 6; i++) last = await call({ method: 'POST', body: { action: 'login_request', email: 'x' + i + '@example.org' }, ip: '10.8.8.8' });
  assert.equal(last.status, 429);
});

// Passkeys ----------------------------------------------------------------------------------------------
test('passkeys: added from a session, then a login without email for 30 days; a removed passkey no longer opens', opts, async () => {
  const cookie = await signIn(OWNER, '10.9.0.1');
  const device = softAuthenticator('agro.example.test');
  const reg = await call({ method: 'POST', body: { action: 'passkey_register_options' }, cookie, ip: '10.9.0.1' });
  assert.equal(reg.status, 200);
  const added = await call({ method: 'POST', body: { action: 'passkey_register_verify', name: 'Mac, Safari', credential: device.create(reg.json.options) }, cookie, ip: '10.9.0.1' });
  assert.equal(added.status, 200, added.text);
  const [k] = await sql`select credential_id, sign_count, backed_up, transports, name from admin_passkeys where id = ${added.json.id}`;
  assert.equal(k.name, 'Mac, Safari'); assert.equal(k.backed_up, true); assert.deepEqual(k.transports, ['internal', 'hybrid']);
  const again = await call({ method: 'POST', body: { action: 'passkey_register_options' }, cookie, ip: '10.9.0.1' });
  assert.equal(again.json.options.excludeCredentials[0].id, k.credential_id);

  const o = await call({ method: 'POST', body: { action: 'passkey_login_options' }, ip: '10.9.0.2' });
  const assertion = device.get(o.json.options);
  const login = await call({ method: 'POST', body: { action: 'passkey_login_verify', credential: assertion }, ip: '10.9.0.2' });
  assert.equal(login.status, 200, login.text);
  assert.equal(login.json.passkeys, 1);
  const pk = login.headers['set-cookie'].match(/__Host-dj_admin=([^;]+)/)[1];
  const [s] = await sql`select method, idle_min, round(extract(epoch from expires_at - created_at) / 3600) as hours from admin_sessions order by created_at desc limit 1`;
  assert.equal(s.method, 'passkey'); assert.equal(s.idle_min, 10080); assert.equal(Number(s.hours), 720);
  assert.equal((await call({ query: 'r=me', cookie: pk })).status, 200);
  assert.equal((await call({ method: 'POST', body: { action: 'passkey_login_verify', credential: assertion }, ip: '10.9.0.2' })).status, 400, 'a challenge serves once');
  const [{ n }] = await sql`select count(*)::int as n from audit_log where action = 'auth.passkey_login'`;
  assert.equal(n, 1);

  const list = await call({ query: 'r=passkeys', cookie: pk });
  assert.equal(list.json.passkeys.length, 1); assert.equal(list.json.passkeys[0].credential_id, undefined);
  assert.equal((await call({ method: 'POST', body: { action: 'passkey_remove', id: added.json.id }, cookie: pk })).status, 200);
  const o2 = await call({ method: 'POST', body: { action: 'passkey_login_options' }, ip: '10.9.0.3' });
  const gone = await call({ method: 'POST', body: { action: 'passkey_login_verify', credential: device.get(o2.json.options) }, ip: '10.9.0.3' });
  assert.equal(gone.status, 400); assert.equal(gone.json.error, 'passkey_unknown');
  await sql`select purge_expired()`;
});


// Identifier and password -----------------------------------------------------------------------------------
test('passwords: a member with a temporary password logs in with an identifier, chooses their own, and the hash stays secret', opts, async () => {
  const owner = await signIn(OWNER, '10.10.0.1');
  const add = await call({ method: 'POST', body: { action: 'team_add', email: 'amina@example.org', username: 'amina.k', displayName: 'Amina', role: 'editor', password: 'Hq7tZm4KpW2xNc9R' }, cookie: owner, ip: '10.10.0.1' });
  assert.equal(add.status, 200, add.text);
  const [u] = await sql`select username, password_hash, must_change_password from admin_users where email = 'amina@example.org'`;
  assert.equal(u.username, 'amina.k'); assert.match(u.password_hash, /^scrypt\$32768\$8\$1\$/); assert.equal(u.must_change_password, true);
  const dup = await call({ method: 'POST', body: { action: 'team_add', email: 'other@example.org', username: 'amina.k', role: 'viewer' }, cookie: owner, ip: '10.10.0.1' });
  assert.equal(dup.status, 409);

  await sql`delete from rate_limits`;
  assert.equal((await call({ method: 'POST', body: { action: 'password_login', identifier: 'amina.k', password: 'bad password 1' }, ip: '10.10.0.2' })).status, 401);
  const login = await call({ method: 'POST', body: { action: 'password_login', identifier: 'amina.k', password: 'Hq7tZm4KpW2xNc9R' }, ip: '10.10.0.2' });
  assert.equal(login.status, 200, login.text);
  const c = login.headers['set-cookie'].match(/__Host-dj_admin=([^;]+)/)[1];
  assert.equal((await call({ query: 'r=overview', cookie: c })).json.error, 'password_change_required');
  assert.equal((await call({ method: 'POST', body: { action: 'password_change', next: 'Lavande du Noun 2027' }, cookie: c })).status, 200);
  assert.equal((await call({ query: 'r=overview', cookie: c })).status, 200);
  const [after] = await sql`select must_change_password, password_changed_at from admin_users where email = 'amina@example.org'`;
  assert.equal(after.must_change_password, false); assert.ok(after.password_changed_at);
  const [s] = await sql`select method from admin_sessions order by created_at desc limit 1`;
  assert.equal(s.method, 'password');

  const team = await call({ query: 'r=team', cookie: owner });
  assert.equal(team.text.includes('scrypt'), false);
  const row = team.json.team.find((r) => r.email === 'amina@example.org');
  assert.equal(row.has_password, true); assert.equal(row.must_change_password, false);
  const logged = await sql`select action, detail::text as detail from audit_log where action in ('auth.password_login', 'auth.password_failed', 'auth.password_changed', 'admin.add')`;
  assert.ok(logged.some((r) => r.action === 'auth.password_changed'));
  assert.equal(logged.some((r) => r.detail.includes('scrypt') || r.detail.includes('Lavande')), false, 'the journal never holds a password or its hash');

  // The owner gives a new temporary password: the member's sessions close at once.
  const id = row.id;
  assert.equal((await call({ method: 'POST', body: { action: 'team_password', id, password: 'Zr8pLm2QwX5tKc7V' }, cookie: owner })).status, 200);
  assert.equal((await call({ query: 'r=me', cookie: c })).status, 401);
});

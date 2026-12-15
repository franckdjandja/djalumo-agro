// Runs against a real PostgreSQL when TEST_DATABASE_URL is set (skipped otherwise).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import postgres from 'postgres';
import { createRepository, createPostgresRateStore } from '../lib/db.js';
import { migrate } from '../lib/migrations.js';
import { createNewsletter } from '../lib/newsletter/engine.js';
import { getConfig } from '../lib/config.js';

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: !url && 'TEST_DATABASE_URL not set' };
let sql, repo, lock;

before(async () => {
  if (!url) return;
  lock = postgres(url, { max: 1, onnotice: () => {} });
  await lock`select pg_advisory_lock(20261211)`; // the database test files share one database: one at a time
  sql = postgres(url, { max: 2, onnotice: () => {} });
  await sql.unsafe('drop schema public cascade; create schema public;');
  await migrate(sql);
  assert.deepEqual((await migrate(sql)).applied, []); // a second run applies nothing
  repo = createRepository(sql);
});
after(async () => {
  if (sql) await sql.end();
  if (lock) { await lock`select pg_advisory_unlock(20261211)`; await lock.end(); }
});

test('inquiry is stored with status NEW and timestamps', opts, async () => {
  const row = await repo.insertInquiry({ name: 'Ada Ngono', email: 'ada@example.org', organization: null, country: 'CM', phone: null, organizationType: 'FARM', subject: 'PILOT', message: 'We would like to join the Foumbot pilot season in 2027.', uiLanguage: 'fr' });
  const [r] = await sql`select status, language, created_at, updated_at, consent_at from contact_inquiries where id = ${row.id}`;
  assert.equal(r.status, 'NEW'); assert.equal(r.language, 'fr'); assert.ok(r.created_at && r.consent_at);
  await sql`update contact_inquiries set status = 'CONTACTED' where id = ${row.id}`;
  const [u] = await sql`select updated_at > created_at as touched from contact_inquiries where id = ${row.id}`;
  assert.equal(u.touched, true);
});

test('injection attempts are stored as plain text', opts, async () => {
  const evil = "Robert'); drop table contact_inquiries; --";
  await repo.insertInquiry({ name: evil.slice(0, 100), email: 'x@y.co', organization: null, country: 'CM', phone: null, organizationType: null, subject: 'OTHER', message: evil + ' padding text to pass length', uiLanguage: 'en' });
  const [c] = await sql`select count(*)::int as n from contact_inquiries`;
  assert.equal(c.n, 2);
});

test('demo request requires a phone when contact is not by email', opts, async () => {
  const base = { name: 'Jean Fotso', email: 'jean@coop.cm', organization: 'Coop Noun', country: 'CM', role: 'Manager', organizationType: 'COOPERATIVE', interest: 'FOUMBOT_PILOT', scale: null, contactMethod: 'WHATSAPP', phone: null, message: null, uiLanguage: 'en' };
  await assert.rejects(repo.insertDemoRequest(base));
  const row = await repo.insertDemoRequest({ ...base, phone: '+237 699 00 00 00' });
  assert.ok(row.id);
});

test('newsletter: pending until confirmed, duplicate, unsubscribe and a new consent to come back', opts, async () => {
  const mails = [];
  const nl = createNewsletter({ sql, cfg: getConfig({ SITE_URL: 'https://agro.example.test', EMAIL_PROVIDER: 'console' }), mailer: { send: async (m) => { mails.push(m); return { ok: true }; } }, log: { info() {}, error() {} } });
  const first = await nl.subscribe({ email: 'reader@example.org', language: 'en' });
  assert.equal(first.state, 'pending');
  assert.equal(await nl.deliverNow(first.deliveryId), 'sent');
  const token = mails.at(-1).text.match(/a=confirm&l=en&t=([A-Za-z0-9_-]{43})/)[1];
  assert.equal((await nl.subscribe({ email: 'reader@example.org', language: 'en' })).state, 'throttled');
  assert.equal((await nl.confirm(token)).state, 'confirmed');
  assert.equal((await nl.confirm(token)).state, 'already');
  assert.equal((await nl.subscribe({ email: 'reader@example.org', language: 'en' })).state, 'duplicate');
  const [{ unsubscribe_token: u }] = await sql`select unsubscribe_token from newsletter_subscribers where email_normalized = 'reader@example.org'`;
  assert.deepEqual(await repo.unsubscribe(u), { language: 'en' });
  assert.equal(await repo.unsubscribe(u), null);
  assert.equal((await nl.confirm(token)).state, 'invalid'); // an old confirmation link cannot bring an address back
  const again = await nl.subscribe({ email: 'reader@example.org', language: 'fr' });
  assert.equal(again.state, 'pending');
  const [s] = await sql`select status, language, unsubscribed_at, confirmed_at from newsletter_subscribers where email_normalized = 'reader@example.org'`;
  assert.equal(s.status, 'PENDING'); assert.equal(s.language, 'fr'); assert.equal(s.unsubscribed_at, null); assert.equal(s.confirmed_at, null);
});

test('shared rate limit counter increments per bucket', opts, async () => {
  const rs = createPostgresRateStore(sql);
  assert.equal(await rs.hit('contact:abc', 60000), 1);
  assert.equal(await rs.hit('contact:abc', 60000), 2);
  assert.equal(await rs.hit('contact:def', 60000), 1);
});

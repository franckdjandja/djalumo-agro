// Admin area helpers, without a database.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hasRole, readCookie, sessionCookie, sameSiteRequest, toCsv, isSecret, newSecret, sha256 } from '../lib/admin/security.js';
import { createAdminHandler } from '../lib/admin/handler.js';
import { getConfig } from '../lib/config.js';

test('roles are ordered viewer < editor < owner', () => {
  assert.equal(hasRole('owner', 'editor'), true);
  assert.equal(hasRole('editor', 'editor'), true);
  assert.equal(hasRole('viewer', 'editor'), false);
  assert.equal(hasRole('admin', 'viewer'), false);
});

test('secrets: 256 bits, URL safe, stored as SHA-256', () => {
  const s = newSecret();
  assert.equal(isSecret(s), true); assert.equal(isSecret(s + 'x'), false); assert.equal(isSecret('../etc'), false);
  assert.match(sha256(s), /^[0-9a-f]{64}$/);
});

test('cookie: host only, HttpOnly, Secure, SameSite=Strict, read back', () => {
  const c = sessionCookie('abc', 60);
  assert.match(c, /^__Host-dj_admin=abc; Path=\/; HttpOnly; Secure; SameSite=Strict; Max-Age=60$/);
  assert.equal(readCookie({ headers: { cookie: 'a=1; __Host-dj_admin=xyz; b=2' } }), 'xyz');
  assert.equal(readCookie({ headers: {} }), '');
});

test('same site check: admin header required, foreign origin refused', () => {
  const site = 'https://agro.djalumo.com';
  assert.equal(sameSiteRequest({ headers: { 'x-dj-admin': '1', origin: site } }, site), true);
  assert.equal(sameSiteRequest({ headers: { 'x-dj-admin': '1' } }, site), true);
  assert.equal(sameSiteRequest({ headers: { origin: site } }, site), false);
  assert.equal(sameSiteRequest({ headers: { 'x-dj-admin': '1', origin: 'https://agro.djalumo.com.evil.io' } }, site), false);
});

test('CSV: BOM, quoting, formulas neutralised', () => {
  const csv = toCsv(['a', 'b'], [{ a: '=HYPERLINK("x")', b: 'say "hi"' }, { a: '+237 699', b: null }]);
  assert.ok(csv.startsWith('﻿"a","b"\r\n'));
  assert.match(csv, /"'=HYPERLINK\(""x""\)","say ""hi"""/);
  assert.match(csv, /"'\+237 699",""/);
});

test('without a database the API answers 503, without touching anything', async () => {
  const handler = createAdminHandler({ config: () => getConfig({}), sql: () => { throw new Error('no'); }, mailer: () => ({}), log: { info() {}, error() {} } });
  const res = await new Promise((resolve) => {
    const r = { statusCode: 0, headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { resolve({ status: this.statusCode, body: JSON.parse(b) }); } };
    handler({ method: 'GET', url: '/api/admin?r=me', headers: {} }, r);
  });
  assert.equal(res.status, 503); assert.equal(res.body.error, 'db_not_configured');
});

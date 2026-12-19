// Passwords of the admin area. Only a scrypt hash is stored (salt of 16 bytes, N=32768, r=8, p=1): the password itself
// never reaches the database or the logs. Comparison runs in constant time, and an unknown account costs the same time.
import crypto from 'node:crypto';

const N = 32768, R = 8, P = 1, KEYLEN = 32, MAXMEM = 64 * 1024 * 1024;
export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 128;

const scrypt = (password, salt, n = N, r = R, p = P) => new Promise((resolve, reject) =>
  crypto.scrypt(String(password).normalize('NFKC'), salt, KEYLEN, { N: n, r, p, maxmem: MAXMEM }, (err, key) => (err ? reject(err) : resolve(key))));

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt);
  return `scrypt$${N}$${R}$${P}$${salt.toString('base64url')}$${key.toString('base64url')}`;
}

let dummy;
/** True when the password matches the stored hash. Without a hash, a dummy one is checked so that timing reveals nothing. */
export async function verifyPassword(password, stored) {
  if (typeof password !== 'string' || !password || password.length > PASSWORD_MAX) return false;
  let hash = stored;
  if (!hash) hash = dummy || (dummy = await hashPassword(crypto.randomBytes(18).toString('base64url')));
  const m = /^scrypt\$(\d+)\$(\d+)\$(\d+)\$([A-Za-z0-9_-]+)\$([A-Za-z0-9_-]+)$/.exec(hash);
  if (!m) return false;
  const [n, r, p] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (n < 1024 || n > 1048576 || (n & (n - 1)) !== 0 || r < 1 || r > 32 || p < 1 || p > 16) return false;
  const expected = Buffer.from(m[5], 'base64url');
  let key;
  try { key = await scrypt(password, Buffer.from(m[4], 'base64url'), n, r, p); } catch { return false; }
  return expected.length === key.length && crypto.timingSafeEqual(key, expected) && !!stored;
}

const COMMON = new Set(['motdepasse123', 'password1234', 'azertyuiop12', '123456789012', 'qwertyuiop12', 'djalumoagro2026', 'djalumoagro2027', 'administrateur']);
/** null when the password is acceptable, otherwise the reason (an error code of the API). */
export function passwordProblem(password, { email = '', username = '' } = {}) {
  const pw = String(password || '');
  if (pw.length < PASSWORD_MIN) return 'password_too_short';
  if (pw.length > PASSWORD_MAX) return 'password_too_long';
  const low = pw.toLowerCase();
  const local = String(email).toLowerCase().split('@')[0];
  if (/^(.)\1+$/.test(pw) || COMMON.has(low) || (local.length >= 4 && low.includes(local)) || (username && low.includes(String(username).toLowerCase())) || new Set(pw).size < 5) return 'password_too_weak';
  return null;
}

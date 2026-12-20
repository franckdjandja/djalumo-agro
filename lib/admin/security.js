// Secrets, cookies and roles for the admin area.
// A secret travels once (in the login email or the cookie); the database only ever holds its SHA-256.
import crypto from 'node:crypto';

export const COOKIE = '__Host-dj_admin';
export const LOGIN_TTL_MIN = 15;          // a login link works for 15 minutes, once
export const SESSION_TTL_HOURS = 12;      // a session ends 12 hours after login at the latest
export const SESSION_IDLE_MIN = 120;      // or after 2 hours without activity
// A session opened with a passkey (Face ID, Touch ID, Windows Hello) lasts longer: the device itself proves who logs in.
export const PASSKEY_SESSION_HOURS = 30 * 24; // 30 days at the latest
export const PASSKEY_IDLE_MIN = 7 * 24 * 60;  // or 7 days without activity
export const ROLES = ['viewer', 'editor', 'owner'];

export const newSecret = () => crypto.randomBytes(32).toString('base64url');
export const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
export const isSecret = (s) => typeof s === 'string' && /^[A-Za-z0-9_-]{43}$/.test(s);

/** True when the account's role is at least the required one. */
export function hasRole(role, required) {
  return ROLES.indexOf(role) >= ROLES.indexOf(required) && ROLES.includes(role);
}

export function readCookie(req, name = COOKIE) {
  const raw = String(req.headers.cookie || '');
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return '';
}

export function sessionCookie(value, maxAgeSeconds) {
  return `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAgeSeconds}`;
}
export const clearCookie = () => `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;

/**
 * Requests that change something must come from the admin page itself: a custom header (which a foreign site
 * cannot send without a CORS preflight this API never grants) and, when the browser states it, the site's origin.
 */
export function sameSiteRequest(req, siteUrl) {
  if (req.headers['x-dj-admin'] !== '1') return false;
  const origin = req.headers.origin;
  if (!origin) return true;
  try { return origin === new URL(siteUrl).origin; } catch { return false; }
}

/** CSV for spreadsheets: UTF-8 with BOM, quoted cells, and formula characters neutralised. */
export function toCsv(columns, rows) {
  const cell = (v) => {
    let s = v === null || v === undefined ? '' : v instanceof Date ? v.toISOString() : typeof v === 'object' ? JSON.stringify(v) : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  };
  return '﻿' + [columns.map(cell).join(','), ...rows.map((r) => columns.map((c) => cell(r[c])).join(','))].join('\r\n') + '\r\n';
}

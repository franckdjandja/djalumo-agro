// Where a request comes from: country, region and city given by the network (Vercel geolocation headers), device and
// browser read from the user agent, the page, the first page of the visit, the referring site and the campaign.
// The network address itself is never stored: only a salted hash, as for the rate limits.
import { z } from 'zod';
import { clientIp, clientKey, APP_ORIGINS } from './security.js';

const short = (n) => z.string().max(n * 4).transform((s) => s.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, n)).optional();

/** Optional block sent by the website with each form: never trusted, only trimmed and bounded. */
export const contextSchema = z.object({
  page: short(300),
  landing: short(300),
  ref: short(200),
  utm_source: short(100),
  utm_medium: short(100),
  utm_campaign: short(100)
}).partial().optional();

const decode = (v) => { try { return decodeURIComponent(String(v || '')).trim(); } catch { return String(v || '').trim(); } };
const path = (v) => {
  if (!v) return null;
  try { const u = new URL(v, 'https://local'); return (u.pathname + (u.search || '')).slice(0, 300); } catch { return null; }
};
const host = (v) => {
  if (!v) return null;
  try { return new URL(/^[a-z]+:\/\//i.test(v) ? v : 'https://' + v).hostname.replace(/^www\./, '').slice(0, 200) || null; } catch { return null; }
};

/** Device, browser and system from a user agent: coarse on purpose, enough to read the audience. */
export function parseUserAgent(ua) {
  const s = String(ua || '');
  if (!s) return { device: 'unknown', browser: null, os: null };
  const bot = /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse|curl|wget|python-requests|node-fetch/i.test(s);
  const tablet = /ipad|tablet|(android(?!.*mobile))/i.test(s);
  const mobile = !tablet && /mobi|iphone|ipod|android.*mobile|windows phone/i.test(s);
  const device = bot ? 'bot' : tablet ? 'tablet' : mobile ? 'mobile' : 'desktop';
  const browser = /edg\//i.test(s) ? 'Edge' : /opr\/|opera/i.test(s) ? 'Opera' : /samsungbrowser/i.test(s) ? 'Samsung Internet'
    : /fban|fbav|instagram/i.test(s) ? 'Facebook' : /linkedinapp/i.test(s) ? 'LinkedIn' : /; wv\)/i.test(s) ? 'Android WebView'
    : /firefox|fxios/i.test(s) ? 'Firefox' : /chrome|crios/i.test(s) ? 'Chrome' : /safari/i.test(s) ? 'Safari' : null;
  const os = /windows/i.test(s) ? 'Windows' : /iphone|ipad|ipod/i.test(s) ? 'iOS' : /android/i.test(s) ? 'Android'
    : /mac os x|macintosh/i.test(s) ? 'macOS' : /cros/i.test(s) ? 'ChromeOS' : /linux/i.test(s) ? 'Linux' : null;
  return { device, browser, os };
}

/** Country of the network, as an ISO code, from the hosting platform's headers. */
export function geoFrom(req) {
  const h = req.headers || {};
  const country = String(h['x-vercel-ip-country'] || h['cf-ipcountry'] || '').toUpperCase();
  return {
    geo_country: /^[A-Z]{2}$/.test(country) && country !== 'XX' && country !== 'T1' ? country : null,
    geo_region: decode(h['x-vercel-ip-country-region']).slice(0, 80) || null,
    geo_city: decode(h['x-vercel-ip-city']).slice(0, 80) || null
  };
}

/** Everything known about where a request comes from, ready for request_contexts. */
export function captureContext(req, { salt = 'djalumo', ctx = null, uiLang = null, channel = null } = {}) {
  const h = req.headers || {};
  const ua = parseUserAgent(h['user-agent']);
  const c = ctx || {};
  const referer = h.referer || h.referrer || '';
  const app = h.origin && APP_ORIGINS.includes(h.origin);
  // The site sends its own page; otherwise the Referer header of the request (same site) gives it.
  const page = path(c.page) || path(referer);
  const refHost = host(c.ref);
  return {
    channel: channel || (app ? 'app' : 'web'),
    ip_hash: clientKey(clientIp(req), salt),
    ...geoFrom(req),
    ...ua,
    ui_lang: uiLang === 'fr' || uiLang === 'en' ? uiLang : null,
    page_path: page,
    landing_path: path(c.landing),
    referrer_host: refHost && !/(^|\.)djalumo\.com$/.test(refHost) ? refHost : null,
    utm_source: c.utm_source || null,
    utm_medium: c.utm_medium || null,
    utm_campaign: c.utm_campaign || null
  };
}

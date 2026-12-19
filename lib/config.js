// Server configuration, read from environment variables at call time.
// Secrets never reach the browser: only SITE_URL and TURNSTILE_SITE_KEY are used by the static build.
import crypto from 'node:crypto';

export function getConfig(env = process.env) {
  const list = (v) => String(v || '').split(',').map((s) => s.trim()).filter(Boolean);
  // Email: a Gmail account with an app password works without a domain (GMAIL_USER, GMAIL_APP_PASSWORD);
  // any SMTP server (SMTP_*), Resend or Brevo (EMAIL_API_KEY) once a domain is ready.
  const gmailUser = String(env.GMAIL_USER || '').trim();
  const gmailPass = String(env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '');
  const provider = String(env.EMAIL_PROVIDER || (gmailUser && gmailPass ? 'gmail' : env.SMTP_HOST ? 'smtp' : 'none')).toLowerCase();
  const smtp = provider === 'gmail'
    ? { host: 'smtp.gmail.com', port: 465, secure: true, user: gmailUser, pass: gmailPass }
    : { host: env.SMTP_HOST || '', port: Number(env.SMTP_PORT || 465), secure: env.SMTP_SECURE !== 'false', user: env.SMTP_USER || '', pass: env.SMTP_PASS || '' };
  const mailSecret = gmailPass || env.SMTP_PASS || env.EMAIL_API_KEY || '';
  // The public address of Djalumo Agro receives every form. CONTACT_NOTIFICATION_EMAIL adds a backup mailbox, and a Gmail
  // sending account (GMAIL_USER) keeps a copy too, so a message still arrives if one mailbox is unavailable.
  // Private addresses stay in the host settings.
  const contactEmail = String(env.CONTACT_EMAIL || 'franck.djandja@djalumo.com').trim();
  const notifyTo = [...new Set([contactEmail, ...list(env.CONTACT_NOTIFICATION_EMAIL), gmailUser].filter(Boolean).map((s) => s.toLowerCase()))];
  return {
    databaseUrl: env.DATABASE_URL || env.POSTGRES_URL || '',
    siteUrl: (env.SITE_URL || 'https://agro.djalumo.com').replace(/\/$/, ''),
    allowedOrigins: list(env.ALLOWED_ORIGINS),
    emailProvider: provider,
    emailApiKey: env.EMAIL_API_KEY || '',
    emailFrom: env.EMAIL_FROM || ((provider === 'gmail' || provider === 'smtp') && smtp.user ? 'Djalumo Agro <' + smtp.user + '>' : ''),
    smtp,
    contactEmail,
    notifyTo,
    notifyOnNewsletter: env.NEWSLETTER_NOTIFY === 'true',
    sendSubscriberConfirmation: env.NEWSLETTER_SEND_CONFIRMATION === 'true',
    newsletterProvider: String(env.NEWSLETTER_PROVIDER || 'none').toLowerCase(),
    newsletterProviderKey: env.NEWSLETTER_PROVIDER_KEY || '',
    newsletterListId: env.NEWSLETTER_LIST_ID || '',
    turnstileSecret: env.TURNSTILE_SECRET_KEY || '',
    rateLimitSalt: env.RATE_LIMIT_SALT || 'djalumo',
    minFillMs: Number(env.FORM_MIN_FILL_MS || 2500),
    // PDF reports: requests are confirmed by the requester, then approved by the administrator before anything is sent.
    // On by default as soon as an email provider works; REPORTS_ENABLED=false switches it off.
    reportsEnabled: env.REPORTS_ENABLED ? env.REPORTS_ENABLED === 'true' : provider !== 'none',
    // Link signing key: REPORT_SIGNING_SECRET, or derived from the email secret so that two variables are enough.
    reportSecret: env.REPORT_SIGNING_SECRET || (mailSecret ? crypto.createHmac('sha256', mailSecret).update('djalumo-report-links-v1').digest('base64url') : ''),
    reportAdmin: list(env.REPORT_ADMIN_EMAIL).length ? list(env.REPORT_ADMIN_EMAIL) : notifyTo,
    // A login link for the site's own address (CONTACT_EMAIL) is also sent to these backup mailboxes, because a message
    // sent from a mailbox to itself may never reach its inbox. Default: the backup copy of the forms (CONTACT_NOTIFICATION_EMAIL).
    adminLoginBackup: (list(env.ADMIN_LOGIN_BACKUP_EMAIL).length ? list(env.ADMIN_LOGIN_BACKUP_EMAIL) : list(env.CONTACT_NOTIFICATION_EMAIL)).map((s) => s.toLowerCase()),
    // Newsletter: confirmation by email, then the articles of the day each morning (or the week on Friday).
    // Links in the emails are signed with NEWSLETTER_SIGNING_SECRET, or a key derived from the email secret.
    newsletterSecret: env.NEWSLETTER_SIGNING_SECRET || (mailSecret ? crypto.createHmac('sha256', mailSecret).update('djalumo-newsletter-links-v1').digest('base64url') : ''),
    // Sender of the letter, for example "Djalumo Agro <lettre@djalumo.com>": an alias of the mailbox used to send.
    newsletterFrom: String(env.NEWSLETTER_FROM || '').trim(),
    newsletterHour: Math.min(23, Math.max(0, Number(env.NEWSLETTER_HOUR || 6))),   // first sending hour, Cameroon time
    newsletterBatch: Math.min(500, Math.max(1, Number(env.NEWSLETTER_BATCH || 60))), // emails per run at most
    newsletterCheckLive: env.NEWSLETTER_CHECK_LIVE !== 'false',                    // send an article only once its page answers
    // Scheduled runs (/api/cron): Vercel sends CRON_SECRET as a bearer token when the variable exists.
    cronSecret: env.CRON_SECRET || '',
    reportAdminLang: env.REPORT_ADMIN_LANG === 'en' ? 'en' : 'fr'
  };
}

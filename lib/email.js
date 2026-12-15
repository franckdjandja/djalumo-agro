// Email notifications behind one interface. Providers: smtp, gmail, resend, brevo, console (development), none.
// Credentials come from environment variables only. When a journal is given, every message is recorded (email_messages):
// recipient, subject, reason, related record and the answer of the mail server.
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function table(rows) {
  const tr = rows.filter(([, v]) => v !== null && v !== undefined && v !== '')
    .map(([k, v]) => `<tr><td style="padding:6px 14px 6px 0;color:#6F7C76;font:12px monospace;vertical-align:top;white-space:nowrap">${esc(k)}</td><td style="padding:6px 0;color:#0B100E;font:14px/1.5 system-ui,sans-serif;white-space:pre-wrap">${esc(v)}</td></tr>`).join('');
  return `<table style="border-collapse:collapse">${tr}</table>`;
}
export function layout(title, body) {
  return `<!doctype html><html><body style="margin:0;padding:24px;background:#F4F6F5"><div style="max-width:620px;margin:0 auto;background:#fff;border:1px solid #E1E6E3;border-radius:10px;padding:24px"><p style="margin:0 0 6px;font:11px monospace;letter-spacing:.12em;color:#3E9E6C;text-transform:uppercase">Djalumo Agro</p><h1 style="margin:0 0 18px;font:600 20px system-ui,sans-serif;color:#0B100E">${esc(title)}</h1>${body}</div></body></html>`;
}
const plain = (rows) => rows.filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => `${k}: ${v}`).join('\n');

export function createMailer(cfg, fetchImpl = fetch, log = console, journal = null) {
  let transport = null; // one SMTP connection per function instance, reused for every message (newsletter batches)
  async function smtpTransport(s) {
    if (!transport) {
      const nodemailer = (await import('nodemailer')).default;
      transport = nodemailer.createTransport({ pool: true, maxConnections: 1, maxMessages: 200, host: s.host, port: s.port, secure: s.secure, auth: { user: s.user, pass: s.pass }, connectionTimeout: 10000, greetingTimeout: 8000, socketTimeout: 20000 });
    }
    return transport;
  }
  async function send(message) {
    const r = await deliver(message);
    if (journal && message.to && message.to.length) {
      const m = message.meta || {};
      try {
        await journal({
          category: m.category || 'other', to: message.to.join(', ').slice(0, 1000), subject: String(message.subject || '').slice(0, 300),
          entityType: m.entityType || null, entityId: m.entityId ? String(m.entityId) : null, contactId: m.contactId || null,
          provider: cfg.emailProvider, status: r.skipped ? 'SKIPPED' : r.ok ? 'SENT' : 'FAILED',
          error: r.ok ? null : String(r.reason || r.status || 'refused').slice(0, 300), messageId: r.id ? String(r.id).slice(0, 300) : null,
          attachments: (message.attachments || []).length, bytes: Buffer.byteLength(String(message.html || '')) + (message.attachments || []).reduce((a, x) => a + Math.floor(String(x.content || '').length * 0.75), 0)
        });
      } catch (e) { log.error('[email] journal failed', e && (e.code || e.name)); }
    }
    return r;
  }
  async function deliver({ to, subject, html, text, replyTo, headers, attachments, from }) {
    if (!to || !to.length || cfg.emailProvider === 'none') return { ok: false, skipped: true };
    if (cfg.emailProvider === 'console') { log.info(`[email] ${subject} -> ${to.length} recipient(s)${attachments && attachments.length ? `, ${attachments.length} attachment(s)` : ''}`); return { ok: true }; }
    if (cfg.emailProvider === 'gmail' || cfg.emailProvider === 'smtp') {
      const s = cfg.smtp || {};
      if (!s.host || !s.user || !s.pass) return { ok: false, skipped: true, reason: 'email_not_configured' };
      const mail = {
        from: from || cfg.emailFrom || s.user, to, subject, html, text, replyTo, headers,
        attachments: (attachments || []).map((a) => ({ filename: a.filename, content: Buffer.from(a.content, 'base64'), contentType: a.contentType }))
      };
      // A reused connection may have been closed by the server while the function slept: one new attempt on a fresh one.
      for (let attempt = 0; ; attempt++) {
        try {
          const info = await (await smtpTransport(s)).sendMail(mail);
          return { ok: (info.accepted || []).length > 0, id: info.messageId };
        } catch (e) {
          if (transport) { try { transport.close(); } catch { /* already closed */ } transport = null; }
          if (attempt === 0 && !(e && e.responseCode)) continue;
          log.error('[email] smtp refused', e && (e.responseCode || e.code || e.name));
          return { ok: false, status: (e && e.responseCode) || 0, reason: (e && e.responseCode ? 'smtp_' + e.responseCode : e && e.code) || 'smtp_error' };
        }
      }
    }
    if (!cfg.emailApiKey || !cfg.emailFrom) return { ok: false, skipped: true, reason: 'email_not_configured' };
    let r;
    if (cfg.emailProvider === 'resend') {
      r = await fetchImpl('https://api.resend.com/emails', {
        method: 'POST', signal: AbortSignal.timeout(8000),
        headers: { Authorization: `Bearer ${cfg.emailApiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: from || cfg.emailFrom, to, subject, html, text, reply_to: replyTo, headers, attachments: attachments && attachments.length ? attachments.map((a) => ({ filename: a.filename, content: a.content })) : undefined })
      });
    } else if (cfg.emailProvider === 'brevo') {
      r = await fetchImpl('https://api.brevo.com/v3/smtp/email', {
        method: 'POST', signal: AbortSignal.timeout(8000),
        headers: { 'api-key': cfg.emailApiKey, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ sender: { email: cfg.emailFrom }, to: to.map((email) => ({ email })), subject, htmlContent: html, textContent: text, replyTo: replyTo ? { email: replyTo } : undefined, headers, attachment: attachments && attachments.length ? attachments.map((a) => ({ name: a.filename, content: a.content })) : undefined })
      });
    } else {
      return { ok: false, skipped: true, reason: 'unknown_provider' };
    }
    let id = null;
    try { const j = await r.clone().json(); id = j.id || j.messageId || null; } catch { /* no body */ }
    return { ok: r.ok, status: r.status, id, reason: r.ok ? undefined : 'http_' + r.status };
  }

  /** Logs in to the mail server without sending anything: used by /api/health?mail=verify. */
  async function verify() {
    if (cfg.emailProvider !== 'gmail' && cfg.emailProvider !== 'smtp') return { ok: cfg.emailProvider !== 'none', provider: cfg.emailProvider };
    const s = cfg.smtp || {};
    if (!s.host || !s.user || !s.pass) return { ok: false, reason: 'email_not_configured' };
    try {
      const nodemailer = (await import('nodemailer')).default;
      await nodemailer.createTransport({ host: s.host, port: s.port, secure: s.secure, auth: { user: s.user, pass: s.pass }, connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 10000 }).verify();
      return { ok: true };
    } catch (e) {
      return { ok: false, reason: e && e.responseCode === 535 ? 'login_refused' : (e && (e.code || e.responseCode)) || 'smtp_error' };
    }
  }

  return {
    send,
    verify,
    notifyInquiry(d, at) {
      const rows = [['Name', d.name], ['Email', d.email], ['Organization', d.organization], ['Country', d.country], ['Phone', d.phone], ['Type', d.organizationType], ['Subject', d.subject], ['Message', d.message], ['Language', d.uiLanguage], ['Received', at]];
      return send({ to: cfg.notifyTo, subject: 'New Djalumo Agro website inquiry', html: layout('New Djalumo Agro website inquiry', table(rows)), text: plain(rows), replyTo: d.email, meta: { category: 'form_notification', entityType: 'message', entityId: d.id } });
    },
    notifyDemo(d, at) {
      const rows = [['Name', d.name], ['Email', d.email], ['Organization', d.organization], ['Country', d.country], ['Role', d.role], ['Type', d.organizationType], ['Interest', d.interest], ['Scale', d.scale], ['Contact by', d.contactMethod], ['Phone', d.phone], ['Message', d.message], ['Language', d.uiLanguage], ['Received', at]];
      return send({ to: cfg.notifyTo, subject: 'New Demo Request', html: layout('New Demo Request', table(rows)), text: plain(rows), replyTo: d.email, meta: { category: 'form_notification', entityType: 'demo', entityId: d.id } });
    },
    notifyQuote(d, at) {
      const rows = [['Offer', d.offer], ['Name', d.name], ['Email', d.email], ['Organization', d.organization], ['Country', d.country], ['Phone', d.phone], ['Profile', d.profile], ['Crop', d.crop], ['Budget', d.budget], ['Timing', d.timing], ['Message', d.message], ['Language', d.uiLanguage], ['Received', at]];
      return send({ to: cfg.notifyTo, subject: `Quote request: ${d.offer}`, html: layout('New quote request', table(rows)), text: plain(rows), replyTo: d.email, meta: { category: 'form_notification', entityType: 'quote', entityId: d.id } });
    },
    notifySubscriber(d, at) {
      const rows = [['Email', d.email], ['Language', d.language], ['Frequency', d.frequency], ['Country (network)', d.country], ['Received', at]];
      return send({ to: cfg.notifyTo, subject: 'New newsletter subscriber', html: layout('New newsletter subscriber', table(rows)), text: plain(rows), meta: { category: 'form_notification', entityType: 'newsletter', entityId: d.id } });
    }
  };
}

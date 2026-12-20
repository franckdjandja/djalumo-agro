// PostgreSQL access. Every query is a tagged template: values are always sent as parameters, never concatenated.
import crypto from 'node:crypto';
import postgres from 'postgres';

let shared = null;
export function getSql(url) {
  if (!url) throw Object.assign(new Error('DATABASE_URL is not set'), { code: 'db_not_configured' });
  if (!shared) {
    const local = /@(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(url) || url.includes('host=/');
    shared = postgres(url, { ssl: local ? false : 'require', max: 3, idle_timeout: 20, connect_timeout: 10, prepare: false, onnotice: () => {} });
  }
  return shared;
}

export const CONSENT_TEXT = {
  newsletter: {
    en: 'I agree to receive Djalumo Agro updates and accept the privacy policy.',
    fr: 'J’accepte de recevoir les actualités de Djalumo Agro et la politique de confidentialité.'
  }
};

export function createRepository(sql) {
  return {
    async insertInquiry(d) {
      const [row] = await sql`
        insert into contact_inquiries (name, email, organization, country, phone, organization_type, subject, message, language, consent_at, context_id)
        values (${d.name}, ${d.email}, ${d.organization}, ${d.country}, ${d.phone}, ${d.organizationType}, ${d.subject}, ${d.message}, ${d.uiLanguage}, now(), ${d.contextId || null})
        returning id, created_at`;
      return row;
    },

    async insertDemoRequest(d) {
      const [row] = await sql`
        insert into demo_requests (name, email, organization, country, role, organization_type, interest, scale, contact_method, phone, message, language, consent_at, context_id)
        values (${d.name}, ${d.email}, ${d.organization}, ${d.country}, ${d.role}, ${d.organizationType}, ${d.interest}, ${d.scale}, ${d.contactMethod}, ${d.phone}, ${d.message}, ${d.uiLanguage}, now(), ${d.contextId || null})
        returning id, created_at`;
      return row;
    },

    async insertQuoteRequest(d) {
      const [row] = await sql`
        insert into quote_requests (offer, name, email, organization, country, phone, profile, crop, budget, timing, message, language, consent_at, context_id)
        values (${d.offer}, ${d.name}, ${d.email}, ${d.organization}, ${d.country}, ${d.phone}, ${d.profile}, ${d.crop}, ${d.budget}, ${d.timing}, ${d.message}, ${d.uiLanguage}, now(), ${d.contextId || null})
        returning id, created_at`;
      return row;
    },

    /** Where a request came from (lib/context.js). Returns the id, or null when nothing could be stored. */
    async insertContext(c) {
      if (!c) return null;
      const [row] = await sql`
        insert into request_contexts (channel, ip_hash, geo_country, geo_region, geo_city, device, browser, os, ui_lang, page_path, landing_path, referrer_host, utm_source, utm_medium, utm_campaign)
        values (${c.channel || 'web'}, ${c.ip_hash || null}, ${c.geo_country || null}, ${c.geo_region || null}, ${c.geo_city || null}, ${c.device || null}, ${c.browser || null}, ${c.os || null},
                ${c.ui_lang || null}, ${c.page_path || null}, ${c.landing_path || null}, ${c.referrer_host || null}, ${c.utm_source || null}, ${c.utm_medium || null}, ${c.utm_campaign || null})
        returning id`;
      return row.id;
    },

    /** One click unsubscribe (link or List-Unsubscribe header). Returns the language of the subscriber, or null. */
    async unsubscribe(token) {
      const rows = await sql`
        update newsletter_subscribers set status = 'UNSUBSCRIBED', unsubscribed_at = now(), unsubscribe_reason = 'user', confirm_token_hash = null
        where unsubscribe_token = ${token} and status <> 'UNSUBSCRIBED'
        returning id, language`;
      if (rows.length) await sql`update newsletter_deliveries set status = 'SKIPPED', last_error = 'unsubscribed' where subscriber_id = ${rows[0].id} and status = 'QUEUED'`;
      return rows.length ? { language: rows[0].language } : null;
    },

    async insertReportRequest(q, summary) {
      const [row] = await sql`
        insert into report_requests (ref, name, email, phone, profile, place, report_lang, ui_lang, crop, plan_input, plan_summary, consent_at, context_id)
        values (${q.ref}, ${q.name}, ${q.email}, ${q.phone}, ${q.profile}, ${q.place}, ${q.lang}, ${q.ui}, ${q.input.crop}, ${sql.json(q.input)}, ${sql.json(summary || {})}, now(), ${q.contextId || null})
        returning id`;
      return row;
    },

    /** 'confirmed' the first time, 'already' afterwards, 'missing' when the request was never stored. */
    async confirmReport(ref) {
      const rows = await sql`update report_requests set status = 'PENDING_REVIEW', confirmed_at = now() where ref = ${ref} and status = 'PENDING_EMAIL' returning id`;
      if (rows.length) return 'confirmed';
      const [row] = await sql`select status from report_requests where ref = ${ref}`;
      return row ? 'already' : 'missing';
    },

    /** Single use decision: 'ok', 'missing', or the status already recorded ('SENT' or 'REFUSED'). */
    async decideReport(ref, status) {
      const rows = await sql`update report_requests set status = ${status}, decided_at = now() where ref = ${ref} and status in ('PENDING_EMAIL', 'PENDING_REVIEW') returning id`;
      if (rows.length) return 'ok';
      const [row] = await sql`select status from report_requests where ref = ${ref}`;
      return row ? row.status : 'missing';
    },

    /** Puts an approved request back in review when the report email could not be sent. */
    async reopenReport(ref) {
      await sql`update report_requests set status = 'PENDING_REVIEW', decided_at = null where ref = ${ref} and status = 'SENT'`;
    },

    async reportStatus(ref) {
      const [row] = await sql`select status from report_requests where ref = ${ref}`;
      return row ? row.status : null;
    },

    // Documents ---------------------------------------------------------------------------------------------------
    /** Records a generated PDF. The copy delivered to the person is kept byte for byte; other copies keep their fingerprint. */
    async recordDocument({ ref, purpose, lang, fileName, pages, buffer, keep = false, createdBy = null }) {
      const [r] = await sql`select id from report_requests where ref = ${ref}`;
      if (!r) return null;
      const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
      const [doc] = await sql`
        insert into documents (report_id, ref, purpose, lang, file_name, pages, bytes, sha256, content, created_by)
        values (${r.id}, ${ref}, ${purpose}, ${lang}, ${fileName}, ${pages || null}, ${buffer.length}, ${sha256}, ${keep ? buffer : null}, ${createdBy})
        returning id`;
      await sql`insert into document_events (report_id, document_id, event, detail) values (${r.id}, ${doc.id}, 'generated', ${sql.json({ purpose, pages: pages || null, bytes: buffer.length })})`;
      if (purpose === 'delivery') await sql`update report_requests set delivered_document_id = ${doc.id} where id = ${r.id}`;
      return { id: doc.id, reportId: r.id, sha256 };
    },
    /** emailed, downloaded, previewed or admin_download, with where it came from. */
    async documentEvent({ ref, documentId = null, event, contextId = null, actorId = null, detail = {} }) {
      const [r] = await sql`select id from report_requests where ref = ${ref}`;
      if (!r) return false;
      await sql`insert into document_events (report_id, document_id, event, context_id, actor_id, detail) values (${r.id}, ${documentId}, ${event}, ${contextId}, ${actorId}, ${sql.json(detail)})`;
      return true;
    },
    /** The PDF exactly as it was delivered, when it was kept. */
    async deliveredDocument(ref) {
      const [d] = await sql`select d.id, d.file_name, d.content, d.sha256 from report_requests r join documents d on d.id = r.delivered_document_id where r.ref = ${ref} and d.content is not null`;
      return d || null;
    },

    /** Anonymous use of the Season Planner. */
    async insertPlannerRun(p) {
      await sql`
        insert into planner_runs (session_hash, crop, product, mode, area_ha, capital, currency, water, system, land, market, start_month, state, ui_lang, geo_country, device, channel)
        values (${p.session_hash || null}, ${p.crop}, ${p.product || null}, ${p.mode}, ${p.area_ha ?? null}, ${p.capital ?? null}, ${p.currency || null}, ${p.water || null}, ${p.system || null},
                ${p.land || null}, ${p.market || null}, ${p.start_month || null}, ${p.state || null}, ${p.ui_lang || null}, ${p.geo_country || null}, ${p.device || null}, ${p.channel || 'web'})`;
    },

    async ping() { await sql`select 1`; return true; }
  };
}

/** Journal of every email sent (see createMailer). */
export function createEmailJournal(sql) {
  return async (m) => {
    await sql`
      insert into email_messages (category, to_email, contact_id, subject, entity_type, entity_id, provider, status, error, message_id, attachments, bytes)
      values (${m.category}, ${m.to}, ${m.contactId}, ${m.subject}, ${m.entityType}, ${m.entityId}, ${m.provider}, ${m.status}, ${m.error}, ${m.messageId}, ${m.attachments}, ${m.bytes})`;
  };
}

/** Rate limit counters shared by every serverless instance. */
export function createPostgresRateStore(sql) {
  return {
    async hit(bucket, windowMs) {
      const secs = Math.ceil(windowMs / 1000);
      const [r] = await sql`
        insert into rate_limits (bucket, count, expires_at) values (${bucket}, 1, now() + make_interval(secs => ${secs}))
        on conflict (bucket) do update set
          count = case when rate_limits.expires_at < now() then 1 else rate_limits.count + 1 end,
          expires_at = case when rate_limits.expires_at < now() then excluded.expires_at else rate_limits.expires_at end
        returning count`;
      if (Math.random() < 0.02) sql`delete from rate_limits where expires_at < now() - interval '1 hour'`.catch(() => {});
      return r.count;
    },
    /** The current count of a bucket, without adding to it. */
    async count(bucket) {
      const [r] = await sql`select count from rate_limits where bucket = ${bucket} and expires_at > now()`;
      return r ? r.count : 0;
    }
  };
}

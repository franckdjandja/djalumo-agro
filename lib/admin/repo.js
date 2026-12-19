// Every query of the admin area. Values are always parameters; table names only ever come from KINDS.
export const INQUIRY = ['NEW', 'CONTACTED', 'IN_PROGRESS', 'COMPLETED', 'ARCHIVED'];
export const KINDS = {
  message:    { table: 'contact_inquiries',      statuses: INQUIRY, settable: INQUIRY },
  demo:       { table: 'demo_requests',          statuses: INQUIRY, settable: INQUIRY },
  quote:      { table: 'quote_requests',         statuses: INQUIRY, settable: INQUIRY },
  // Reports are decided from the review link of the email, which generates and sends the PDF: read only here.
  report:     { table: 'report_requests',        statuses: ['PENDING_EMAIL', 'PENDING_REVIEW', 'SENT', 'REFUSED'], settable: [] },
  // A subscription can be ended on request; only the person can give consent again.
  newsletter: { table: 'newsletter_subscribers', statuses: ['SUBSCRIBED', 'UNSUBSCRIBED', 'PENDING'], settable: ['UNSUBSCRIBED'] }
};
export const NOTE_TYPES = ['person', ...Object.keys(KINDS)];
export const PAGE_SIZE = 25;

const HIDDEN = new Set(['password_hash', 'email_normalized', 'unsubscribe_token', 'confirm_token_hash', 'context_id', 'last_context_id', 'delivered_document_id', 'ip_hash']);
const clean = (row) => Object.fromEntries(Object.entries(row).filter(([k]) => !HIDDEN.has(k)));
const like = (q) => '%' + String(q).replace(/[\\%_]/g, (c) => '\\' + c) + '%';

export function createAdminRepository(sql) {
  /** Runs fn in a transaction where the database knows who acts (read by the audit triggers). */
  async function asActor(actor, fn) {
    return sql.begin(async (tx) => {
      await tx`select set_config('app.actor_id', ${actor ? actor.id : ''}, true), set_config('app.actor_email', ${actor ? actor.email : ''}, true)`;
      return fn(tx);
    });
  }
  async function audit(db, actor, action, entityType, entityId, detail = {}, ipHash = null) {
    await db`insert into audit_log (actor_id, actor_email, action, entity_type, entity_id, detail, ip_hash)
             values (${actor ? actor.id : null}, ${actor ? actor.email : null}, ${action}, ${entityType}, ${entityId === null || entityId === undefined ? null : String(entityId)}, ${db.json(detail)}, ${ipHash})`;
  }
  const paged = (page) => { const p = Math.max(1, Math.min(10000, Number(page) || 1)); return { p, offset: (p - 1) * PAGE_SIZE }; };

  return {
    audit: (actor, action, entityType, entityId, detail, ipHash) => audit(sql, actor, action, entityType, entityId, detail, ipHash),

    // Authentication -------------------------------------------------------------------------
    async activeAdmin(email) {
      const [a] = await sql`select id, email, role, display_name from admin_users where email = ${email} and active`;
      return a || null;
    },
    async createLoginToken(adminId, tokenHash, ipHash, ttlMin) {
      await sql`insert into admin_login_tokens (admin_id, token_hash, expires_at, ip_hash)
                values (${adminId}, ${tokenHash}, now() + make_interval(mins => ${ttlMin}), ${ipHash})`;
    },
    /** Single use: the token is marked used in the same statement that checks it. */
    async consumeLoginToken(tokenHash) {
      const [a] = await sql`
        with t as (update admin_login_tokens set used_at = now()
                   where token_hash = ${tokenHash} and used_at is null and expires_at > now() returning admin_id)
        select u.id, u.email, u.role, u.display_name, u.username, u.must_change_password, (u.password_hash is not null) as has_password from t join admin_users u on u.id = t.admin_id where u.active`;
      return a || null;
    },
    /** method: 'link' (email) or 'passkey'; idleMin overrides the default idle limit for this session. */
    async createSession(admin, tokenHash, hours, ipHash, userAgent, method = 'link', idleMin = null) {
      const [s] = await sql`insert into admin_sessions (admin_id, token_hash, expires_at, ip_hash, user_agent, method, idle_min)
                            values (${admin.id}, ${tokenHash}, now() + make_interval(hours => ${hours}), ${ipHash}, ${String(userAgent || '').slice(0, 300) || null}, ${method}, ${idleMin})
                            returning id`;
      await sql`update admin_users set last_login_at = now() where id = ${admin.id}`;
      return s.id;
    },
    /** A live session of an active account, idle for less than idleMin. Refreshes last_seen_at at most once a minute. */
    async session(tokenHash, idleMin) {
      const [s] = await sql`
        select s.id as session_id, s.last_seen_at, s.method, u.id, u.email, u.role, u.display_name, u.username, u.must_change_password, (u.password_hash is not null) as has_password
        from admin_sessions s join admin_users u on u.id = s.admin_id
        where s.token_hash = ${tokenHash} and s.revoked_at is null and s.expires_at > now()
          and s.last_seen_at > now() - make_interval(mins => coalesce(s.idle_min, ${idleMin})) and u.active`;
      if (!s) return null;
      if (Date.now() - new Date(s.last_seen_at).getTime() > 60000) await sql`update admin_sessions set last_seen_at = now() where id = ${s.session_id}`;
      return { sessionId: s.session_id, method: s.method,
        admin: { id: s.id, email: s.email, role: s.role, display_name: s.display_name, username: s.username, must_change_password: s.must_change_password, has_password: s.has_password } };
    },
    async revokeSession(sessionId, adminId = null) {
      const rows = adminId
        ? await sql`update admin_sessions set revoked_at = now() where id = ${sessionId} and admin_id = ${adminId} and revoked_at is null returning id`
        : await sql`update admin_sessions set revoked_at = now() where id = ${sessionId} and revoked_at is null returning id`;
      return rows.length > 0;
    },
    async revokeOtherSessions(adminId, keepId) {
      const rows = await sql`update admin_sessions set revoked_at = now() where admin_id = ${adminId} and id <> ${keepId} and revoked_at is null returning id`;
      return rows.length;
    },
    async sessions(adminId) {
      return sql`select id, created_at, last_seen_at, expires_at, revoked_at, user_agent, method,
                        (revoked_at is null and expires_at > now()) as live
                 from admin_sessions where admin_id = ${adminId} order by created_at desc limit 20`;
    },
    async purgeExpired() { await sql`select purge_expired()`; },

    // Passwords ------------------------------------------------------------------------------
    /** The active account for an identifier (email or username), with its password hash, or null. */
    async adminForPassword(identifier) {
      const [a] = await sql`select id, email, role, display_name, username, password_hash, must_change_password from admin_users
                            where active and (email = ${identifier} or username = ${identifier}) limit 1`;
      return a || null;
    },
    async passwordHash(adminId) {
      const [a] = await sql`select password_hash from admin_users where id = ${adminId}`;
      return a ? a.password_hash : null;
    },
    /** Sets a password. mustChange: given by an owner, to be replaced at the next login; the person's sessions then close. */
    async setPassword(actor, adminId, hash, { mustChange = false, keepSession = null } = {}) {
      return asActor(actor, async (tx) => {
        const rows = await tx`update admin_users set password_hash = ${hash}, password_changed_at = now(), must_change_password = ${mustChange}
                              where id = ${adminId} returning id`;
        if (!rows.length) return false;
        if (keepSession) await tx`update admin_sessions set revoked_at = now() where admin_id = ${adminId} and id <> ${keepSession} and revoked_at is null`;
        else if (actor.id !== adminId) await tx`update admin_sessions set revoked_at = now() where admin_id = ${adminId} and revoked_at is null`;
        await audit(tx, actor, actor.id === adminId ? 'auth.password_changed' : 'admin.password_set', 'admin', adminId, { temporary: mustChange });
        return true;
      });
    },

    // Passkeys -------------------------------------------------------------------------------
    async createChallenge(kind, challenge, adminId, ipHash, ttlMin = 5) {
      await sql`insert into admin_webauthn_challenges (admin_id, kind, challenge, expires_at, ip_hash)
                values (${adminId}, ${kind}, ${challenge}, now() + make_interval(mins => ${ttlMin}), ${ipHash})`;
    },
    /** Single use: true only the first time a live challenge of this kind (and this account) is presented. */
    async consumeChallenge(kind, challenge, adminId = null) {
      const rows = await sql`update admin_webauthn_challenges set used_at = now()
                             where challenge = ${challenge} and kind = ${kind} and used_at is null and expires_at > now()
                               and admin_id is not distinct from ${adminId}
                             returning id`;
      return rows.length > 0;
    },
    async passkeys(adminId) {
      return sql`select id, credential_id, transports, name, device_type, backed_up, created_at, last_used_at
                 from admin_passkeys where admin_id = ${adminId} and revoked_at is null order by created_at`;
    },
    async passkeyCount(adminId) {
      const [r] = await sql`select count(*)::int as n from admin_passkeys where admin_id = ${adminId} and revoked_at is null`;
      return r.n;
    },
    /** The live passkey with this credential id and its active account, or null. */
    async passkeyByCredential(credentialId) {
      const [r] = await sql`
        select p.id as passkey_id, p.credential_id, p.public_key, p.sign_count, p.transports,
               u.id, u.email, u.role, u.display_name, u.username, u.must_change_password, (u.password_hash is not null) as has_password
        from admin_passkeys p join admin_users u on u.id = p.admin_id
        where p.credential_id = ${credentialId} and p.revoked_at is null and u.active`;
      if (!r) return null;
      return {
        passkey: { id: r.passkey_id, credentialId: r.credential_id, publicKey: new Uint8Array(r.public_key), counter: Number(r.sign_count), transports: r.transports || [] },
        admin: { id: r.id, email: r.email, role: r.role, display_name: r.display_name, username: r.username, must_change_password: r.must_change_password, has_password: r.has_password }
      };
    },
    async addPasskey(adminId, k) {
      const [r] = await sql`insert into admin_passkeys (admin_id, credential_id, public_key, sign_count, transports, device_type, backed_up, name)
                            values (${adminId}, ${k.credentialId}, ${Buffer.from(k.publicKey)}, ${k.counter || 0}, ${k.transports || []}, ${k.deviceType || null}, ${!!k.backedUp}, ${k.name || ''})
                            returning id`;
      return r.id;
    },
    async usePasskey(id, counter, backedUp) {
      await sql`update admin_passkeys set sign_count = greatest(sign_count, ${counter}), backed_up = ${!!backedUp}, last_used_at = now() where id = ${id}`;
    },
    async removePasskey(id, adminId) {
      const rows = await sql`update admin_passkeys set revoked_at = now() where id = ${id} and admin_id = ${adminId} and revoked_at is null returning id`;
      return rows.length > 0;
    },

    // Overview ------------------------------------------------------------------------------
    async overview() {
      const [counts] = await sql`
        select
          (select count(*) from contact_inquiries)::int as message_total,
          (select count(*) from contact_inquiries where status = 'NEW')::int as message_new,
          (select count(*) from demo_requests)::int as demo_total,
          (select count(*) from demo_requests where status = 'NEW')::int as demo_new,
          (select count(*) from quote_requests)::int as quote_total,
          (select count(*) from quote_requests where status = 'NEW')::int as quote_new,
          (select count(*) from report_requests)::int as report_total,
          (select count(*) from report_requests where status = 'PENDING_REVIEW')::int as report_new,
          (select count(*) from newsletter_subscribers where status = 'SUBSCRIBED')::int as newsletter_total,
          (select count(*) from newsletter_subscribers where status = 'SUBSCRIBED' and created_at > now() - interval '30 days')::int as newsletter_new,
          (select count(*) from contacts where erased_at is null)::int as contacts_total,
          (select count(*) from admin_inbox where created_at > now() - interval '30 days')::int as last30,
          (select count(*) from newsletter_subscribers where status = 'PENDING')::int as newsletter_pending,
          (select count(*) from newsletter_deliveries where status = 'SENT' and sent_at > now() - interval '30 days')::int as newsletter_sent30,
          (select count(*) from newsletter_clicks where clicked_at > now() - interval '30 days')::int as newsletter_clicks30,
          (select count(*) from newsletter_deliveries where status = 'QUEUED')::int as newsletter_queue,
          (select count(*) from documents)::int as documents_total,
          (select count(*) from document_events where event = 'downloaded' and at > now() - interval '30 days')::int as downloads30,
          (select count(*) from planner_runs where created_at > now() - interval '30 days')::int as planner30,
          (select count(*) from email_messages where created_at > now() - interval '30 days')::int as emails30,
          (select count(*) from email_messages where status = 'FAILED' and created_at > now() - interval '30 days')::int as emails_failed30`;
      const weeks = await sql`
        select to_char(w, 'YYYY-MM-DD') as week, coalesce(n, 0)::int as count
        from generate_series(date_trunc('week', now()) - interval '11 weeks', date_trunc('week', now()), interval '1 week') w
        left join (select date_trunc('week', created_at) as wk, count(*) as n from admin_inbox
                   where created_at >= date_trunc('week', now()) - interval '11 weeks' group by 1) x on x.wk = w
        order by w`;
      const recent = await sql`select kind, id, created_at, status, name, email, topic, geo_country from admin_inbox order by created_at desc limit 8`;
      // Countries seen by the network over 90 days: forms (people) and Season Planner use (anonymous).
      const countries = await sql`
        select geo_country as country, sum(forms)::int as forms, sum(plans)::int as plans from (
          select geo_country, count(*) as forms, 0 as plans from admin_inbox where geo_country is not null and created_at > now() - interval '90 days' group by 1
          union all select geo_country, 0, count(*) from planner_runs where geo_country is not null and created_at > now() - interval '90 days' group by 1
        ) x group by 1 order by sum(forms) + sum(plans) desc limit 10`;
      const [lastIssue] = await sql`select id, number, kind, edition_date, status, recipients, sent, clicks from newsletter_issues order by created_at desc limit 1`;
      const hot = await sql`select id, email, full_name, organization, score, level, last_seen_at from admin_contacts where erased_at is null and level = 'hot' order by score desc, last_seen_at desc limit 5`;
      return { counts, weeks, recent, countries, lastIssue: lastIssue || null, hot };
    },

    // Submissions ---------------------------------------------------------------------------
    async inbox({ kind, status, q, page }) {
      const { p, offset } = paged(page);
      const where = sql`where true
        ${kind ? sql`and kind = ${kind}` : sql``}
        ${status ? sql`and status = ${status}` : sql``}
        ${q ? sql`and (name ilike ${like(q)} or email ilike ${like(q)} or organization ilike ${like(q)} or topic ilike ${like(q)})` : sql``}`;
      const [{ total }] = await sql`select count(*)::int as total from admin_inbox ${where}`;
      const rows = await sql`select kind, id, created_at, status, name, email, organization, country, topic, preview, geo_country, geo_city
                             from admin_inbox ${where} order by created_at desc limit ${PAGE_SIZE} offset ${offset}`;
      return { rows, total, page: p, pageSize: PAGE_SIZE };
    },
    async item(kind, id) {
      const k = KINDS[kind];
      const [row] = await sql`select * from ${sql(k.table)} where id = ${id}`;
      if (!row) return null;
      const contact = row.contact_id ? (await sql`select * from admin_contacts where id = ${row.contact_id}`)[0] || null : null;
      const others = row.contact_id ? await sql`select kind, id, created_at, status, topic from admin_inbox where contact_id = ${row.contact_id} and id <> ${id} order by created_at desc` : [];
      const notes = await sql`select n.id, n.body, n.created_at, a.email as author from notes n left join admin_users a on a.id = n.author_id
                              where n.entity_type = ${kind} and n.entity_id = ${id} order by n.created_at desc`;
      const history = await sql`select at, actor_email, action, detail from audit_log where entity_type = ${kind} and entity_id = ${id} order by at desc limit 50`;
      const [context] = row.context_id ? await sql`select created_at, channel, geo_country, geo_region, geo_city, device, browser, os, ui_lang, page_path, landing_path, referrer_host, utm_source, utm_medium, utm_campaign from request_contexts where id = ${row.context_id}` : [];
      const extra = {};
      if (kind === 'report') {
        extra.documents = await sql`select id, purpose, lang, file_name, pages, bytes, sha256, created_at, (content is not null) as kept from documents where report_id = ${id} order by created_at`;
        extra.events = await sql`select e.at, e.event, e.detail, a.email as actor, rc.geo_country, rc.geo_city, rc.device from document_events e
                                 left join admin_users a on a.id = e.actor_id left join request_contexts rc on rc.id = e.context_id where e.report_id = ${id} order by e.at`;
        extra.emails = await sql`select created_at, category, to_email, subject, status, error from email_messages where entity_type = 'report' and entity_id = ${row.ref} order by created_at`;
      }
      if (kind === 'newsletter') {
        extra.deliveries = await sql`select d.id, d.kind, d.issue_id, d.status, d.queued_at, d.sent_at, d.attempts, d.last_error, d.clicks, d.language, i.number, i.kind as issue_kind,
                                            case when d.language = 'fr' then i.subject_fr else i.subject_en end as subject
                                     from newsletter_deliveries d left join newsletter_issues i on i.id = d.issue_id where d.subscriber_id = ${id} order by d.queued_at desc limit 100`;
        extra.clicks = await sql`select k.clicked_at, k.path, k.geo_country, k.device from newsletter_clicks k join newsletter_deliveries d on d.id = k.delivery_id
                                 where d.subscriber_id = ${id} order by k.clicked_at desc limit 50`;
      }
      return { kind, record: clean(row), contact: contact && clean(contact), others, notes, history, statuses: k.statuses, settable: k.settable, context: context || null, ...extra };
    },
    async setStatus(actor, kind, id, status) {
      const k = KINDS[kind];
      return asActor(actor, async (tx) => {
        const rows = kind === 'newsletter'
          ? await tx`update newsletter_subscribers set status = ${status}, unsubscribed_at = coalesce(unsubscribed_at, now()), unsubscribe_reason = 'admin', confirm_token_hash = null where id = ${id} and status <> ${status} returning id`
          : await tx`update ${tx(k.table)} set status = ${status} where id = ${id} returning id`;
        return rows.length > 0;
      });
    },
    async exists(kind, id) {
      if (kind === 'person') return (await sql`select 1 from contacts where id = ${id}`).length > 0;
      return (await sql`select 1 from ${sql(KINDS[kind].table)} where id = ${id}`).length > 0;
    },
    async addNote(actor, entityType, entityId, body) {
      return asActor(actor, async (tx) => {
        const [n] = await tx`insert into notes (entity_type, entity_id, author_id, body) values (${entityType}, ${entityId}, ${actor.id}, ${body}) returning id, created_at`;
        await audit(tx, actor, 'note.add', entityType, entityId, { note: n.id });
        return n;
      });
    },

    // People --------------------------------------------------------------------------------
    async contacts({ q, page }) {
      const { p, offset } = paged(page);
      const where = sql`where erased_at is null ${q ? sql`and (full_name ilike ${like(q)} or email ilike ${like(q)} or organization ilike ${like(q)})` : sql``}`;
      const [{ total }] = await sql`select count(*)::int as total from contacts ${where}`;
      const rows = await sql`select id, email, full_name, organization, country, geo_country, language, submissions, last_submission_at, subscribed, first_seen_at, score, level
                             from admin_contacts ${where} order by last_seen_at desc limit ${PAGE_SIZE} offset ${offset}`;
      return { rows, total, page: p, pageSize: PAGE_SIZE };
    },
    async contact(id) {
      const [c] = await sql`select * from admin_contacts where id = ${id}`;
      if (!c) return null;
      const submissions = await sql`select kind, id, created_at, status, topic, preview from admin_inbox where contact_id = ${id} order by created_at desc`;
      const notes = await sql`select n.id, n.body, n.created_at, a.email as author from notes n left join admin_users a on a.id = n.author_id
                              where n.entity_type = 'person' and n.entity_id = ${id} order by n.created_at desc`;
      const history = await sql`select at, actor_email, action, detail from audit_log where entity_type = 'person' and entity_id = ${id} order by at desc limit 50`;
      const timeline = await sql`select at, type, subtype, title, detail, ref_type, ref_id from contact_timeline where contact_id = ${id} order by at desc limit 200`;
      const [engagement] = await sql`select quotes, demos, reports, messages, subscriber, clicks, score from contact_engagement where contact_id = ${id}`;
      const places = await sql`
        select rc.geo_country, rc.geo_city, rc.device, rc.browser, rc.os, rc.referrer_host, rc.utm_source, rc.utm_campaign, rc.created_at
        from request_contexts rc where rc.id in (
          select context_id from contact_inquiries where contact_id = ${id} union select context_id from demo_requests where contact_id = ${id}
          union select context_id from quote_requests where contact_id = ${id} union select context_id from newsletter_subscribers where contact_id = ${id}
          union select context_id from report_requests where contact_id = ${id}) order by rc.created_at desc limit 20`;
      return { contact: clean(c), submissions, notes, history, timeline, engagement: engagement || null, places };
    },
    async erase(actor, id, ipHash) {
      return asActor(actor, async (tx) => {
        const [r] = await tx`select erase_contact(${id}) as done`;
        if (r.done) await audit(tx, actor, 'person.erase', 'person', id, {}, ipHash);
        return r.done;
      });
    },
    async subscribers({ status, q, page }) {
      const { p, offset } = paged(page);
      const where = sql`where s.email not like 'erased-%' ${status ? sql`and s.status = ${status}` : sql``} ${q ? sql`and s.email ilike ${like(q)}` : sql``}`;
      const [{ total }] = await sql`select count(*)::int as total from newsletter_subscribers s ${where}`;
      const rows = await sql`select s.id, s.email, s.status, s.language, s.frequency, s.source, s.consent_at, s.confirmed_at, s.created_at, s.unsubscribed_at,
                                    s.unsubscribe_reason, s.sends, s.clicks, s.last_sent_at, s.failures, s.contact_id, rc.geo_country, rc.geo_city, rc.device
                             from newsletter_subscribers s left join request_contexts rc on rc.id = s.context_id ${where} order by s.created_at desc limit ${PAGE_SIZE} offset ${offset}`;
      return { rows, total, page: p, pageSize: PAGE_SIZE };
    },

    /** Rows for a CSV export (at most 50 000). */
    async exportRows(what) {
      if (what === 'contacts') return { columns: ['email', 'full_name', 'organization', 'country', 'phone', 'language', 'submissions', 'subscribed', 'first_seen_at', 'last_seen_at'],
        rows: await sql`select * from admin_contacts where erased_at is null order by last_seen_at desc limit 50000` };
      if (what === 'subscribers') return { columns: ['email', 'status', 'language', 'frequency', 'consent_at', 'confirmed_at', 'created_at', 'unsubscribed_at', 'unsubscribe_reason', 'sends', 'clicks', 'last_sent_at', 'geo_country'],
        rows: await sql`select s.*, rc.geo_country from newsletter_subscribers s left join request_contexts rc on rc.id = s.context_id where s.email not like 'erased-%' order by s.created_at desc limit 50000` };
      if (what === 'emails') return { columns: ['created_at', 'category', 'to_email', 'subject', 'status', 'error', 'entity_type', 'entity_id', 'attachments'],
        rows: await sql`select * from email_messages order by created_at desc limit 50000` };
      if (what === 'planner') return { columns: ['created_at', 'crop', 'product', 'mode', 'area_ha', 'capital', 'currency', 'water', 'system', 'land', 'market', 'start_month', 'state', 'ui_lang', 'geo_country', 'device', 'channel'],
        rows: await sql`select * from planner_runs order by created_at desc limit 50000` };
      if (what === 'documents') return { columns: ['created_at', 'ref', 'name', 'email', 'crop', 'purpose', 'lang', 'pages', 'bytes', 'sha256', 'downloads'],
        rows: await sql`select d.created_at, d.ref, r.name, r.email, r.crop, d.purpose, d.lang, d.pages, d.bytes, d.sha256, r.downloads from documents d join report_requests r on r.id = d.report_id order by d.created_at desc limit 50000` };
      return { columns: ['kind', 'created_at', 'status', 'name', 'email', 'organization', 'country', 'geo_country', 'geo_city', 'language', 'topic', 'preview'],
        rows: await sql`select * from admin_inbox order by created_at desc limit 50000` };
    },

    // Newsletter ------------------------------------------------------------------------------
    async newsletterOverview() {
      const [stats] = await sql`
        select
          count(*) filter (where status = 'SUBSCRIBED')::int as subscribed,
          count(*) filter (where status = 'SUBSCRIBED' and frequency = 'daily')::int as daily,
          count(*) filter (where status = 'SUBSCRIBED' and frequency = 'weekly')::int as weekly,
          count(*) filter (where status = 'PENDING')::int as pending,
          count(*) filter (where status = 'UNSUBSCRIBED' and coalesce(unsubscribe_reason, 'user') <> 'bounce')::int as unsubscribed,
          count(*) filter (where unsubscribe_reason = 'bounce')::int as bounced,
          count(*) filter (where status = 'SUBSCRIBED' and language = 'fr')::int as fr,
          count(*) filter (where status = 'SUBSCRIBED' and language = 'en')::int as en
        from newsletter_subscribers where email not like 'erased-%'`;
      const [flow] = await sql`
        select (select count(*) from newsletter_deliveries where status = 'SENT' and sent_at > now() - interval '30 days')::int as sent30,
               (select count(*) from newsletter_deliveries where status = 'FAILED' and queued_at > now() - interval '30 days')::int as failed30,
               (select count(distinct delivery_id) from newsletter_clicks where clicked_at > now() - interval '30 days')::int as clicked30,
               (select count(*) from newsletter_clicks where clicked_at > now() - interval '30 days')::int as clicks30`;
      const queue = await sql`select kind, count(*)::int as n, min(not_before) as next from newsletter_deliveries where status = 'QUEUED' group by kind order by kind`;
      const issues = await sql`select id, number, kind, edition_date, subject_fr, subject_en, status, recipients, sent, failed, clicks, created_at, completed_at,
                                      jsonb_array_length(articles)::int as articles
                               from newsletter_issues order by created_at desc limit 30`;
      return { stats, flow, queue, issues };
    },
    async issue(id) {
      const [issue] = await sql`select i.*, a.email as created_by_email from newsletter_issues i left join admin_users a on a.id = i.created_by where i.id = ${id}`;
      if (!issue) return null;
      const deliveries = await sql`select d.id, d.email, d.language, d.status, d.sent_at, d.attempts, d.last_error, d.clicks, d.first_click_at, s.contact_id, s.id as subscriber_id
                                   from newsletter_deliveries d join newsletter_subscribers s on s.id = d.subscriber_id where d.issue_id = ${id} order by d.sent_at desc nulls last, d.email limit 500`;
      const paths = await sql`select k.path, count(*)::int as clicks, count(distinct k.delivery_id)::int as readers from newsletter_clicks k join newsletter_deliveries d on d.id = k.delivery_id
                              where d.issue_id = ${id} group by k.path order by clicks desc`;
      return { issue, deliveries, paths };
    },
    async cancelIssue(actor, id) {
      return asActor(actor, async (tx) => {
        const rows = await tx`update newsletter_issues set status = 'CANCELLED' where id = ${id} and status in ('QUEUED', 'SENDING') returning id`;
        if (!rows.length) return false;
        await tx`update newsletter_deliveries set status = 'SKIPPED', last_error = 'cancelled' where issue_id = ${id} and status = 'QUEUED'`;
        await audit(tx, actor, 'newsletter.cancel', 'newsletter_issue', id, {});
        return true;
      });
    },

    // Documents --------------------------------------------------------------------------------
    async documents({ q, page }) {
      const { p, offset } = paged(page);
      const where = sql`where true ${q ? sql`and (r.name ilike ${like(q)} or r.email ilike ${like(q)} or d.ref ilike ${like(q)} or r.crop ilike ${like(q)})` : sql``}`;
      const [{ total }] = await sql`select count(*)::int as total from documents d join report_requests r on r.id = d.report_id ${where}`;
      const rows = await sql`
        select d.id, d.created_at, d.ref, d.purpose, d.lang, d.file_name, d.pages, d.bytes, (d.content is not null) as kept, r.id as report_id, r.name, r.email, r.crop, r.status,
               r.downloads, r.last_download_at, rc.geo_country,
               (select count(*) from document_events e where e.document_id = d.id and e.event = 'emailed')::int as emailed
        from documents d join report_requests r on r.id = d.report_id left join request_contexts rc on rc.id = r.context_id
        ${where} order by d.created_at desc limit ${PAGE_SIZE} offset ${offset}`;
      const [sum] = await sql`select count(*)::int as total, count(*) filter (where purpose = 'delivery')::int as delivered, coalesce(sum(bytes), 0)::bigint as bytes,
                                     (select count(*) from document_events where event = 'downloaded')::int as downloads from documents`;
      return { rows, total, page: p, pageSize: PAGE_SIZE, summary: sum };
    },
    async documentFile(actor, id, ipHash) {
      const [d] = await sql`select id, report_id, ref, file_name, content from documents where id = ${id} and content is not null`;
      if (!d) return null;
      await sql`insert into document_events (report_id, document_id, event, actor_id) values (${d.report_id}, ${d.id}, 'admin_download', ${actor.id})`;
      await audit(sql, actor, 'document.download', 'report', d.report_id, { ref: d.ref }, ipHash);
      return d;
    },

    // Emails and Season Planner -----------------------------------------------------------------
    async emails({ category, status, q, page }) {
      const { p, offset } = paged(page);
      const where = sql`where true ${category ? sql`and category = ${category}` : sql``} ${status ? sql`and status = ${status}` : sql``}
                        ${q ? sql`and (to_email ilike ${like(q)} or subject ilike ${like(q)})` : sql``}`;
      const [{ total }] = await sql`select count(*)::int as total from email_messages ${where}`;
      const rows = await sql`select id, created_at, category, to_email, subject, status, error, entity_type, entity_id, contact_id, attachments
                             from email_messages ${where} order by created_at desc limit ${PAGE_SIZE} offset ${offset}`;
      const byCategory = await sql`select category, count(*)::int as n, count(*) filter (where status = 'FAILED')::int as failed
                                   from email_messages where created_at > now() - interval '30 days' group by 1 order by 2 desc`;
      return { rows, total, page: p, pageSize: PAGE_SIZE, byCategory };
    },
    async planner({ days = 90 }) {
      const since = () => sql`created_at > now() - make_interval(days => ${days})`;
      const [totals] = await sql`select count(*)::int as runs, count(distinct session_hash)::int as sessions, count(distinct geo_country)::int as countries,
                                        count(*) filter (where created_at > now() - interval '7 days')::int as week from planner_runs where ${since()}`;
      const group = (col) => sql`select ${sql(col)} as key, count(*)::int as n from planner_runs where ${since()} and ${sql(col)} is not null group by 1 order by 2 desc limit 12`;
      const [crops, countries, modes, currencies, water, systems, devices] = await Promise.all(['crop', 'geo_country', 'mode', 'currency', 'water', 'system', 'device'].map(group));
      const weeks = await sql`
        select to_char(w, 'YYYY-MM-DD') as week, coalesce(n, 0)::int as count
        from generate_series(date_trunc('week', now()) - interval '11 weeks', date_trunc('week', now()), interval '1 week') w
        left join (select date_trunc('week', created_at) as wk, count(*) as n from planner_runs where created_at >= date_trunc('week', now()) - interval '11 weeks' group by 1) x on x.wk = w
        order by w`;
      const [area] = await sql`select percentile_cont(0.5) within group (order by area_ha) as median_ha, max(area_ha) as max_ha from planner_runs where ${since()} and mode = 'crop' and area_ha > 0`;
      const startMonths = await sql`select to_char(start_month, 'YYYY-MM') as key, count(*)::int as n from planner_runs where ${since()} and start_month is not null group by 1 order by 1 limit 24`;
      const [conversion] = await sql`select (select count(*) from report_requests where created_at > now() - make_interval(days => ${days}))::int as reports`;
      const recent = await sql`select created_at, crop, product, mode, area_ha, capital, currency, water, system, start_month, state, ui_lang, geo_country, device from planner_runs order by created_at desc limit 25`;
      return { days, totals, crops, countries, modes, currencies, water, systems, devices, weeks, area, startMonths, conversion, recent };
    },

    // Team, journal, database -----------------------------------------------------------------
    async team() {
      return sql`select u.id, u.email, u.username, u.role, u.display_name, u.active, u.last_login_at, u.created_at,
                        (u.password_hash is not null) as has_password, u.must_change_password,
                        (select count(*)::int from admin_passkeys k where k.admin_id = u.id and k.revoked_at is null) as passkeys
                 from admin_users u order by u.active desc, u.role desc, u.email`;
    },
    async teamAdd(actor, { email, role, displayName, username, passwordHash }) {
      return asActor(actor, async (tx) => {
        if (username) {
          const [taken] = await tx`select 1 from admin_users where username = ${username}`;
          if (taken) return null;
        }
        const rows = await tx`insert into admin_users (email, role, display_name, created_by, username, password_hash, password_changed_at, must_change_password)
                              values (${email}, ${role}, ${displayName || null}, ${actor.id}, ${username || null}, ${passwordHash || null}, ${passwordHash ? new Date() : null}, ${!!passwordHash})
                              on conflict (email) do nothing returning id`;
        if (!rows.length) return null;
        await audit(tx, actor, 'admin.add', 'admin', rows[0].id, { email, role, username: username || null, password: !!passwordHash });
        return rows[0].id;
      });
    },
    async teamUpdate(actor, id, changes) {
      return asActor(actor, async (tx) => {
        const [before] = await tx`select role, active, display_name, username from admin_users where id = ${id}`;
        if (!before) return false;
        const next = { role: changes.role ?? before.role, active: changes.active ?? before.active, display_name: changes.displayName !== undefined ? changes.displayName || null : before.display_name,
          username: changes.username !== undefined ? changes.username || null : before.username };
        await tx`update admin_users set role = ${next.role}, active = ${next.active}, display_name = ${next.display_name}, username = ${next.username} where id = ${id}`;
        if (!next.active) await tx`update admin_sessions set revoked_at = now() where admin_id = ${id} and revoked_at is null`;
        await audit(tx, actor, 'admin.update', 'admin', id, { from: before, to: next });
        return true;
      });
    },
    async auditLog({ page, action }) {
      const { p, offset } = paged(page);
      const where = action ? sql`where action like ${String(action).replace(/[\\%_]/g, (c) => '\\' + c) + '%'}` : sql``;
      const [{ total }] = await sql`select count(*)::int as total from audit_log ${where}`;
      const rows = await sql`select id, at, actor_email, action, entity_type, entity_id, detail from audit_log ${where} order by id desc limit ${PAGE_SIZE} offset ${offset}`;
      return { rows, total, page: p, pageSize: PAGE_SIZE };
    },
    async database() {
      const migrations = await sql`select version, name, applied_at, duration_ms from schema_migrations order by version`;
      const tables = await sql`
        select c.relname as name, pg_total_relation_size(c.oid)::bigint as bytes, obj_description(c.oid, 'pg_class') as comment
        from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'r' order by c.relname`;
      for (const t of tables) t.rows = (await sql`select count(*)::int as n from ${sql(t.name)}`)[0].n;
      const [info] = await sql`select pg_database_size(current_database())::bigint as bytes, current_setting('server_version') as version, now() as now`;
      return { migrations, tables, info };
    }
  };
}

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

const HIDDEN = new Set(['email_normalized', 'unsubscribe_token']);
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
        select u.id, u.email, u.role, u.display_name from t join admin_users u on u.id = t.admin_id where u.active`;
      return a || null;
    },
    async createSession(admin, tokenHash, hours, ipHash, userAgent) {
      const [s] = await sql`insert into admin_sessions (admin_id, token_hash, expires_at, ip_hash, user_agent)
                            values (${admin.id}, ${tokenHash}, now() + make_interval(hours => ${hours}), ${ipHash}, ${String(userAgent || '').slice(0, 300) || null})
                            returning id`;
      await sql`update admin_users set last_login_at = now() where id = ${admin.id}`;
      return s.id;
    },
    /** A live session of an active account, idle for less than idleMin. Refreshes last_seen_at at most once a minute. */
    async session(tokenHash, idleMin) {
      const [s] = await sql`
        select s.id as session_id, s.last_seen_at, u.id, u.email, u.role, u.display_name
        from admin_sessions s join admin_users u on u.id = s.admin_id
        where s.token_hash = ${tokenHash} and s.revoked_at is null and s.expires_at > now()
          and s.last_seen_at > now() - make_interval(mins => ${idleMin}) and u.active`;
      if (!s) return null;
      if (Date.now() - new Date(s.last_seen_at).getTime() > 60000) await sql`update admin_sessions set last_seen_at = now() where id = ${s.session_id}`;
      return { sessionId: s.session_id, admin: { id: s.id, email: s.email, role: s.role, display_name: s.display_name } };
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
      return sql`select id, created_at, last_seen_at, expires_at, revoked_at, user_agent,
                        (revoked_at is null and expires_at > now()) as live
                 from admin_sessions where admin_id = ${adminId} order by created_at desc limit 20`;
    },
    async purgeExpired() { await sql`select purge_expired()`; },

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
          (select count(*) from admin_inbox where created_at > now() - interval '30 days')::int as last30`;
      const weeks = await sql`
        select to_char(w, 'YYYY-MM-DD') as week, coalesce(n, 0)::int as count
        from generate_series(date_trunc('week', now()) - interval '11 weeks', date_trunc('week', now()), interval '1 week') w
        left join (select date_trunc('week', created_at) as wk, count(*) as n from admin_inbox
                   where created_at >= date_trunc('week', now()) - interval '11 weeks' group by 1) x on x.wk = w
        order by w`;
      const recent = await sql`select kind, id, created_at, status, name, email, topic from admin_inbox order by created_at desc limit 8`;
      return { counts, weeks, recent };
    },

    // Submissions ---------------------------------------------------------------------------
    async inbox({ kind, status, q, page }) {
      const { p, offset } = paged(page);
      const where = sql`where true
        ${kind ? sql`and kind = ${kind}` : sql``}
        ${status ? sql`and status = ${status}` : sql``}
        ${q ? sql`and (name ilike ${like(q)} or email ilike ${like(q)} or organization ilike ${like(q)} or topic ilike ${like(q)})` : sql``}`;
      const [{ total }] = await sql`select count(*)::int as total from admin_inbox ${where}`;
      const rows = await sql`select kind, id, created_at, status, name, email, organization, country, topic, preview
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
      return { kind, record: clean(row), contact: contact && clean(contact), others, notes, history, statuses: k.statuses, settable: k.settable };
    },
    async setStatus(actor, kind, id, status) {
      const k = KINDS[kind];
      return asActor(actor, async (tx) => {
        const rows = kind === 'newsletter'
          ? await tx`update newsletter_subscribers set status = ${status}, unsubscribed_at = coalesce(unsubscribed_at, now()) where id = ${id} and status <> ${status} returning id`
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
      const rows = await sql`select id, email, full_name, organization, country, language, submissions, last_submission_at, subscribed, first_seen_at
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
      return { contact: clean(c), submissions, notes, history };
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
      const where = sql`where email not like 'erased-%' ${status ? sql`and status = ${status}` : sql``} ${q ? sql`and email ilike ${like(q)}` : sql``}`;
      const [{ total }] = await sql`select count(*)::int as total from newsletter_subscribers ${where}`;
      const rows = await sql`select id, email, status, language, source, consent_at, created_at, unsubscribed_at, contact_id
                             from newsletter_subscribers ${where} order by created_at desc limit ${PAGE_SIZE} offset ${offset}`;
      return { rows, total, page: p, pageSize: PAGE_SIZE };
    },

    /** Rows for a CSV export (at most 50 000). */
    async exportRows(what) {
      if (what === 'contacts') return { columns: ['email', 'full_name', 'organization', 'country', 'phone', 'language', 'submissions', 'subscribed', 'first_seen_at', 'last_seen_at'],
        rows: await sql`select * from admin_contacts where erased_at is null order by last_seen_at desc limit 50000` };
      if (what === 'subscribers') return { columns: ['email', 'status', 'language', 'consent_at', 'created_at', 'unsubscribed_at'],
        rows: await sql`select * from newsletter_subscribers where email not like 'erased-%' order by created_at desc limit 50000` };
      return { columns: ['kind', 'created_at', 'status', 'name', 'email', 'organization', 'country', 'language', 'topic', 'preview'],
        rows: await sql`select * from admin_inbox order by created_at desc limit 50000` };
    },

    // Team, journal, database -----------------------------------------------------------------
    async team() {
      return sql`select id, email, role, display_name, active, last_login_at, created_at from admin_users order by active desc, role desc, email`;
    },
    async teamAdd(actor, { email, role, displayName }) {
      return asActor(actor, async (tx) => {
        const rows = await tx`insert into admin_users (email, role, display_name, created_by) values (${email}, ${role}, ${displayName || null}, ${actor.id})
                              on conflict (email) do nothing returning id`;
        if (!rows.length) return null;
        await audit(tx, actor, 'admin.add', 'admin', rows[0].id, { email, role });
        return rows[0].id;
      });
    },
    async teamUpdate(actor, id, changes) {
      return asActor(actor, async (tx) => {
        const [before] = await tx`select role, active, display_name from admin_users where id = ${id}`;
        if (!before) return false;
        const next = { role: changes.role ?? before.role, active: changes.active ?? before.active, display_name: changes.displayName !== undefined ? changes.displayName || null : before.display_name };
        await tx`update admin_users set role = ${next.role}, active = ${next.active}, display_name = ${next.display_name} where id = ${id}`;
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

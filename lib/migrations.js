// Versioned database migrations.
// Files db/migrations/NNNN_name.sql are applied once each, in order, inside a transaction, and recorded in
// schema_migrations with a checksum. An applied file that was edited afterwards stops the run: a change to the
// database is always a new file. An advisory lock keeps two deployments from migrating at the same time.
import fs from 'node:fs';
import crypto from 'node:crypto';

export const MIGRATIONS_DIR = new URL('../db/migrations/', import.meta.url);
const LOCK_KEY = 4711202612; // any constant: identifies the migration lock for this application

export function listMigrations(dir = MIGRATIONS_DIR) {
  return fs.readdirSync(dir).filter((f) => /^\d{4}_[a-z0-9_]+\.sql$/.test(f)).sort().map((file) => {
    const body = fs.readFileSync(new URL(file, dir), 'utf8');
    return { version: Number(file.slice(0, 4)), name: file.slice(5, -4), file, body, checksum: crypto.createHash('sha256').update(body).digest('hex') };
  });
}

/** Applies what is missing. Returns { applied: [names], current: version }. Throws on a changed or failing migration. */
export async function migrate(sql, { dir = MIGRATIONS_DIR, log = () => {} } = {}) {
  const files = listMigrations(dir);
  const versions = new Set();
  for (const m of files) { if (versions.has(m.version)) throw new Error(`two migrations share version ${m.version}`); versions.add(m.version); }
  return sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(${LOCK_KEY})`;
    await tx.unsafe(`create table if not exists schema_migrations (
      version     integer primary key,
      name        text not null,
      checksum    char(64) not null,
      applied_at  timestamptz not null default now(),
      duration_ms integer not null default 0
    )`);
    const done = new Map((await tx`select version, checksum from schema_migrations`).map((r) => [r.version, r.checksum.trim()]));
    const applied = [];
    for (const m of files) {
      if (done.has(m.version)) {
        if (done.get(m.version) !== m.checksum) throw new Error(`migration ${m.file} was changed after it was applied`);
        continue;
      }
      const t0 = Date.now();
      try { await tx.unsafe(m.body); }
      catch (e) { throw new Error(`migration ${m.file} failed: ${e.message}`); }
      await tx`insert into schema_migrations (version, name, checksum, duration_ms) values (${m.version}, ${m.name}, ${m.checksum}, ${Date.now() - t0})`;
      applied.push(m.file); log(`[migrate] applied ${m.file}`);
    }
    return { applied, current: files.length ? files[files.length - 1].version : 0 };
  });
}

/** Adds or reactivates owners named in ADMIN_OWNER_EMAIL (comma separated), after the migrations. */
export async function ensureOwners(sql, emails) {
  const list = [...new Set(String(emails || '').split(',').map((s) => s.trim().toLowerCase()).filter((s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)))];
  for (const email of list) {
    await sql`insert into admin_users (email, role) values (${email}, 'owner') on conflict (email) do update set role = 'owner', active = true`;
  }
  return list.length;
}

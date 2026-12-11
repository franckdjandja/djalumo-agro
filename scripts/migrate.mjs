// Applies the versioned migrations in db/migrations (see lib/migrations.js).
//   npm run db:migrate                        -> fails if no database is configured
//   node scripts/migrate.mjs --if-configured  -> used by the deployment build: skips quietly without a database
//                                                or when the database cannot be reached, but a migration that
//                                                fails stops the build, so a version never goes live on a
//                                                database it does not match.
//   node scripts/migrate.mjs --status         -> lists applied and pending migrations
import postgres from 'postgres';
import { migrate, ensureOwners, listMigrations } from '../lib/migrations.js';

const soft = process.argv.includes('--if-configured');
// Neon's Vercel integration provides DATABASE_URL (pooled) and DATABASE_URL_UNPOOLED (direct, preferred for schema changes)
const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL || process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_URL;
if (!url) {
  if (soft) { console.log('[migrate] No database configured yet: skipped.'); process.exit(0); }
  console.error('DATABASE_URL is not set'); process.exit(1);
}
const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url) || url.includes('host=/');
const sql = postgres(url, { ssl: local ? false : 'require', max: 1, connect_timeout: 15, onnotice: () => {} });

try {
  await sql`select 1`;
} catch (e) {
  console.error('[migrate] Database unreachable:', e.message);
  await sql.end({ timeout: 2 }).catch(() => {});
  process.exit(soft ? 0 : 1);
}

try {
  if (process.argv.includes('--status')) {
    const done = await sql`select version, name, applied_at from schema_migrations order by version`.catch(() => []);
    const have = new Set(done.map((r) => r.version));
    for (const r of done) console.log(`applied  ${String(r.version).padStart(4, '0')}_${r.name}  ${r.applied_at.toISOString()}`);
    for (const m of listMigrations()) if (!have.has(m.version)) console.log(`pending  ${m.file}`);
  } else {
    const r = await migrate(sql, { log: (m) => console.log(m) });
    const owners = await ensureOwners(sql, process.env.ADMIN_OWNER_EMAIL);
    console.log(`[migrate] Database at version ${r.current}${r.applied.length ? '' : ' (nothing to apply)'}${owners ? `, ${owners} owner(s) ensured` : ''}.`);
  }
} catch (e) {
  console.error('[migrate]', e.message);
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 });
}

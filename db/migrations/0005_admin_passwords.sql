-- 0005: identifier and password for the admin area, beside passkeys and email links.
-- 1. admin_users.username: an optional identifier (3 to 32 characters: lowercase letters, digits, dot, dash, underscore).
-- 2. admin_users.password_hash: scrypt hash only, never the password. must_change_password: a password given by an owner
--    is temporary and has to be replaced at the first login.
-- 3. admin_sessions.method accepts 'password'.

alter table admin_users add column if not exists username text;
do $$ begin
  alter table admin_users add constraint admin_users_username_format check (username is null or (username ~ '^[a-z0-9._-]+$' and char_length(username) between 3 and 32));
exception when duplicate_object then null; end $$;
create unique index if not exists admin_users_username_key on admin_users (username) where username is not null;

alter table admin_users add column if not exists password_hash text;
do $$ begin
  alter table admin_users add constraint admin_users_password_hash_format check (password_hash is null or password_hash ~ '^scrypt\$');
exception when duplicate_object then null; end $$;
alter table admin_users add column if not exists password_changed_at timestamptz;
alter table admin_users add column if not exists must_change_password boolean not null default false;
comment on column admin_users.password_hash is 'scrypt hash (16 byte salt, N=32768, r=8, p=1); the password itself is never stored.';

alter table admin_sessions drop constraint if exists admin_sessions_method;
alter table admin_sessions add constraint admin_sessions_method check (method in ('link', 'passkey', 'password'));

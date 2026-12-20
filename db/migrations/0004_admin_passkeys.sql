-- 0004: passkeys for the admin area (Face ID, Touch ID, Windows Hello, a security key).
-- 1. admin_passkeys: one row per registered device. Only the public key is stored; the private key never leaves the device.
-- 2. admin_webauthn_challenges: single use challenges, valid 5 minutes.
-- 3. admin_sessions.method and idle_min: a passkey session lasts longer than a session opened from an email link.

create table if not exists admin_passkeys (
  id             uuid primary key default gen_random_uuid(),
  admin_id       uuid not null references admin_users(id) on delete cascade,
  credential_id  text not null unique check (credential_id ~ '^[A-Za-z0-9_-]+$' and char_length(credential_id) between 16 and 1400),
  public_key     bytea not null,
  sign_count     bigint not null default 0 check (sign_count >= 0),
  transports     text[] not null default '{}',
  device_type    text check (device_type in ('singleDevice', 'multiDevice')),
  backed_up      boolean not null default false,
  name           text not null default '' check (char_length(name) <= 80),
  created_at     timestamptz not null default now(),
  last_used_at   timestamptz,
  revoked_at     timestamptz
);
create index if not exists admin_passkeys_admin_idx on admin_passkeys (admin_id) where revoked_at is null;
comment on table admin_passkeys is 'Passkeys of the administrators (public keys only). A removed passkey is kept with revoked_at for the record.';

create table if not exists admin_webauthn_challenges (
  id          uuid primary key default gen_random_uuid(),
  admin_id    uuid references admin_users(id) on delete cascade,
  kind        text not null check (kind in ('register', 'login')),
  challenge   text not null unique check (challenge ~ '^[A-Za-z0-9_-]+$' and char_length(challenge) between 16 and 200),
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  used_at     timestamptz,
  ip_hash     text
);
create index if not exists admin_webauthn_challenges_expires_idx on admin_webauthn_challenges (expires_at);
comment on table admin_webauthn_challenges is 'Single use passkey challenges, valid 5 minutes.';

alter table admin_sessions add column if not exists method text not null default 'link';
alter table admin_sessions add column if not exists idle_min integer;
do $$ begin
  alter table admin_sessions add constraint admin_sessions_method check (method in ('link', 'passkey'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table admin_sessions add constraint admin_sessions_idle_min check (idle_min is null or idle_min between 5 and 43200);
exception when duplicate_object then null; end $$;

create or replace function purge_expired() returns void language sql as $$
  delete from admin_login_tokens where expires_at < now() - interval '1 day';
  delete from admin_webauthn_challenges where expires_at < now() - interval '1 day';
  delete from admin_sessions where expires_at < now() - interval '30 days';
  delete from rate_limits where expires_at < now() - interval '1 hour';
  -- Unconfirmed subscriptions are forgotten after 30 days: no consent, no data.
  delete from newsletter_subscribers where status = 'PENDING' and confirmed_at is null and created_at < now() - interval '30 days';
$$;

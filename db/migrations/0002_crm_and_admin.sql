-- Migration 0002 · contacts, administration, audit and privacy.
--
-- 1. contacts: one record per person (normalised email), linked by the database itself to every form submission,
--    so the history of a person is one query away and no submission can be left unlinked.
-- 2. admin_users, admin_login_tokens, admin_sessions: accounts with roles (owner, editor, viewer), single use
--    login links and revocable sessions. Only hashes of secrets are stored.
-- 3. audit_log: append only journal. Status changes are written by triggers, whatever the path (admin area,
--    SQL console, script), with the acting administrator when the application provides it.
-- 4. notes: internal follow up on a person or a submission.
--    Submission kinds everywhere: message (contact form), demo, quote, report, newsletter.
-- 5. admin_inbox and admin_contacts views, erase_contact() for erasure requests, purge_expired() for housekeeping.

-- Contacts -------------------------------------------------------------------
create table if not exists contacts (
  id               uuid primary key default gen_random_uuid(),
  email            text not null check (char_length(email) <= 254),
  email_normalized text not null unique check (email_normalized = lower(btrim(email_normalized))),
  full_name        text check (char_length(full_name) <= 100),
  organization     text check (char_length(organization) <= 150),
  country          char(2) check (country ~ '^[A-Z]{2}$'),
  phone            text check (char_length(phone) <= 30),
  language         char(2) not null default 'en' check (language in ('en', 'fr')),
  first_seen_at    timestamptz not null default now(),
  last_seen_at     timestamptz not null default now(),
  erased_at        timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index if not exists contacts_last_seen_idx on contacts (last_seen_at desc);
create index if not exists contacts_name_idx on contacts (lower(full_name));
drop trigger if exists contacts_updated_at on contacts;
create trigger contacts_updated_at before update on contacts for each row execute function set_updated_at();
comment on table contacts is 'One record per person, keyed by the normalised email. Every submission points here through contact_id.';

alter table contact_inquiries      add column if not exists contact_id uuid references contacts(id);
alter table demo_requests          add column if not exists contact_id uuid references contacts(id);
alter table quote_requests         add column if not exists contact_id uuid references contacts(id);
alter table newsletter_subscribers add column if not exists contact_id uuid references contacts(id);
alter table report_requests        add column if not exists contact_id uuid references contacts(id);
create index if not exists contact_inquiries_contact_idx      on contact_inquiries (contact_id);
create index if not exists demo_requests_contact_idx          on demo_requests (contact_id);
create index if not exists quote_requests_contact_idx         on quote_requests (contact_id);
create index if not exists newsletter_subscribers_contact_idx on newsletter_subscribers (contact_id);
create index if not exists report_requests_contact_idx        on report_requests (contact_id);

-- Links a new or edited submission to its contact, creating the contact the first time an address is seen.
-- Generic: reads the row as JSON, so one function serves every submission table.
create or replace function link_contact() returns trigger language plpgsql as $$
declare
  j   jsonb := to_jsonb(new);
  em  text  := lower(btrim(coalesce(j->>'email', '')));
  cid uuid;
begin
  if em = '' or em like 'erased-%@invalid' then return new; end if;
  if tg_op = 'UPDATE' and new.contact_id is not null and lower(btrim(old.email)) = em then return new; end if;
  insert into contacts as c (email, email_normalized, full_name, organization, country, phone, language)
  values (btrim(j->>'email'), em, nullif(j->>'name', ''), nullif(j->>'organization', ''), nullif(j->>'country', ''),
          nullif(j->>'phone', ''), coalesce(nullif(j->>'language', ''), nullif(j->>'ui_lang', ''), 'en'))
  on conflict (email_normalized) do update set
    full_name    = coalesce(excluded.full_name, c.full_name),
    organization = coalesce(excluded.organization, c.organization),
    country      = coalesce(excluded.country, c.country),
    phone        = coalesce(excluded.phone, c.phone),
    language     = excluded.language,
    last_seen_at = now(),
    erased_at    = null
  returning c.id into cid;
  new.contact_id := cid;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['contact_inquiries', 'demo_requests', 'quote_requests', 'newsletter_subscribers', 'report_requests'] loop
    execute format('drop trigger if exists %I on %I', t || '_link_contact', t);
    execute format('create trigger %I before insert or update of email on %I for each row execute function link_contact()', t || '_link_contact', t);
  end loop;
end $$;

-- Existing submissions: one contact per address. Each detail is the most recent one given, the dates span them all.
insert into contacts (email, email_normalized, full_name, organization, country, phone, language, first_seen_at, last_seen_at)
select (array_agg(btrim(email) order by created_at desc))[1], em,
       (array_agg(name order by created_at desc) filter (where nullif(name, '') is not null))[1],
       (array_agg(organization order by created_at desc) filter (where nullif(organization, '') is not null))[1],
       (array_agg(country order by created_at desc) filter (where country is not null))[1],
       (array_agg(phone order by created_at desc) filter (where nullif(phone, '') is not null))[1],
       (array_agg(language order by created_at desc))[1],
       min(created_at), max(created_at)
from (
  select email, lower(btrim(email)) as em, name, organization, country, phone, language, created_at from contact_inquiries
  union all select email, lower(btrim(email)), name, organization, country, phone, language, created_at from demo_requests
  union all select email, lower(btrim(email)), name, organization, country, phone, language, created_at from quote_requests
  union all select email, lower(btrim(email)), null, null, null, null, language, created_at from newsletter_subscribers
  union all select email, lower(btrim(email)), name, null, null, phone, ui_lang, created_at from report_requests
) s
where em <> ''
group by em
on conflict (email_normalized) do nothing;

update contact_inquiries s set contact_id = c.id from contacts c where s.contact_id is null and c.email_normalized = lower(btrim(s.email));
update demo_requests s set contact_id = c.id from contacts c where s.contact_id is null and c.email_normalized = lower(btrim(s.email));
update quote_requests s set contact_id = c.id from contacts c where s.contact_id is null and c.email_normalized = lower(btrim(s.email));
update newsletter_subscribers s set contact_id = c.id from contacts c where s.contact_id is null and c.email_normalized = lower(btrim(s.email));
update report_requests s set contact_id = c.id from contacts c where s.contact_id is null and c.email_normalized = lower(btrim(s.email));

-- Administrators ---------------------------------------------------------------
alter table admin_users add column if not exists display_name  text check (char_length(display_name) <= 80);
alter table admin_users add column if not exists active        boolean not null default true;
alter table admin_users add column if not exists last_login_at timestamptz;
alter table admin_users add column if not exists created_by    uuid references admin_users(id);
alter table admin_users add column if not exists updated_at    timestamptz not null default now();
update admin_users set email = lower(btrim(email)) where email <> lower(btrim(email));
do $$ begin
  alter table admin_users add constraint admin_users_email_normalized check (email = lower(btrim(email)) and char_length(email) <= 254);
exception when duplicate_object then null; end $$;
drop trigger if exists admin_users_updated_at on admin_users;
create trigger admin_users_updated_at before update on admin_users for each row execute function set_updated_at();
comment on table admin_users is 'People allowed in /admin. Roles: owner (everything), editor (follow up, export), viewer (read only). Never deleted: deactivated.';

-- The last active owner can be neither demoted, deactivated nor deleted: the platform always keeps an owner.
create or replace function protect_last_owner() returns trigger language plpgsql as $$
begin
  if old.role = 'owner' and old.active
     and (tg_op = 'DELETE' or new.role <> 'owner' or not new.active)
     and not exists (select 1 from admin_users where id <> old.id and role = 'owner' and active) then
    raise exception 'last_owner' using errcode = 'P0001', hint = 'Promote another owner first.';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
drop trigger if exists admin_users_last_owner on admin_users;
create trigger admin_users_last_owner before update or delete on admin_users for each row execute function protect_last_owner();

-- First owner: the public address of Djalumo Agro (more owners can be added from the admin area).
insert into admin_users (email, role, display_name) values ('franck.djandja@djalumo.com', 'owner', 'Franck Djandja')
on conflict (email) do nothing;

-- Single use login links (valid 15 minutes). Only the SHA-256 of the token is stored.
create table if not exists admin_login_tokens (
  id         uuid primary key default gen_random_uuid(),
  admin_id   uuid not null references admin_users(id) on delete cascade,
  token_hash text not null unique check (char_length(token_hash) = 64),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at    timestamptz,
  ip_hash    text
);
create index if not exists admin_login_tokens_expires_idx on admin_login_tokens (expires_at);

-- Sessions (cookie). Only the SHA-256 of the session secret is stored; a session can be revoked at any time.
create table if not exists admin_sessions (
  id           uuid primary key default gen_random_uuid(),
  admin_id     uuid not null references admin_users(id) on delete cascade,
  token_hash   text not null unique check (char_length(token_hash) = 64),
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at   timestamptz not null,
  revoked_at   timestamptz,
  ip_hash      text,
  user_agent   text check (char_length(user_agent) <= 300)
);
create index if not exists admin_sessions_admin_idx on admin_sessions (admin_id, created_at desc);
create index if not exists admin_sessions_expires_idx on admin_sessions (expires_at);

-- Audit log ----------------------------------------------------------------------
create table if not exists audit_log (
  id          bigserial primary key,
  at          timestamptz not null default now(),
  actor_id    uuid references admin_users(id),
  actor_email text,
  action      text not null check (char_length(action) between 3 and 60),
  entity_type text,
  entity_id   text,
  detail      jsonb not null default '{}'::jsonb,
  ip_hash     text
);
create index if not exists audit_log_at_idx on audit_log (at desc);
create index if not exists audit_log_entity_idx on audit_log (entity_type, entity_id, at desc);
create index if not exists audit_log_actor_idx on audit_log (actor_id, at desc);
comment on table audit_log is 'Append only journal of logins and changes. Updates and deletes are refused by a trigger.';

create or replace function audit_log_append_only() returns trigger language plpgsql as $$
begin
  raise exception 'audit_log is append only' using errcode = 'P0001';
end $$;
drop trigger if exists audit_log_no_change on audit_log;
create trigger audit_log_no_change before update or delete on audit_log for each row execute function audit_log_append_only();

-- The previous placeholder for an audit trail is folded into audit_log.
do $$ begin
  if to_regclass('public.submission_events') is not null then
    insert into audit_log (at, actor_id, action, entity_type, entity_id, detail)
    select created_at, actor, 'legacy.' || left(event, 50), submission, submission_id::text, detail from submission_events;
    drop table submission_events;
  end if;
end $$;

-- Who is acting: the application sets app.actor_id and app.actor_email inside its transaction.
-- A change made from the SQL console is still recorded, with actor_email = 'console'.
create or replace function log_status_change() returns trigger language plpgsql as $$
declare
  actor text := nullif(current_setting('app.actor_id', true), '');
begin
  if new.status is distinct from old.status then
    insert into audit_log (actor_id, actor_email, action, entity_type, entity_id, detail)
    values (actor::uuid, coalesce(nullif(current_setting('app.actor_email', true), ''), 'console'), 'status.change', tg_argv[0], new.id::text,
            jsonb_build_object('from', old.status::text, 'to', new.status::text));
  end if;
  return new;
end $$;

do $$
declare r record;
begin
  for r in select * from (values ('contact_inquiries', 'message'), ('demo_requests', 'demo'), ('quote_requests', 'quote'),
                                 ('newsletter_subscribers', 'newsletter'), ('report_requests', 'report')) v(tbl, kind) loop
    execute format('drop trigger if exists %I on %I', r.tbl || '_status_log', r.tbl);
    execute format('create trigger %I after update of status on %I for each row execute function log_status_change(%L)', r.tbl || '_status_log', r.tbl, r.kind);
  end loop;
end $$;

-- Notes --------------------------------------------------------------------------
create table if not exists notes (
  id          bigserial primary key,
  entity_type text not null check (entity_type in ('person', 'message', 'demo', 'quote', 'newsletter', 'report')),
  entity_id   uuid not null,
  author_id   uuid references admin_users(id),
  body        text not null check (char_length(btrim(body)) between 1 and 4000),
  created_at  timestamptz not null default now()
);
create index if not exists notes_entity_idx on notes (entity_type, entity_id, created_at desc);
comment on table notes is 'Internal follow up. entity_type person points to contacts; message, demo, quote, newsletter and report point to a submission.';

-- Views for the admin area -------------------------------------------------------------
create or replace view admin_inbox as
  select 'message'::text as kind, id, created_at, updated_at, status::text as status, name, email, organization, country, language,
         contact_id, subject as topic, left(message, 160) as preview from contact_inquiries
  union all
  select 'demo', id, created_at, updated_at, status::text, name, email, organization, country, language,
         contact_id, interest, left(coalesce(message, ''), 160) from demo_requests
  union all
  select 'quote', id, created_at, updated_at, status::text, name, email, organization, country, language,
         contact_id, offer, left(message, 160) from quote_requests
  union all
  select 'report', id, created_at, updated_at, status, name, email, null, null, ui_lang,
         contact_id, crop, coalesce(place, '') from report_requests
  union all
  select 'newsletter', id, created_at, updated_at, status::text, null, email, null, null, language,
         contact_id, 'NEWSLETTER', '' from newsletter_subscribers;
comment on view admin_inbox is 'Every submission in one list, with a common shape: kind, status, person, topic, preview.';

create or replace view admin_contacts as
  select c.*,
         (select count(*) from admin_inbox i where i.contact_id = c.id)::int as submissions,
         (select max(i.created_at) from admin_inbox i where i.contact_id = c.id) as last_submission_at,
         exists (select 1 from newsletter_subscribers n where n.contact_id = c.id and n.status = 'SUBSCRIBED') as subscribed
  from contacts c;

-- Erasure request: personal data is replaced in every table, notes are deleted, the fact of the erasure is kept.
create or replace function erase_contact(p_contact uuid) returns boolean language plpgsql as $$
declare
  tag text := 'erased-' || replace(p_contact::text, '-', '') || '@invalid';
begin
  if not exists (select 1 from contacts where id = p_contact and erased_at is null) then return false; end if;
  delete from notes where (entity_type = 'person' and entity_id = p_contact)
     or (entity_type = 'message' and entity_id in (select id from contact_inquiries where contact_id = p_contact))
     or (entity_type = 'demo' and entity_id in (select id from demo_requests where contact_id = p_contact))
     or (entity_type = 'quote' and entity_id in (select id from quote_requests where contact_id = p_contact))
     or (entity_type = 'newsletter' and entity_id in (select id from newsletter_subscribers where contact_id = p_contact))
     or (entity_type = 'report' and entity_id in (select id from report_requests where contact_id = p_contact));
  update contact_inquiries set name = 'Erased', email = tag, organization = null, phone = null,
         message = 'Erased at the request of the person.' where contact_id = p_contact;
  update demo_requests set name = 'Erased', email = tag, organization = 'Erased', role = 'Erased', phone = null,
         contact_method = 'EMAIL', message = null where contact_id = p_contact;
  update quote_requests set name = 'Erased', email = tag, organization = null, phone = null,
         message = 'Erased at the request of the person.' where contact_id = p_contact;
  update newsletter_subscribers set email = tag, email_normalized = 'erased-' || replace(id::text, '-', '') || '@invalid',
         status = 'UNSUBSCRIBED', unsubscribed_at = coalesce(unsubscribed_at, now()) where contact_id = p_contact;
  update report_requests set name = 'Erased', email = tag, phone = null, place = null, plan_input = '{}'::jsonb,
         plan_summary = '{}'::jsonb where contact_id = p_contact;
  update contacts set email = tag, email_normalized = tag, full_name = null, organization = null, phone = null,
         erased_at = now() where id = p_contact;
  return true;
end $$;
comment on function erase_contact(uuid) is 'Right to erasure: replaces the personal data of one person everywhere. Call from the admin area so the request is logged.';

-- Housekeeping: expired links, old sessions and rate limit counters.
create or replace function purge_expired() returns void language sql as $$
  delete from admin_login_tokens where expires_at < now() - interval '1 day';
  delete from admin_sessions where expires_at < now() - interval '30 days';
  delete from rate_limits where expires_at < now() - interval '1 hour';
$$;

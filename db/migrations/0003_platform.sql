-- Migration 0003 · platform: where requests come from, a newsletter that is really sent, a journal of every email,
-- the PDF documents and their life, the use of the Season Planner, and one timeline per person.
--
-- 1. request_contexts: country, region and city given by the network, device, page, source and campaign of each form.
-- 2. newsletter: confirmation by email (double opt-in), frequency (daily or weekly), editions, one delivery row per
--    subscriber and edition, clicks. Subscribers who had already given consent are kept and receive a welcome email.
-- 3. email_messages: every email the platform sends, to whom, why, and whether the mail server accepted it.
-- 4. documents and document_events: each PDF generated, the exact copy delivered to the person, every download.
-- 5. planner_runs: anonymous use of the Season Planner (no name, no email, no network address).
-- 6. Views: contact_timeline, contact_engagement, admin_contacts and admin_inbox with the new information.
-- 7. erase_contact() covers the new tables.

-- 1. Request context ------------------------------------------------------------------------------------------
create table if not exists request_contexts (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  channel       text not null default 'web' check (channel in ('web', 'app', 'email', 'admin', 'system')),
  ip_hash       text check (char_length(ip_hash) <= 64),
  geo_country   char(2) check (geo_country ~ '^[A-Z]{2}$'),
  geo_region    text check (char_length(geo_region) <= 80),
  geo_city      text check (char_length(geo_city) <= 80),
  device        text check (device in ('mobile', 'tablet', 'desktop', 'bot', 'unknown')),
  browser       text check (char_length(browser) <= 40),
  os            text check (char_length(os) <= 40),
  ui_lang       char(2) check (ui_lang in ('en', 'fr')),
  page_path     text check (char_length(page_path) <= 300),
  landing_path  text check (char_length(landing_path) <= 300),
  referrer_host text check (char_length(referrer_host) <= 200),
  utm_source    text check (char_length(utm_source) <= 100),
  utm_medium    text check (char_length(utm_medium) <= 100),
  utm_campaign  text check (char_length(utm_campaign) <= 100)
);
create index if not exists request_contexts_created_idx on request_contexts (created_at desc);
create index if not exists request_contexts_country_idx on request_contexts (geo_country, created_at desc);
comment on table request_contexts is 'Where a request came from: country, region and city from the network (never the address itself), device, page, referring site and campaign.';

do $$
declare t text;
begin
  foreach t in array array['contact_inquiries', 'demo_requests', 'quote_requests', 'newsletter_subscribers', 'report_requests'] loop
    execute format('alter table %I add column if not exists context_id uuid references request_contexts(id) on delete set null', t);
    execute format('create index if not exists %I on %I (context_id)', t || '_context_idx', t);
  end loop;
end $$;

alter table contacts add column if not exists geo_country     char(2) check (geo_country ~ '^[A-Z]{2}$');
alter table contacts add column if not exists geo_city        text check (char_length(geo_city) <= 80);
alter table contacts add column if not exists last_context_id uuid references request_contexts(id) on delete set null;
comment on column contacts.geo_country is 'Country seen by the network at the last request (the country typed in a form is in country).';

-- The contact takes the network country and city of its latest request.
create or replace function contact_take_context() returns trigger language plpgsql as $$
begin
  if new.contact_id is not null and new.context_id is not null then
    update contacts c set geo_country = coalesce(rc.geo_country, c.geo_country), geo_city = coalesce(rc.geo_city, c.geo_city), last_context_id = rc.id
    from request_contexts rc where rc.id = new.context_id and c.id = new.contact_id;
  end if;
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['contact_inquiries', 'demo_requests', 'quote_requests', 'newsletter_subscribers', 'report_requests'] loop
    execute format('drop trigger if exists %I on %I', t || '_take_context', t);
    execute format('create trigger %I after insert or update of context_id on %I for each row execute function contact_take_context()', t || '_take_context', t);
  end loop;
end $$;

-- 2. Newsletter ---------------------------------------------------------------------------------------------
alter table newsletter_subscribers add column if not exists frequency          text not null default 'daily' check (frequency in ('daily', 'weekly'));
alter table newsletter_subscribers add column if not exists confirm_token_hash text unique check (char_length(confirm_token_hash) = 64);
alter table newsletter_subscribers add column if not exists confirm_sent_at    timestamptz;
alter table newsletter_subscribers add column if not exists confirm_reminders  integer not null default 0;
alter table newsletter_subscribers add column if not exists confirmed_at       timestamptz;
alter table newsletter_subscribers add column if not exists welcome_sent_at    timestamptz;
alter table newsletter_subscribers add column if not exists last_sent_at       timestamptz;
alter table newsletter_subscribers add column if not exists sends              integer not null default 0;
alter table newsletter_subscribers add column if not exists clicks             integer not null default 0;
alter table newsletter_subscribers add column if not exists failures           integer not null default 0;
alter table newsletter_subscribers add column if not exists unsubscribe_reason text check (unsubscribe_reason in ('user', 'bounce', 'admin', 'complaint', 'erasure'));
alter table newsletter_subscribers add column if not exists source_page        text check (char_length(source_page) <= 300);
comment on column newsletter_subscribers.confirmed_at is 'Date the person confirmed the address from the email (double opt-in). Subscribers from before December 2026 gave consent before confirmation existed; their consent date is used.';

-- Consent already given before confirmation existed counts as confirmation; these people receive a welcome email.
update newsletter_subscribers set confirmed_at = consent_at where status = 'SUBSCRIBED' and confirmed_at is null;
update newsletter_subscribers set unsubscribe_reason = 'user' where status = 'UNSUBSCRIBED' and unsubscribe_reason is null;
create index if not exists newsletter_subscribers_audience_idx on newsletter_subscribers (frequency, status) where status = 'SUBSCRIBED';

create table if not exists newsletter_issues (
  id           uuid primary key default gen_random_uuid(),
  number       integer generated always as identity unique,
  kind         text not null check (kind in ('daily', 'weekly', 'manual')),
  edition_date date not null,
  subject_en   text not null check (char_length(subject_en) between 3 and 200),
  subject_fr   text not null check (char_length(subject_fr) between 3 and 200),
  intro_en     text check (char_length(intro_en) <= 600),
  intro_fr     text check (char_length(intro_fr) <= 600),
  articles     jsonb not null default '[]'::jsonb,
  status       text not null default 'QUEUED' check (status in ('QUEUED', 'SENDING', 'SENT', 'CANCELLED')),
  recipients   integer not null default 0,
  sent         integer not null default 0,
  failed       integer not null default 0,
  clicks       integer not null default 0,
  created_by   uuid references admin_users(id),
  created_at   timestamptz not null default now(),
  started_at   timestamptz,
  completed_at timestamptz,
  updated_at   timestamptz not null default now()
);
create unique index if not exists newsletter_issues_one_per_day on newsletter_issues (kind, edition_date) where kind in ('daily', 'weekly');
create index if not exists newsletter_issues_created_idx on newsletter_issues (created_at desc);
drop trigger if exists newsletter_issues_updated_at on newsletter_issues;
create trigger newsletter_issues_updated_at before update on newsletter_issues for each row execute function set_updated_at();
comment on table newsletter_issues is 'One row per edition: daily (the new articles of the day), weekly (the week, on Friday) or manual (sent from the admin area).';

create table if not exists newsletter_issue_articles (
  issue_id uuid not null references newsletter_issues(id) on delete cascade,
  slug     text not null check (slug ~ '^[a-z0-9-]{3,120}$'),
  position integer not null default 0,
  primary key (issue_id, slug)
);
create index if not exists newsletter_issue_articles_slug_idx on newsletter_issue_articles (slug);
comment on table newsletter_issue_articles is 'Articles of each edition: an article goes out once in the daily editions.';

create table if not exists newsletter_deliveries (
  id             uuid primary key default gen_random_uuid(),
  kind           text not null check (kind in ('issue', 'welcome', 'confirm', 'reminder')),
  issue_id       uuid references newsletter_issues(id) on delete cascade,
  subscriber_id  uuid not null references newsletter_subscribers(id) on delete cascade,
  email          text not null check (char_length(email) <= 254),
  language       char(2) not null check (language in ('en', 'fr')),
  status         text not null default 'QUEUED' check (status in ('QUEUED', 'SENT', 'FAILED', 'SKIPPED')),
  attempts       integer not null default 0,
  last_error     text check (char_length(last_error) <= 300),
  message_id     text check (char_length(message_id) <= 300),
  queued_at      timestamptz not null default now(),
  not_before     timestamptz not null default now(),
  sent_at        timestamptz,
  first_click_at timestamptz,
  clicks         integer not null default 0,
  constraint newsletter_deliveries_issue check ((kind = 'issue') = (issue_id is not null))
);
create unique index if not exists newsletter_deliveries_once on newsletter_deliveries (issue_id, subscriber_id) where issue_id is not null;
create unique index if not exists newsletter_deliveries_one_welcome on newsletter_deliveries (subscriber_id) where kind = 'welcome';
create index if not exists newsletter_deliveries_queue_idx on newsletter_deliveries (not_before) where status = 'QUEUED';
create index if not exists newsletter_deliveries_subscriber_idx on newsletter_deliveries (subscriber_id, queued_at desc);
create index if not exists newsletter_deliveries_issue_idx on newsletter_deliveries (issue_id, status);
comment on table newsletter_deliveries is 'One email to one subscriber: confirmation, reminder, welcome or an edition. Status, attempts, error and clicks.';

create table if not exists newsletter_clicks (
  id          bigserial primary key,
  delivery_id uuid not null references newsletter_deliveries(id) on delete cascade,
  path        text not null check (char_length(path) <= 300),
  clicked_at  timestamptz not null default now(),
  geo_country char(2) check (geo_country ~ '^[A-Z]{2}$'),
  device      text check (device in ('mobile', 'tablet', 'desktop', 'bot', 'unknown'))
);
create index if not exists newsletter_clicks_delivery_idx on newsletter_clicks (delivery_id, clicked_at desc);
create index if not exists newsletter_clicks_at_idx on newsletter_clicks (clicked_at desc);
comment on table newsletter_clicks is 'Each click on a link of a newsletter (the page opened, the country seen by the network).';

-- Counters kept by the database itself.
create or replace function newsletter_count_click() returns trigger language plpgsql as $$
declare d record;
begin
  update newsletter_deliveries set clicks = clicks + 1, first_click_at = coalesce(first_click_at, new.clicked_at)
  where id = new.delivery_id returning issue_id, subscriber_id into d;
  if d.issue_id is not null then update newsletter_issues set clicks = clicks + 1 where id = d.issue_id; end if;
  update newsletter_subscribers set clicks = clicks + 1 where id = d.subscriber_id;
  return null;
end $$;
drop trigger if exists newsletter_clicks_count on newsletter_clicks;
create trigger newsletter_clicks_count after insert on newsletter_clicks for each row execute function newsletter_count_click();

create or replace function newsletter_count_delivery() returns trigger language plpgsql as $$
begin
  if new.status is distinct from old.status and new.status in ('SENT', 'FAILED') then
    if new.status = 'SENT' and new.kind in ('welcome', 'issue') then
      update newsletter_subscribers set sends = sends + 1, last_sent_at = new.sent_at, failures = 0 where id = new.subscriber_id;
    elsif new.status = 'SENT' then
      update newsletter_subscribers set failures = 0 where id = new.subscriber_id;
    else
      update newsletter_subscribers set failures = failures + 1 where id = new.subscriber_id;
    end if;
    if new.issue_id is not null then
      update newsletter_issues set sent = sent + (new.status = 'SENT')::int, failed = failed + (new.status = 'FAILED')::int where id = new.issue_id;
    end if;
  end if;
  return null;
end $$;
drop trigger if exists newsletter_deliveries_count on newsletter_deliveries;
create trigger newsletter_deliveries_count after update of status on newsletter_deliveries for each row execute function newsletter_count_delivery();

-- 3. Email journal ------------------------------------------------------------------------------------------
create table if not exists email_messages (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  category    text not null check (category in ('form_notification', 'newsletter_confirm', 'newsletter_reminder', 'newsletter_welcome',
                                                'newsletter_issue', 'report_confirm', 'report_review', 'report_delivery', 'report_refusal',
                                                'admin_login', 'other')),
  to_email    text not null check (char_length(to_email) <= 1000),
  contact_id  uuid references contacts(id) on delete set null,
  subject     text not null check (char_length(subject) <= 300),
  entity_type text check (char_length(entity_type) <= 40),
  entity_id   text check (char_length(entity_id) <= 64),
  provider    text check (char_length(provider) <= 20),
  status      text not null check (status in ('SENT', 'FAILED', 'SKIPPED')),
  error       text check (char_length(error) <= 300),
  message_id  text check (char_length(message_id) <= 300),
  attachments integer not null default 0,
  bytes       integer
);
create index if not exists email_messages_created_idx on email_messages (created_at desc);
create index if not exists email_messages_contact_idx on email_messages (contact_id, created_at desc);
create index if not exists email_messages_entity_idx on email_messages (entity_type, entity_id);
create index if not exists email_messages_category_idx on email_messages (category, created_at desc);
comment on table email_messages is 'Every email sent by the platform: recipient, subject, reason, related record and the answer of the mail server.';

-- A message to a single known address is attached to that person (internal notifications to the team are not).
create or replace function email_messages_link_contact() returns trigger language plpgsql as $$
begin
  if new.contact_id is null and new.category not in ('form_notification', 'report_review', 'admin_login') and position(',' in new.to_email) = 0 then
    select id into new.contact_id from contacts where email_normalized = lower(btrim(new.to_email));
  end if;
  return new;
end $$;
drop trigger if exists email_messages_contact on email_messages;
create trigger email_messages_contact before insert on email_messages for each row execute function email_messages_link_contact();

-- 4. Documents ----------------------------------------------------------------------------------------------
alter table report_requests add column if not exists downloads        integer not null default 0;
alter table report_requests add column if not exists last_download_at timestamptz;

create table if not exists documents (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null default 'season_report' check (kind in ('season_report')),
  report_id  uuid not null references report_requests(id) on delete cascade,
  ref        text not null check (char_length(ref) <= 40),
  purpose    text not null check (purpose in ('review', 'delivery', 'preview')),
  lang       char(2) not null check (lang in ('en', 'fr')),
  file_name  text not null check (char_length(file_name) <= 200),
  pages      integer check (pages between 1 and 500),
  bytes      integer not null check (bytes > 0),
  sha256     char(64) not null,
  content    bytea,
  created_by uuid references admin_users(id),
  created_at timestamptz not null default now()
);
create index if not exists documents_report_idx on documents (report_id, created_at desc);
create index if not exists documents_created_idx on documents (created_at desc);
comment on table documents is 'Each PDF generated for a request. The copy delivered to the person is kept byte for byte (content); review and preview copies keep their fingerprint only.';

alter table report_requests add column if not exists delivered_document_id uuid references documents(id) on delete set null;

create table if not exists document_events (
  id          bigserial primary key,
  report_id   uuid not null references report_requests(id) on delete cascade,
  document_id uuid references documents(id) on delete cascade,
  event       text not null check (event in ('generated', 'emailed', 'downloaded', 'previewed', 'admin_download')),
  at          timestamptz not null default now(),
  context_id  uuid references request_contexts(id) on delete set null,
  actor_id    uuid references admin_users(id),
  detail      jsonb not null default '{}'::jsonb
);
create index if not exists document_events_report_idx on document_events (report_id, at desc);
create index if not exists document_events_at_idx on document_events (at desc);
comment on table document_events is 'Life of each document: generated, emailed, downloaded by the person, previewed or downloaded by the team.';

create or replace function document_count_download() returns trigger language plpgsql as $$
begin
  if new.event = 'downloaded' then
    update report_requests set downloads = downloads + 1, last_download_at = new.at where id = new.report_id;
  end if;
  return null;
end $$;
drop trigger if exists document_events_count on document_events;
create trigger document_events_count after insert on document_events for each row execute function document_count_download();

-- 5. Season Planner use --------------------------------------------------------------------------------------
create table if not exists planner_runs (
  id           bigserial primary key,
  created_at   timestamptz not null default now(),
  session_hash text check (char_length(session_hash) <= 64),
  crop         text not null check (crop ~ '^[a-z]{2,20}$'),
  product      text check (product ~ '^[a-z_]{2,20}$'),
  mode         text not null check (mode in ('budget', 'crop')),
  area_ha      numeric(12, 3) check (area_ha >= 0),
  capital      numeric(16, 2) check (capital >= 0),
  currency     text check (currency in ('USD', 'XAF', 'EUR', 'RWF', 'KES', 'NGN')),
  water        text check (char_length(water) <= 20),
  system       text check (char_length(system) <= 20),
  land         text check (char_length(land) <= 20),
  market       text check (char_length(market) <= 20),
  start_month  date,
  state        text check (char_length(state) <= 40),
  ui_lang      char(2) check (ui_lang in ('en', 'fr')),
  geo_country  char(2) check (geo_country ~ '^[A-Z]{2}$'),
  device       text check (device in ('mobile', 'tablet', 'desktop', 'bot', 'unknown')),
  channel      text not null default 'web' check (channel in ('web', 'app'))
);
create index if not exists planner_runs_created_idx on planner_runs (created_at desc);
create index if not exists planner_runs_crop_idx on planner_runs (crop, created_at desc);
comment on table planner_runs is 'Anonymous use of the Season Planner: the settings of each plan, the country seen by the network, no person.';

-- 6. Views -----------------------------------------------------------------------------------------------------
drop view if exists contact_engagement;
drop view if exists contact_timeline;
drop view if exists admin_contacts;
drop view if exists admin_inbox;

create view admin_inbox as
  select 'message'::text as kind, s.id, s.created_at, s.updated_at, s.status::text as status, s.name, s.email, s.organization, s.country, s.language,
         s.contact_id, s.subject as topic, left(s.message, 160) as preview, s.context_id, rc.geo_country, rc.geo_city
  from contact_inquiries s left join request_contexts rc on rc.id = s.context_id
  union all
  select 'demo', s.id, s.created_at, s.updated_at, s.status::text, s.name, s.email, s.organization, s.country, s.language,
         s.contact_id, s.interest, left(coalesce(s.message, ''), 160), s.context_id, rc.geo_country, rc.geo_city
  from demo_requests s left join request_contexts rc on rc.id = s.context_id
  union all
  select 'quote', s.id, s.created_at, s.updated_at, s.status::text, s.name, s.email, s.organization, s.country, s.language,
         s.contact_id, s.offer, left(s.message, 160), s.context_id, rc.geo_country, rc.geo_city
  from quote_requests s left join request_contexts rc on rc.id = s.context_id
  union all
  select 'report', s.id, s.created_at, s.updated_at, s.status, s.name, s.email, null, null, s.ui_lang,
         s.contact_id, s.crop, coalesce(s.place, ''), s.context_id, rc.geo_country, rc.geo_city
  from report_requests s left join request_contexts rc on rc.id = s.context_id
  union all
  select 'newsletter', s.id, s.created_at, s.updated_at, s.status::text, null, s.email, null, null, s.language,
         s.contact_id, 'NEWSLETTER', '', s.context_id, rc.geo_country, rc.geo_city
  from newsletter_subscribers s left join request_contexts rc on rc.id = s.context_id;
comment on view admin_inbox is 'Every submission in one list, with a common shape: kind, status, person, topic, preview, and the country seen by the network.';

create view contact_timeline as
  select contact_id, created_at as at, 'submission'::text as type, kind as subtype, coalesce(topic, '') as title, status as detail, kind as ref_type, id::text as ref_id
  from admin_inbox where contact_id is not null
  union all
  select contact_id, created_at, 'email', category, subject, status, 'email', id::text from email_messages where contact_id is not null
  union all
  select s.contact_id, coalesce(d.sent_at, d.queued_at), 'newsletter', d.kind, coalesce('#' || i.number || ' ' || case when d.language = 'fr' then i.subject_fr else i.subject_en end, d.kind), d.status, 'newsletter', d.id::text
  from newsletter_deliveries d join newsletter_subscribers s on s.id = d.subscriber_id left join newsletter_issues i on i.id = d.issue_id
  where s.contact_id is not null and d.status <> 'QUEUED'
  union all
  select s.contact_id, k.clicked_at, 'click', 'newsletter', k.path, coalesce(k.geo_country::text, ''), 'newsletter', d.id::text
  from newsletter_clicks k join newsletter_deliveries d on d.id = k.delivery_id join newsletter_subscribers s on s.id = d.subscriber_id
  where s.contact_id is not null
  union all
  select r.contact_id, e.at, 'document', e.event, r.ref, coalesce(e.detail->>'purpose', ''), 'report', r.id::text
  from document_events e join report_requests r on r.id = e.report_id where r.contact_id is not null
  union all
  select n.entity_id, n.created_at, 'note', 'person', left(n.body, 160), '', 'person', n.id::text from notes n where n.entity_type = 'person';
comment on view contact_timeline is 'Everything that happened with one person, in time order: forms, emails, newsletters, clicks, documents, notes.';

-- Engagement: a simple, readable score. Quote 30, demo 25, report 20, message 15, confirmed subscription 10,
-- 3 per newsletter click (at most 30), 10 more when the last activity is less than 30 days old.
create view contact_engagement as
  with s as (
    select c.id as contact_id,
      (select count(*) from quote_requests q where q.contact_id = c.id) as quotes,
      (select count(*) from demo_requests d where d.contact_id = c.id) as demos,
      (select count(*) from report_requests r where r.contact_id = c.id and r.status <> 'PENDING_EMAIL') as reports,
      (select count(*) from contact_inquiries m where m.contact_id = c.id) as messages,
      exists (select 1 from newsletter_subscribers n where n.contact_id = c.id and n.status = 'SUBSCRIBED' and n.confirmed_at is not null) as subscriber,
      coalesce((select sum(n.clicks) from newsletter_subscribers n where n.contact_id = c.id), 0) as clicks,
      c.last_seen_at
    from contacts c where c.erased_at is null
  )
  select contact_id, quotes, demos, reports, messages, subscriber, clicks,
         (30 * least(quotes, 2) + 25 * least(demos, 2) + 20 * least(reports, 3) + 15 * least(messages, 2) + 10 * subscriber::int
          + least(3 * clicks, 30) + case when last_seen_at > now() - interval '30 days' then 10 else 0 end)::int as score
  from s;
comment on view contact_engagement is 'Engagement score per person, from 0: quote 30, demo 25, report 20, message 15, subscription 10, 3 per click (30 at most), 10 when active in the last 30 days.';

create view admin_contacts as
  select c.id, c.email, c.email_normalized, c.full_name, c.organization, c.country, c.phone, c.language, c.first_seen_at, c.last_seen_at,
         c.erased_at, c.created_at, c.updated_at, c.geo_country, c.geo_city,
         (select count(*) from admin_inbox i where i.contact_id = c.id)::int as submissions,
         (select max(i.created_at) from admin_inbox i where i.contact_id = c.id) as last_submission_at,
         exists (select 1 from newsletter_subscribers n where n.contact_id = c.id and n.status = 'SUBSCRIBED') as subscribed,
         coalesce(e.score, 0) as score,
         case when coalesce(e.score, 0) >= 50 then 'hot' when coalesce(e.score, 0) >= 25 then 'warm' else 'cold' end as level
  from contacts c left join contact_engagement e on e.contact_id = c.id;

-- 7. Erasure and housekeeping ---------------------------------------------------------------------------------
create or replace function erase_contact(p_contact uuid) returns boolean language plpgsql as $$
declare
  tag text := 'erased-' || replace(p_contact::text, '-', '') || '@invalid';
  old_email text;
begin
  select email_normalized into old_email from contacts where id = p_contact and erased_at is null;
  if old_email is null then return false; end if;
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
  update newsletter_deliveries set email = tag where subscriber_id in (select id from newsletter_subscribers where contact_id = p_contact);
  update newsletter_subscribers set email = tag, email_normalized = 'erased-' || replace(id::text, '-', '') || '@invalid',
         status = 'UNSUBSCRIBED', unsubscribed_at = coalesce(unsubscribed_at, now()), unsubscribe_reason = 'erasure',
         confirm_token_hash = null, source_page = null where contact_id = p_contact;
  update documents set content = null where report_id in (select id from report_requests where contact_id = p_contact);
  update report_requests set name = 'Erased', email = tag, phone = null, place = null, plan_input = '{}'::jsonb,
         plan_summary = '{}'::jsonb where contact_id = p_contact;
  update email_messages set to_email = tag where contact_id = p_contact or lower(to_email) = old_email;
  update request_contexts set geo_city = null, geo_region = null, ip_hash = null
  where id in (select context_id from contact_inquiries where contact_id = p_contact union select context_id from demo_requests where contact_id = p_contact
               union select context_id from quote_requests where contact_id = p_contact union select context_id from newsletter_subscribers where contact_id = p_contact
               union select context_id from report_requests where contact_id = p_contact);
  update contacts set email = tag, email_normalized = tag, full_name = null, organization = null, phone = null, geo_city = null,
         erased_at = now() where id = p_contact;
  return true;
end $$;
comment on function erase_contact(uuid) is 'Right to erasure: replaces the personal data of one person everywhere, including emails sent, newsletter deliveries and stored PDFs.';

create or replace function purge_expired() returns void language sql as $$
  delete from admin_login_tokens where expires_at < now() - interval '1 day';
  delete from admin_sessions where expires_at < now() - interval '30 days';
  delete from rate_limits where expires_at < now() - interval '1 hour';
  -- Unconfirmed subscriptions are forgotten after 30 days: no consent, no data.
  delete from newsletter_subscribers where status = 'PENDING' and confirmed_at is null and created_at < now() - interval '30 days';
$$;

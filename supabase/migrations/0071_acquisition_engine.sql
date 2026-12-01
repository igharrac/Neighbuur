-- ══════════════════════════════════════════════════════════════
-- Acquisition Engine — kandidaten-pijplijn voor vakman-werving
-- (Hermes onderzoekt/bereidt voor, een mens keurt goed/contacteert).
--
-- Bewust GEEN uitbreiding van professional_profiles: die tabel is
-- exclusief voor echt geregistreerde vakmensen (not-null FK naar
-- profiles). Kandidaten vóór aanmelding bestaan hier apart.
--
-- Bewust GEEN publieke RLS-policy, ook geen "eigen rij"-policy —
-- dit bevat persoonsgegevens van nog niet-geregistreerde mensen/
-- bedrijven, strenger dan blog_posts. Uitsluitend service-role.
-- ══════════════════════════════════════════════════════════════

create table acquisition_candidates (
  id                          uuid primary key default gen_random_uuid(),
  company_name                text not null,
  company_slug                text not null,
  contact_first_name          text,
  contact_last_name           text,
  email                       text,
  phone                       text,
  website                     text,
  kvk_number                  text,
  city                        text not null,
  category_id                 uuid references categories(id),
  source                      text,
  status                      text not null default 'discovery'
                                check (status in ('discovery', 'qualifying', 'prepared', 'approved', 'contacted', 'follow_up', 'onboarded', 'rejected')),
  do_not_contact              boolean not null default false,
  consent_notes               text,
  research_notes              text,
  suggested_message           text,
  assigned_channel            text check (assigned_channel in ('whatsapp', 'email', 'phone')),
  rejection_reason            text,
  converted_professional_id   uuid references professional_profiles(id),
  created_at                  timestamptz not null default now(),
  updated_at                  timestamptz not null default now()
);

alter table acquisition_candidates enable row level security;
-- Bewust geen policies toegevoegd — zonder policy is de tabel met RLS
-- aan standaard gesloten voor anon/authenticated, alleen service-role
-- (createAdminSupabase) komt erbij.

create index idx_acquisition_candidates_company_slug_city on acquisition_candidates (company_slug, city);
create index idx_acquisition_candidates_kvk_number on acquisition_candidates (kvk_number) where kvk_number is not null;
create index idx_acquisition_candidates_status on acquisition_candidates (status);

create table acquisition_events (
  id            uuid primary key default gen_random_uuid(),
  candidate_id  uuid not null references acquisition_candidates(id) on delete cascade,
  actor         text not null check (actor in ('hermes', 'admin')),
  action        text not null,
  created_at    timestamptz not null default now()
);

alter table acquisition_events enable row level security;
-- Zelfde als hierboven: geen policies, uitsluitend service-role.

create index idx_acquisition_events_candidate_id on acquisition_events (candidate_id);

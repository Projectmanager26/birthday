-- ============================================================================
-- Celestial Wish v4 - Complete Supabase Schema, RLS & Super Admin Seed
-- Run this entire script once in Supabase Dashboard -> SQL Editor
-- ============================================================================

create extension if not exists "pgcrypto";

create table if not exists public.app_users (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  full_name text not null,
  role text not null check (role in ('super_admin', 'admin', 'user')),
  password_hash text not null,
  password_salt text not null,
  created_by uuid references public.app_users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.templates (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  description text,
  manifest jsonb not null default '{"minPhotos":1,"maxPhotos":6,"cutouts":3,"hasMusic":true,"hasLetter":true}'::jsonb,
  html_template text,
  is_builtin boolean not null default false,
  created_by uuid references public.app_users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.wishes (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  recipient_name text not null,
  birthdate text,
  curtain_open_iso text,
  passcode_hash text not null,
  passcode_salt text not null,
  template_slug text not null default 'cosmic-moon-3d',
  theme_config jsonb not null default '{"accent":"#38bdf8","secondary":"#818cf8","bg":"#020617"}'::jsonb,
  content_config jsonb not null default '{}'::jsonb,
  media_config jsonb not null default '{"photos":[],"photoHistory":{},"cutouts":[],"musicUrl":""}'::jsonb,
  is_active boolean not null default true,
  views_count integer not null default 0,
  created_by uuid not null references public.app_users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Grant full privileges to service_role and postgres so server API never hits permission denied
grant usage on schema public to postgres, anon, authenticated, service_role;
grant all on all tables in schema public to postgres, service_role;
grant all on all sequences in schema public to postgres, service_role;

alter table public.app_users enable row level security;
alter table public.templates enable row level security;
alter table public.wishes enable row level security;

drop policy if exists "deny_anon_app_users" on public.app_users;
create policy "deny_anon_app_users" on public.app_users
  for all to anon using (false) with check (false);

drop policy if exists "deny_anon_wishes" on public.wishes;
create policy "deny_anon_wishes" on public.wishes
  for all to anon using (false) with check (false);

drop policy if exists "read_templates_public" on public.templates;
create policy "read_templates_public" on public.templates
  for select to anon using (true);

-- Seed built-in templates
insert into public.templates (slug, name, description, manifest, is_builtin)
values
  (
    'cosmic-moon-3d',
    'Cosmic Moon Gala 3D',
    'Velvet theater curtains, glowing moon & starfield, fireworks, interactive candle-blowing cake, 6-photo gallery, animated cutouts & wax-seal letter.',
    '{"minPhotos":1,"maxPhotos":6,"cutouts":3,"hasMusic":true,"hasLetter":true}'::jsonb,
    true
  ),
  (
    'polaroid-scrapbook-10',
    'Polaroid Scrapbook (10 Photos)',
    'Tilted Polaroid memory board supporting up to 10 photos, floating cutouts, custom music & wax-seal letter.',
    '{"minPhotos":1,"maxPhotos":10,"cutouts":2,"hasMusic":true,"hasLetter":true}'::jsonb,
    true
  )
on conflict (slug) do nothing;

-- Seed Super Admin Account
insert into public.app_users (email, full_name, role, password_hash, password_salt)
values (
  'pranavpatel.pps@gmail.com',
  'Pranav Patel',
  'super_admin',
  'bb7a360bb46e064dbbb2ccca4f50be121a4251c78530b18cf3e7276ce734dcb3',
  'c3e2f0f723f7f2b5446a19a8243e584b'
)
on conflict (email) do update set
  role = 'super_admin',
  password_hash = excluded.password_hash,
  password_salt = excluded.password_salt;

-- Storage bucket for photos, cutouts & music
insert into storage.buckets (id, name, public)
values ('wish-media', 'wish-media', true)
on conflict (id) do nothing;

drop policy if exists "Public Read Wish Media" on storage.objects;
create policy "Public Read Wish Media" on storage.objects
  for select using (bucket_id = 'wish-media');

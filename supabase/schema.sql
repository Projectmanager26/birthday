-- ============================================================================
-- Celestial Wish v6 - Complete Supabase Schema, RLS & Super Admin Seed
-- Safe to run on both fresh and existing databases!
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
  manifest jsonb not null default '{"allowUnlimitedPhotos":true,"allow3DModels":true,"hasMusic":true,"hasLetter":true}'::jsonb,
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
  template_slug text not null default 'velvet-theater-gala',
  theme_config jsonb not null default '{"accent":"#38bdf8","secondary":"#818cf8","bg":"#020617"}'::jsonb,
  content_config jsonb not null default '{}'::jsonb,
  media_config jsonb not null default '{"photos":[],"cutouts":[],"models3d":[],"musicUrl":"","musicTitle":""}'::jsonb,
  is_active boolean not null default true,
  views_count integer not null default 0,
  created_by uuid not null references public.app_users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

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

insert into public.templates (slug, name, description, manifest, is_builtin)
values
  (
    'velvet-theater-gala',
    'Velvet Theater Gala (Classic Curtain)',
    'Classic midnight theater stage with smooth-opening curtains, starfield & moon, fireworks, candle-blowing cake, unlimited photos, 3D models & sealed letter.',
    '{"allowUnlimitedPhotos":true,"allow3DModels":true,"hasMusic":true,"hasLetter":true}'::jsonb,
    true
  ),
  (
    'cosmic-moon-3d',
    'Cosmic Moon Gala 3D',
    'Deep space neon sky with moon glow, fireworks, interactive candle cake, unlimited photos, 3D models & sealed letter.',
    '{"allowUnlimitedPhotos":true,"allow3DModels":true,"hasMusic":true,"hasLetter":true}'::jsonb,
    true
  ),
  (
    'polaroid-scrapbook',
    'Polaroid Scrapbook Gallery',
    'Tilted Polaroid memory cards with unlimited photos, 3D keepsake models, floating cutouts & sealed letter.',
    '{"allowUnlimitedPhotos":true,"allow3DModels":true,"hasMusic":true,"hasLetter":true}'::jsonb,
    true
  ),
  (
    'royal-velvet-gold',
    'Royal Velvet & Gold',
    'Rich crimson & champagne gold celebration stage with unlimited photos, 3D models & sealed letter.',
    '{"allowUnlimitedPhotos":true,"allow3DModels":true,"hasMusic":true,"hasLetter":true}'::jsonb,
    true
  )
on conflict (slug) do nothing;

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

insert into storage.buckets (id, name, public)
values ('wish-media', 'wish-media', true)
on conflict (id) do nothing;

drop policy if exists "Public Read Wish Media" on storage.objects;
create policy "Public Read Wish Media" on storage.objects
  for select using (bucket_id = 'wish-media');

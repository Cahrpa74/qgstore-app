create table if not exists public.team_users (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  name text not null,
  role text not null default 'member'
    check (role in ('super_admin', 'member')),
  permissions jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  password_hash text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.team_users enable row level security;

revoke all privileges on table public.team_users from public, anon, authenticated;
grant select, insert, update, delete on table public.team_users to service_role;

-- Index for lookups by email (used during team member sign-in).
create index if not exists team_users_email_idx on public.team_users (email);
-- Index for active-member lookups used by session resolution.
create index if not exists team_users_active_idx on public.team_users (is_active);

-- Seed note: the office admin (OFFICE_USERNAME) is available as a super_admin
-- through the existing office session even before this table is populated. The
-- server seeds an in-memory fallback from OFFICE_USERNAME/OFFICE_PASSWORD when
-- Supabase is not configured or the team_users table is not yet applied.

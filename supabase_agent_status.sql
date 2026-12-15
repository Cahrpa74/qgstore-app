create table if not exists public.agent_status (
  agent_name text primary key,
  team text not null default 'Tech'
    check (team in ('Tech', 'Operations', 'Sales')),
  status text not null default 'idle'
    check (status in ('idle', 'working', 'error', 'done')),
  current_task text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.agent_status enable row level security;

revoke all privileges on table public.agent_status from public, anon, authenticated;

drop policy if exists "Agent status is readable by app clients" on public.agent_status;

insert into public.agent_status (agent_name, team, status, current_task)
values
  ('App Builder', 'Tech', 'idle', ''),
  ('Security & Deploy', 'Tech', 'idle', ''),
  ('UI & 3D Designer', 'Tech', 'idle', ''),
  ('AI Architect & Scout', 'Tech', 'idle', ''),
  ('LeadGen & Verify', 'Tech', 'idle', ''),
  ('Locator', 'Operations', 'idle', ''),
  ('Pricing', 'Operations', 'idle', ''),
  ('Sales Agent', 'Sales', 'idle', ''),
  ('Client Closer & Follow-Up', 'Sales', 'idle', '')
on conflict (agent_name) do nothing;

do $$
begin
  if exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'agent_status'
  ) then
    alter publication supabase_realtime drop table public.agent_status;
  end if;
end
$$;

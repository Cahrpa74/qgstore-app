create table if not exists public.agent_status (
  agent_name text primary key,
  status text not null default 'idle'
    check (status in ('idle', 'working', 'error', 'done')),
  current_task text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.agent_status enable row level security;

revoke all privileges on table public.agent_status from public, anon, authenticated;

drop policy if exists "Agent status is readable by app clients" on public.agent_status;

insert into public.agent_status (agent_name, status, current_task)
values
  ('App Builder', 'idle', ''),
  ('Scraper & API', 'idle', ''),
  ('Security & Deploy', 'idle', ''),
  ('UI & 3D Designer', 'idle', ''),
  ('AI Architect & Scout', 'idle', ''),
  ('Booking & Ops Agent', 'idle', ''),
  ('Pricing & Hotel Analyst', 'idle', ''),
  ('Client Closer & Follow-Up', 'idle', '')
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

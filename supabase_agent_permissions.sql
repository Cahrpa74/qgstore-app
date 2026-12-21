-- Per-agent tool scope grants managed by super_admin (server uses the service role key).
create table if not exists public.agent_tool_permissions (
  agent_name text primary key,
  scopes jsonb not null default '[]'::jsonb,
  updated_by text,
  updated_at timestamptz not null default now()
);

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'agent_tool_permissions_scopes_array'
      and conrelid = 'public.agent_tool_permissions'::regclass
  ) then
    alter table public.agent_tool_permissions
      add constraint agent_tool_permissions_scopes_array
      check (jsonb_typeof(scopes) = 'array');
  end if;
end $$;

alter table public.agent_tool_permissions enable row level security;
revoke all privileges on table public.agent_tool_permissions from public, anon, authenticated;
-- No policies: only the server's service role can read or write this table.

-- Valid scopes (all 9 unlocked for all 9 agents; managed by super_admin):
--   github_repo, gmail, outlook, platform_ops, mailshake,
--   signnow, supabase, hostinger, enrichment_apis
insert into public.agent_tool_permissions (agent_name, scopes, updated_by)
values
  ('App Builder', '["github_repo"]'::jsonb, 'seed'),
  ('Security & Deploy', '["platform_ops","hostinger"]'::jsonb, 'seed'),
  ('UI & 3D Designer', '["github_repo"]'::jsonb, 'seed'),
  ('AI Architect & Scout', '[]'::jsonb, 'seed'),
  ('LeadGen & Verify', '["platform_ops","enrichment_apis","supabase"]'::jsonb, 'seed'),
  ('Locator', '["platform_ops","gmail","outlook"]'::jsonb, 'seed'),
  ('Pricing', '["platform_ops","supabase"]'::jsonb, 'seed'),
  ('Sales Agent', '["gmail","outlook","mailshake"]'::jsonb, 'seed'),
  ('Client Closer & Follow-Up', '["gmail","outlook","mailshake","signnow"]'::jsonb, 'seed')
on conflict (agent_name) do nothing;

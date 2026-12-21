-- Per-agent tool scope grants managed by super_admin (server uses the service role key).
create table if not exists public.agent_tool_permissions (
  agent_name text primary key,
  scopes jsonb not null default '[]'::jsonb,
  updated_by text,
  updated_at timestamptz not null default now()
);

alter table public.agent_tool_permissions enable row level security;
revoke all privileges on table public.agent_tool_permissions from public, anon, authenticated;
-- No policies: only the server's service role can read or write this table.

-- Scopes: github_repo, gmail, outlook, platform_ops. Default is no access.

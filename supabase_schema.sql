-- DuoFin individual: execute no SQL Editor do projeto Supabase.
-- O backup legado permanece fora do banco até a importação explícita pelo usuário.
create table if not exists public.user_workspaces (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.user_workspaces enable row level security;

drop policy if exists "read own workspace" on public.user_workspaces;
drop policy if exists "insert own workspace" on public.user_workspaces;
drop policy if exists "update own workspace" on public.user_workspaces;
drop policy if exists "delete own workspace" on public.user_workspaces;

create policy "read own workspace" on public.user_workspaces
  for select to authenticated using (user_id = (select auth.uid()));
create policy "insert own workspace" on public.user_workspaces
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "update own workspace" on public.user_workspaces
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "delete own workspace" on public.user_workspaces
  for delete to authenticated using (user_id = (select auth.uid()));

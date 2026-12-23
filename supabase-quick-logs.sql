-- Quick log: direction and confluences picked before a trade, locked with the time they were saved.
-- Run in the Supabase SQL Editor. Safe to re-run. Private to the owner: no coach policy, on purpose.
create table if not exists public.quick_logs (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  -- Set by the server. The app has no permission to send or change it.
  locked_at timestamptz not null default now()
);
alter table public.quick_logs enable row level security;
drop policy if exists "Users own their quick logs" on public.quick_logs;
create policy "Users own their quick logs" on public.quick_logs
  for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create index if not exists idx_quick_logs_user_id on public.quick_logs(user_id, locked_at desc);

revoke all on public.quick_logs from anon, authenticated;
grant select, insert (id, user_id, data), update (data) on public.quick_logs to authenticated;

-- Business page: expenses, income, subscriptions and tax transfers.
-- Private to the owner: no coach policy, on purpose.
create table if not exists public.business_entries (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.business_entries enable row level security;
drop policy if exists "Users own their business entries" on public.business_entries;
create policy "Users own their business entries" on public.business_entries
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create index if not exists idx_business_entries_user_id on public.business_entries(user_id);

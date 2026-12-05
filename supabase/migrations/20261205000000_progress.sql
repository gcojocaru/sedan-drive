-- One row per player: the record player-progress.js keeps (wallet, garage, squares, log, cars, taxi rides), changed
-- by compare-and-swap on `version` (online-store.js). Each player reaches only their own row.
create table public.progress (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  record jsonb not null check (pg_column_size(record) < 262144),
  version integer not null default 1,
  updated_at timestamptz not null default now()
);

alter table public.progress enable row level security;
-- (explicit: projects can be set not to expose new tables to the API)
revoke all on public.progress from anon, authenticated;
grant select, insert, update on public.progress to authenticated;

create policy "own progress" on public.progress for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create function public.progress_touched() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
create trigger progress_touched before update on public.progress for each row execute function public.progress_touched();

create table if not exists public.leagues (
  id text primary key,
  state jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.leagues enable row level security;

drop policy if exists "Allow public read" on public.leagues;
drop policy if exists "Allow public insert" on public.leagues;
drop policy if exists "Allow public update" on public.leagues;

create policy "Allow public read"
on public.leagues for select
to anon
using (true);

create policy "Allow public insert"
on public.leagues for insert
to anon
with check (true);

create policy "Allow public update"
on public.leagues for update
to anon
using (true)
with check (true);

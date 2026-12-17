-- Stato di ogni rilevazione, scritto dallo scraper: "running" all'avvio, poi
-- "done" (completata) o "blocked" (interrotta perché Google bloccava le ricerche).
-- Una rilevazione rimasta "running" a lungo è stata interrotta da GitHub (limite di tempo).
create table if not exists public.scrape_runs (
  run_at      timestamptz primary key,
  started_at  timestamptz not null default now(),
  finished_at timestamptz,
  status      text not null default 'running' check (status in ('running', 'done', 'blocked')),
  trips       integer
);

alter table public.scrape_runs enable row level security;

drop policy if exists "utente autorizzato legge le rilevazioni" on public.scrape_runs;
create policy "utente autorizzato legge le rilevazioni"
  on public.scrape_runs for select to authenticated
  using ((select public.is_allowed_user()));

grant select on public.scrape_runs to authenticated;
grant select, insert, update, delete on public.scrape_runs to service_role;
revoke all on public.scrape_runs from anon;

-- Il registro include anche le rilevazioni appena avviate (ancora senza ricerche)
-- e il loro stato. Le colonne esistenti restano invariate; se ne aggiungono due.
create or replace view public.run_log
with (security_invoker = true)
as
with s as (
  select
    run_at,
    count(distinct trip_id)                      as trips,
    count(*)                                     as searches,
    count(*) filter (where status = 'ok')        as ok,
    count(*) filter (where status = 'empty')     as empty,
    count(*) filter (where status = 'error')     as error,
    coalesce(sum(found_count), 0)                as found,
    coalesce(sum(results_count), 0)              as saved
  from public.searches
  group by run_at
)
select
  coalesce(s.run_at, r.run_at)                   as run_at,
  coalesce(s.trips, 0)                           as trips,
  coalesce(s.searches, 0)                        as searches,
  coalesce(s.ok, 0)                              as ok,
  coalesce(s.empty, 0)                           as empty,
  coalesce(s.error, 0)                           as error,
  coalesce(s.found, 0)                           as found,
  coalesce(s.saved, 0)                           as saved,
  r.status                                       as run_status,
  r.trips                                        as planned_trips
from s
full join public.scrape_runs r on r.run_at = s.run_at;

grant select on public.run_log to authenticated, service_role;

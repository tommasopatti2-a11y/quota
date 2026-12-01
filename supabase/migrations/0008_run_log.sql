-- Registro delle rilevazioni per la schermata Account: una riga per esecuzione
-- dello scraper (tutte le ricerche di un'esecuzione condividono run_at).
create or replace view public.run_log
with (security_invoker = true)
as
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
group by run_at;

grant select on public.run_log to authenticated, service_role;

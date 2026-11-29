#!/usr/bin/env bash
# Applica al database Supabase le migrazioni di supabase/migrations/ non ancora eseguite.
# Le migrazioni applicate sono registrate in public.schema_migrations; ogni file viene
# eseguito in un'unica transazione insieme alla sua registrazione (tutto o niente).
#
# Uso: SUPABASE_DB_URL=postgresql://... scripts/applica_migrazioni.sh
set -euo pipefail
cd "$(dirname "$0")/.."

: "${SUPABASE_DB_URL:?Manca SUPABASE_DB_URL (secret del repository)}"
psql_q() { psql "$SUPABASE_DB_URL" -X -q -t -A -v ON_ERROR_STOP=1 "$@"; }

psql_q <<'SQL'
set client_min_messages = warning;
create table if not exists public.schema_migrations (
  name       text primary key,
  applied_at timestamptz not null default now()
);
alter table public.schema_migrations enable row level security;
revoke all on public.schema_migrations from anon, authenticated;
SQL

# Primo avvio su un database già configurato a mano: registra come applicate le
# migrazioni eseguite prima dell'automazione (elenco in supabase/gia_applicate.txt).
if [ "$(psql_q -c "select count(*) from public.schema_migrations")" = "0" ] &&
   [ "$(psql_q -c "select to_regclass('public.trips') is not null")" = "t" ]; then
  while read -r nome; do
    [ -z "$nome" ] && continue
    psql_q -c "insert into public.schema_migrations (name) values ('$nome') on conflict do nothing"
    echo "Già presente (applicata a mano): $nome"
  done < supabase/gia_applicate.txt
fi

applicate=0
for file in $(ls supabase/migrations/*.sql | sort); do
  nome=$(basename "$file")
  if [ "$(psql_q -c "select count(*) from public.schema_migrations where name = '$nome'")" = "1" ]; then
    continue
  fi
  echo "Applico $nome…"
  psql_q -1 -f "$file" -c "insert into public.schema_migrations (name) values ('$nome')"
  applicate=$((applicate + 1))
done
echo "Migrazioni applicate in questa esecuzione: $applicate"

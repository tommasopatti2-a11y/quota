# Quota

Monitoraggio automatico dei prezzi dei voli con un'app mobile personale per consultarli.

| Parte | Dove | Cosa fa |
|---|---|---|
| Scraper | `flight_monitor.py`, `google_voli.py` + `.github/workflows/monitor.yml` | Due volte al giorno apre Google Voli con un browser (Chromium) per ogni data dei viaggi attivi e salva i prezzi su Supabase; log anonimi, si mantiene attivo da solo |
| Database | `supabase/migrations/` + `.github/workflows/migrazioni.yml` | Postgres su Supabase (piano gratuito), con login e regole di accesso (RLS); le nuove migrazioni si applicano da sole al merge su `main` |
| App | `app/` | **Quota**, PWA installabile su Android: viaggi (anche tra città, con gruppi e duplicazione), dashboard prezzi, registro delle rilevazioni |

La configurazione passo passo (Supabase, secret di GitHub, Cloudflare Pages, installazione sul telefono) è in [`docs/SETUP.md`](docs/SETUP.md).

## Modello dati

- `trips` — viaggi monitorati (ID stabile: il nome si può cambiare senza perdere lo storico).
- `searches` — una riga per ogni data cercata in ogni rilevazione, con esito `ok` / `empty` / `error`:
  così una data mancante per errore dello scraper non viene confusa con "nessun volo".
- `results` — per ogni ricerca riuscita le alternative utili: tutti i voli se sono al massimo 10 (15 per i viaggi tra città), altrimenti i più economici, il diretto e l'1 scalo più economici, i più veloci, i migliori compromessi per ogni priorità e il più economico di ogni coppia di aeroporti. `price` è il **totale per tutti i passeggeri** del viaggio.
- `schema_migrations` — migrazioni già applicate dal workflow *Migrazioni database*.

### Viaggi tra città

Partenza e destinazione possono essere un aeroporto (es. `FCO`) o una città con più aeroporti, indicata con il codice metropolitano IATA (es. `ROM` = Fiumicino + Ciampino, `LON` = i 5 aeroporti di Londra). Google Voli accetta direttamente le città: **una sola ricerca** per data copre tutte le combinazioni. Per ogni volo si salvano gli aeroporti effettivi (`results.origin_airport`, `destination_airport`); la dashboard li mostra, permette di filtrarli e confronta i prezzi per coppia di aeroporti. Le città sono generate da `scripts/build_airports.py` (escluse quelle il cui codice coincide con un aeroporto, es. `IST`).

### Scelta del volo consigliato

Ogni viaggio ha una **priorità** (`risparmio`, `equilibrio`, `comodita`) che pesa prezzo, tempo e scali:

    costo percepito a persona = prezzo a persona + €/ora × ore di viaggio + € per scalo × scali

| Priorità | €/ora | € per scalo |
|---|---|---|
| Risparmio | 5 | 10 |
| Equilibrio | 20 | 30 |
| Comodità | 50 | 75 |

Il volo **consigliato** di una data è quello con il costo percepito più basso. I pesi sono definiti in `public.priority_weights` (SQL) e replicati in `PESI_PRIORITA` (`flight_monitor.py`, usati solo per scegliere quali voli salvare).

### Viste e funzioni

- `trip_dashboard(trip)`: in un'unica chiamata tutti i dati aggregati della dashboard (prezzi normalizzati a persona, criteri di scelta, statistiche per compagnia, scali e aeroporti).
- `run_log`: una riga per rilevazione, usata dal registro nella schermata Account.
- `trip_runs`, `min_by_flight_date`: viste di supporto.

L'elenco aeroporti dell'app (`app/src/data/airports.json`) si rigenera con `python scripts/build_airports.py`.

## Come lo scraper legge Google Voli

La pagina che Google invia subito contiene spesso pochi voli o nessuno: il resto arriva poco dopo con una richiesta `GetShoppingResults` fatta dagli script della pagina. Per questo `google_voli.py` apre la pagina con Chromium (Playwright), aspetta quella risposta e la legge, includendo sia i "voli migliori" sia gli "altri voli". `searches.found_count` registra quanti voli ha restituito Google; nell'app la schermata *Dati grezzi* mostra l'esito di ogni ricerca.

Prova di una singola ricerca, senza database:

```bash
python -m playwright install chromium
python flight_monitor.py --prova FCO GLA 2027-08-10 4
```

## Migrazioni del database

Le modifiche allo schema sono file numerati in `supabase/migrations/`. Al merge su `main`, il workflow **Migrazioni database** (`scripts/applica_migrazioni.sh`) esegue quelli nuovi, ciascuno in un'unica transazione, e li registra in `public.schema_migrations`. Richiede il secret `SUPABASE_DB_URL` (vedi `docs/SETUP.md`).

## Test

- **Scraper:** `python -m pytest tests`. Usa una risposta reale di Google Voli salvata in `tests/fixtures/` e simula Google e Supabase nel flusso completo, log anonimi compresi.
- **App:** `cd app && npx playwright test`. Test end-to-end su un telefono Android emulato con Supabase simulato (`app/e2e/mock.ts`): viaggi, città, gruppi, duplicazione, eliminazione, dashboard, registro delle rilevazioni.

Il workflow **Test** li esegue a ogni pull request e su `main`.

## Sviluppo locale

```bash
pip install -r requirements.txt
DRY_RUN=1 SUPABASE_URL=... SUPABASE_SECRET_KEY=... python flight_monitor.py   # cerca ma non scrive
```

```bash
cd app && npm install && cp .env.example .env.local && npm run dev
```

# Configurazione di Quota

Tutto gira su piani gratuiti:

- **Supabase**: database e login;
- **GitHub Actions**: scraper e migrazioni del database (repository pubblico, minuti illimitati);
- **Cloudflare Pages**: app.

Servono circa 30 minuti, una volta sola. Questa guida serve anche per ricostruire tutto da zero.

## 1. Supabase

1. Crea un account su <https://supabase.com> e un nuovo progetto (regione consigliata: *Central EU (Frankfurt)*). Scegli una password del database fatta **solo di lettere e numeri** e annotala: servirà al passo 2.
2. **Authentication → Users → Add user → Create new user**: inserisci la tua email e una password robusta, spunta *Auto confirm user*.
3. **Authentication → Sign In / Providers**: disattiva *Allow new users to sign up*.
4. **Project Settings → API Keys**: annota
   - *Project URL* (es. `https://abcd1234.supabase.co`);
   - la **publishable key** (`sb_publishable_…`) → va nell'app, è pubblica per design;
   - la **secret key** (`sb_secret_…`) → **solo** nei secret di GitHub. Non metterla mai nell'app né in un file del repository.

> I progetti gratuiti inattivi per 7 giorni vengono messi in pausa: le due rilevazioni giornaliere lo mantengono attivo.

## 2. GitHub (scraper e migrazioni)

Nel repository: **Settings → Secrets and variables → Actions → New repository secret**:

| Nome | Valore |
|---|---|
| `SUPABASE_URL` | Project URL |
| `SUPABASE_SECRET_KEY` | secret key |
| `SUPABASE_DB_URL` | stringa di connessione al database (vedi sotto) |

**`SUPABASE_DB_URL`**:

1. In Supabase premi **Connect** (in alto) → **Connection String** → tipo **URI**, metodo **Session pooler**. La connessione diretta non è raggiungibile da GitHub Actions, che non usa IPv6.
2. Copia la stringa e sostituisci `[YOUR-PASSWORD]`, **parentesi quadre comprese**, con la password del database. Il risultato è del tipo:
   `postgresql://postgres.<codice-progetto>:<password>@aws-0-<regione>.pooler.supabase.com:5432/postgres`.
   L'utente deve essere `postgres.<codice-progetto>`. Se non ricordi la password: **Project Settings → Database → Reset database password**.

### Creare il database

**Actions → Migrazioni database → Run workflow.** Il workflow esegue tutti i file di `supabase/migrations/` e registra quelli applicati in `public.schema_migrations`. In seguito parte da solo a ogni merge su `main` che contiene nuove migrazioni.

Poi, una volta sola, autorizza il tuo utente: copia lo **User UID** (Supabase → Authentication → Users) ed esegui nel **SQL Editor**:

```sql
insert into public.allowed_users (user_id) values ('INCOLLA-QUI-LO-USER-UID');
```

### Scraper

Il workflow **Monitoraggio voli** parte due volte al giorno (06:00 e 17:00 UTC, cioè 07:00 e 18:00 in Italia con l'ora solare). GitHub a volte lo avvia con qualche minuto, o anche qualche ora, di ritardo. Per una prova immediata, dopo aver creato almeno un viaggio: **Actions → Monitoraggio voli → Run workflow**.

- **Durata:** circa 15 secondi per data cercata, attese comprese (Google rifiuta alcune richieste e lo scraper riprova), più circa 1 minuto per preparare il browser. Il limite è 150 minuti per esecuzione, cioè circa 600 date (una quarantina di viaggi con finestra ±3).
- **Sospensione per inattività:** nei repository pubblici GitHub sospende i workflow programmati dopo 60 giorni senza attività. Lo scraper riattiva sé stesso a ogni esecuzione per evitarlo. Se dovesse comunque fermarsi, nell'app compare un avviso nella schermata **Account** dopo 14 ore senza rilevazioni: riattivalo da **Actions → Monitoraggio voli → Enable workflow**.
- **Log:** sono pubblici, quindi non riportano nomi dei viaggi, tratte né date.

## 3. Cloudflare Pages (app)

1. Su GitHub dai a Cloudflare l'accesso al repository: foto profilo → **Settings → Applications → Installed GitHub Apps → Cloudflare Workers and Pages → Configure → Repository access** → aggiungi `quota`. Se l'app non compare, te lo chiederà Cloudflare al punto 2.
2. Su <https://dash.cloudflare.com>: **Workers & Pages → Create application → Pages** (non Workers) → **Import an existing Git repository** → `quota`.
3. Impostazioni di build:
   - *Production branch*: `main`
   - *Framework preset*: `None`
   - *Build command*: `npm ci && npm run build`
   - *Build output directory*: `dist`
   - *Root directory (advanced)*: `app`
4. *Environment variables*:
   - `VITE_SUPABASE_URL` = Project URL
   - `VITE_SUPABASE_PUBLISHABLE_KEY` = publishable key
   - `NODE_VERSION` = `22`
5. **Save and Deploy**: otterrai un indirizzo `https://<nome>.pages.dev`. Ogni merge su `main` aggiorna l'app; ogni pull request riceve un'anteprima.

Se l'app mostra "Configurazione mancante": controlla le variabili in **Settings → Variables and Secrets**, poi **Deployments → ⋯ → Retry deployment**.

## 4. Installazione su Android

1. Apri l'indirizzo `…pages.dev` con **Chrome** e accedi.
2. Menu ⋮ → **Installa app**.

Quando esce una nuova versione compare l'avviso *È disponibile una nuova versione* → *Aggiorna*. Se l'icona sulla schermata Home non si aggiorna, disinstalla e reinstalla l'app dal browser: dati e viaggi sono su Supabase e non si perdono.

## Sicurezza in breve

- Nel pacchetto dell'app ci sono solo URL e publishable key: senza login non danno accesso a nessun dato (RLS).
- I dati sono visibili e modificabili solo dall'utente presente in `allowed_users`.
- La secret key e la stringa di connessione al database vivono solo nei secret di GitHub Actions. Non compaiono nei log, nemmeno nel repository pubblico.

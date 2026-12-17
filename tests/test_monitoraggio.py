"""Flusso completo di una rilevazione con Google e Supabase simulati."""
from fast_flights.model import Airport, CarbonEmission, Flights, SimpleDatetime, SingleFlight

import flight_monitor as fm
import google_voli as g

SEG = SingleFlight(Airport("FCO", "FCO"), Airport("GLA", "GLA"), SimpleDatetime((2027, 8, 8), (10, 0)),
                   SimpleDatetime((2027, 8, 8), (13, 0)), 240, "")


class GoogleFinto:
    """Rifiuta la prima richiesta di ogni ricerca se non si accettano risultati parziali."""

    diagnosi = "finto"

    def __init__(self):
        self.chiamate = 0

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return None

    def cerca(self, url, accetta_parziale=True):
        self.chiamate += 1
        if self.chiamate % 2 == 1 and not accetta_parziale:
            raise g.GoogleBloccato("risposta rifiutata, solo 1 voli dalla pagina")
        return [Flights("x", 168, ["easyJet"], [SEG], CarbonEmission(0, 0))]


class DbFinto:
    def __init__(self, viaggi):
        self.viaggi, self.scritture, self.aggiornamenti = viaggi, {}, []

    def select(self, table, params):
        return self.viaggi

    def insert(self, table, rows, returning=False):
        self.scritture.setdefault(table, []).extend(rows)
        return [{**r, "id": i + 1} for i, r in enumerate(rows)] if returning else []

    def update(self, table, filters, values):
        self.aggiornamenti.append((table, filters, values))


VIAGGIO = {"id": "abcdef1234567890", "name": "Segreto", "origin": "FCO", "destination": "GLA",
           "outbound_date": "2099-08-10", "return_date": "2099-08-23", "window_days": 1, "passengers": 4}


def esegui(monkeypatch, viaggi, google=GoogleFinto):
    db = DbFinto(viaggi)
    monkeypatch.setattr(fm, "GoogleVoli", google)
    monkeypatch.setattr(fm, "Supabase", lambda url, key: db)
    monkeypatch.setattr(fm, "PAUSA_SECONDI", 0)
    monkeypatch.setattr(fm, "ATTESE_RIPROVA", (0, 0))
    monkeypatch.setenv("SUPABASE_URL", "http://finto")
    monkeypatch.setenv("SUPABASE_SECRET_KEY", "finta")
    monkeypatch.delenv("DRY_RUN", raising=False)
    return fm.esegui_monitoraggio(), db


def test_rilevazione_completa_con_ritentativi(monkeypatch, capsys):
    codice, db = esegui(monkeypatch, [VIAGGIO])
    assert codice == 0
    searches = db.scritture["searches"]
    assert len(searches) == 6  # ±1 giorno, andata e ritorno
    assert all(s["status"] == "ok" and s["found_count"] == 1 for s in searches)
    r = db.scritture["results"][0]
    assert (r["origin_airport"], r["destination_airport"]) == ("FCO", "GLA")
    # Stato della rilevazione per l'app: "running" all'avvio, "done" alla fine.
    assert db.scritture["scrape_runs"][0]["status"] == "running"
    assert db.aggiornamenti[-1][0] == "scrape_runs" and db.aggiornamenti[-1][2]["status"] == "done"
    assert r["price"] == 168 and r["passengers"] == 4


def test_log_anonimi(monkeypatch, capsys):
    esegui(monkeypatch, [VIAGGIO])
    log = capsys.readouterr().out
    assert "viaggio abcdef12" in log
    for dato in ("Segreto", "GLA", "2099-08"):
        assert dato not in log, f"il log pubblico non deve contenere {dato!r}"


def test_viaggio_passato_viene_disattivato(monkeypatch):
    passato = {**VIAGGIO, "outbound_date": "2020-01-01", "return_date": "2020-01-05"}
    codice, db = esegui(monkeypatch, [passato])
    assert codice == 0
    assert db.aggiornamenti == [("trips", {"id": "eq.abcdef1234567890"}, {"active": False})]
    assert "searches" not in db.scritture


class GoogleSempreBloccato(GoogleFinto):
    def cerca(self, url, accetta_parziale=True):
        self.chiamate += 1
        raise g.GoogleBloccato("pagina senza dati")


def test_interruttore_dopo_troppi_blocchi(monkeypatch, capsys):
    gv = GoogleSempreBloccato()
    lungo = {**VIAGGIO, "window_days": 5}  # 22 ricerche
    codice, db = esegui(monkeypatch, [lungo], google=lambda: gv)
    searches = db.scritture["searches"]
    assert len(searches) == 22 and all(s["status"] == "error" for s in searches)
    # Solo le prime SOGLIA ricerche vengono tentate (3 tentativi ciascuna), le altre saltate.
    assert gv.chiamate == fm.SOGLIA_BLOCCHI_DI_FILA * fm.MAX_TENTATIVI
    assert sum("Saltata" in (s["error"] or "") for s in searches) == 22 - fm.SOGLIA_BLOCCHI_DI_FILA
    assert codice == 1  # nessuna ricerca riuscita: il job risulta fallito e GitHub avvisa
    assert db.aggiornamenti[-1][2]["status"] == "blocked"

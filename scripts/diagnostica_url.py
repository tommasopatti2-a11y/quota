"""Diagnostica del formato degli indirizzi di ricerca di Google Voli.
Apre una ricerca in linguaggio naturale, lascia che Google la trasformi nel suo
indirizzo dei risultati e lo confronta con quello costruito da fast-flights.
Uso: python scripts/diagnostica_url.py ROM LON 2027-02-16"""
import base64
import sys
from datetime import date
from pathlib import Path
from urllib.parse import parse_qs, quote, urlparse

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from flight_monitor import crea_query  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402


def dump(tfs: str) -> str:
    raw = base64.urlsafe_b64decode(tfs + "=" * (-len(tfs) % 4))
    return raw.hex(" ")


o, d, giorno = sys.argv[1:4]
nostro = crea_query(o, d, date.fromisoformat(giorno), 1).url()
q = f"https://www.google.com/travel/flights?q={quote(f'Voli da {o} a {d} il {giorno} solo andata')}&hl=it&curr=EUR"

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_context(locale="it-IT", timezone_id="Europe/Rome").new_page()
    page.goto(q, wait_until="domcontentloaded")
    page.wait_for_timeout(15_000)
    finale = page.url
    voli = page.eval_on_selector_all("li", "ls => ls.filter(l => /€/.test(l.innerText) && /\\d{1,2}:\\d{2}/.test(l.innerText)).length")
    browser.close()

print("Indirizzo generato da Google:", finale)
print("Voli visibili:", voli)
for nome, u in (("google", finale), ("fast-flights", nostro)):
    params = parse_qs(urlparse(u).query)
    print(f"[{nome}] percorso={urlparse(u).path} parametri={sorted(params)}")
    if "tfs" in params:
        print(f"[{nome}] tfs={params['tfs'][0]}")
        print(f"[{nome}] byte: {dump(params['tfs'][0])}")

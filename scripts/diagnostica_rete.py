"""Diagnostica: apre una ricerca di prova su Google Voli e stampa cosa succede
(URL finale, titolo, voli visibili, richieste XHR/fetch). Salva uno screenshot.
Uso: python scripts/diagnostica_rete.py ROM LON 2027-02-15 [cartella]"""
import sys
from datetime import date
from pathlib import Path
from urllib.parse import urlparse

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from flight_monitor import crea_query  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

origine, destinazione, giorno = sys.argv[1:4]
cartella = Path(sys.argv[4] if len(sys.argv) > 4 else "diagnostica")
cartella.mkdir(parents=True, exist_ok=True)
url = crea_query(origine, destinazione, date.fromisoformat(giorno), 1).url()

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_context(locale="it-IT", timezone_id="Europe/Rome", viewport={"width": 1280, "height": 900}).new_page()
    richieste = []

    def registra(r):
        req = r.request
        if req.resource_type in ("xhr", "fetch"):
            try:
                n = len(r.body())
            except Exception:  # noqa: BLE001
                n = -1
            richieste.append((req.method, r.status, urlparse(r.url).netloc, urlparse(r.url).path[-80:], n))

    page.on("response", registra)
    errori = []
    page.on("pageerror", lambda e: errori.append(f"pageerror: {str(e)[:300]}"))
    page.on("console", lambda m: errori.append(f"console.{m.type}: {m.text[:300]}") if m.type in ("error", "warning") else None)
    print("Browser:", browser.version)
    page.goto(url, wait_until="domcontentloaded")
    page.wait_for_timeout(20_000)
    voli = page.eval_on_selector_all("li", "ls => ls.filter(l => /€/.test(l.innerText) && /\\d{1,2}:\\d{2}/.test(l.innerText)).length")
    print("URL finale:", urlparse(page.url).netloc + urlparse(page.url).path)
    print("Titolo:", page.title()[:80])
    print("Voli visibili nella pagina:", voli)
    print("Richieste XHR/fetch:")
    for r in richieste:
        print("  ", *r)
    print("Errori degli script:")
    for e in errori[:20]:
        print("  ", e)
    testo = page.inner_text("body")[:600].replace("\n", " | ")
    print("Testo visibile:", testo)
    page.screenshot(path=str(cartella / "pagina.png"), full_page=True)
    (cartella / "pagina.html").write_text(page.content(), encoding="utf-8")
    browser.close()

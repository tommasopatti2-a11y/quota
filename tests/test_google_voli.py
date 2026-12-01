"""Lettura delle risposte di Google Voli (senza rete: risposta reale salvata)."""
from pathlib import Path

import google_voli as g

FIXTURE = Path(__file__).parent / "fixtures" / "get_shopping_results_fco_gla.txt"


def test_legge_entrambe_le_sezioni():
    payloads = g.payload_da_rpc(FIXTURE.read_text(encoding="utf-8"))
    assert payloads, "nessun payload nella risposta"
    voli = g.unisci([f for p in payloads for f in g.voli_da_payload(p)])
    # 3 "voli migliori" + 8 "altri voli" (FCO→GLA, 10 agosto 2027)
    assert len(voli) == 11
    # Il Lufthansa da 203 € sta nella sezione "migliori", che fast-flights da sola ignora.
    assert any(f.price == 203 and "Lufthansa" in " ".join(f.airlines) for f in voli)
    assert all(f.flights[0].from_airport.code == "FCO" for f in voli)


def test_risposta_di_rifiuto_senza_dati():
    rifiuto = """)]}'

270
[["wrb.fr",null,null,null,null,[13,null,[["type.googleapis.com/travel.frontend.flights.ErrorResponse",[]]]]]]"""
    assert g.payload_da_rpc(rifiuto) == []


def test_metadati_mancanti_non_bloccano_il_parser():
    payloads = g.payload_da_rpc(FIXTURE.read_text(encoding="utf-8"))
    p = list(payloads[0])
    p[7] = None  # come in alcune risposte reali
    assert len(g.voli_da_payload(p)) > 0

"""Scelta dei voli da salvare per ogni data."""
import flight_monitor as fm


def volo(prezzo, durata, scali, partenza="10:00", da="FCO", a="LHR", compagnia="X"):
    return fm.Volo(prezzo, [compagnia], partenza, "12:00", 0, durata, durata, scali, [], da, a)


def test_pochi_voli_si_tengono_tutti_senza_doppioni():
    voli = [volo(100, 300, 1), volo(100, 300, 1), volo(150, 120, 0, "08:00")]
    scelti = fm.seleziona_alternative(voli, 1)
    assert [v.prezzo for v in scelti] == [100, 150]


def test_molti_voli_includono_diretto_e_veloce_e_riempiono_i_posti():
    voli = [volo(50 + i * 5, 600 + i, 1, f"{i:02d}:00") for i in range(14)]
    voli.append(volo(140, 150, 0, "23:00"))  # diretto, più caro dei primi
    scelti = fm.seleziona_alternative(voli, 1)
    assert len(scelti) == fm.MAX_RISULTATI_PER_DATA
    assert any(v.scali == 0 for v in scelti), "il diretto deve esserci"
    assert scelti == sorted(scelti, key=lambda v: v.prezzo)


def test_citta_ogni_coppia_di_aeroporti_e_limite_15():
    voli = [volo(40 + i, 160, 0, f"{i:02d}:00", "CIA", "STN") for i in range(16)]
    voli.append(volo(300, 150, 0, "21:00", "FCO", "LCY"))  # unico volo per questa coppia
    scelti = fm.seleziona_alternative(voli, 1, fm.MAX_RISULTATI_CITTA)
    assert len(scelti) == fm.MAX_RISULTATI_CITTA
    assert any((v.da, v.a) == ("FCO", "LCY") for v in scelti)


def test_punteggio_premia_il_diretto_con_equilibrio():
    ora, scalo = fm.PESI_PRIORITA["equilibrio"]
    diretto = volo(278, 165, 0)
    con_scalo = volo(236, 485, 1)
    assert fm.punteggio(diretto, 2, ora, scalo) < fm.punteggio(con_scalo, 2, ora, scalo)


def test_citta_riconosciute():
    assert {"ROM", "LON", "MIL"} <= fm.CITTA
    assert "IST" not in fm.CITTA  # codice ambiguo: coincide con un aeroporto


def test_prezzo_numerico():
    assert fm.prezzo_numerico("1.234,50 €") == 1234.5
    assert fm.prezzo_numerico("€1,234") == 1234
    assert fm.prezzo_numerico(0) is None
    assert fm.prezzo_numerico("") is None

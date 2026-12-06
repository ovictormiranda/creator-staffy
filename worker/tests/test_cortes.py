import json
from dataclasses import asdict

import numpy as np
import pytest

from staffy_worker.cortes import cortar
from staffy_worker.itens import Item, de_json, para_json
from staffy_worker.transcrever import Palavra


def pal(w, s, e, fonte="b"):
    return Palavra(w=f" {w}", s=s, e=e, p=0.9, fonte=fonte)


def db_com_voz(trechos, dur):
    db = np.full(int(dur * 100), -60.0)
    for s, e in trechos:
        db[int(round(s * 100)) : int(round(e * 100))] = -15.0
    return db


def test_gancho_comeca_2s_antes_da_primeira_palavra():
    ws = [pal("Gancho.", 0.5, 1.0), pal("Olha", 4.0, 4.3), pal("isso.", 4.35, 4.8)]
    x, _ = cortar(Item(0, "G", "A", "b", 4.0, 4.8, "Olha isso."), ws, db_com_voz([(0.5, 1.0), (4.0, 4.8)], 6))
    assert x.s == pytest.approx(2.0, abs=0.01) and x.partes is None


def test_gancho_nao_volta_antes_da_palavra_gancho():
    ws = [pal("Gancho.", 0.5, 1.0), pal("Olha", 1.8, 2.1)]
    x, _ = cortar(Item(0, "G", "A", "b", 1.8, 2.1, "Olha"), ws, db_com_voz([(0.5, 1.0), (1.8, 2.1)], 4))
    assert x.s == pytest.approx(1.05, abs=0.01)


def test_gancho_para_na_fala_anterior():  # sem "gancho": a palavra anterior é fala
    ws = [pal("barato.", 9.0, 9.5), pal("Olha", 10.0, 10.3)]
    x, _ = cortar(Item(0, "G", "A", "b", 10.0, 10.3, "Olha"), ws, db_com_voz([(9.0, 9.5), (10.0, 10.3)], 12))
    assert x.s == pytest.approx(9.55, abs=0.01)


def test_gancho_de_take_comeca_no_zero():
    ws = [pal("Olha", 1.2, 1.5)]
    x, _ = cortar(Item(0, "G", "A", "b", 1.1, 1.6, "Olha"), ws, db_com_voz([(1.2, 1.5)], 3))
    assert x.s == 0.0


def test_gancho_das_cores_tira_o_vazio_e_guarda_1s_antes():
    ws = [pal("Amarelo.", 1.0, 1.5), pal("Vermelho.", 20.0, 20.6), pal("Preto.", 40.0, 40.4)]
    voz = [(1.0, 1.5), (20.0, 20.6), (40.0, 40.4)]
    x, _ = cortar(Item(0, "G", "A", "b", 1.0, 40.4, "Amarelo. Vermelho. Preto."), ws, db_com_voz(voz, 42))
    assert len(x.partes) == 3
    assert x.partes[1][0] == pytest.approx(19.0, abs=0.01) and x.partes[2][0] == pytest.approx(39.0, abs=0.01)
    assert x.partes[0][1] == pytest.approx(1.58, abs=0.02)


def test_modulo_tira_pausa_longa_com_respiro():
    ws = [pal("aproveitei", 1.0, 1.6), pal("Garantindo", 3.4, 4.0)]
    voz = db_com_voz([(1.0, 1.6), (3.4, 4.0)], 5)
    x, _ = cortar(Item(0, "M", "A", "b", 0.9, 4.1, "aproveitei Garantindo"), ws, voz)
    assert len(x.partes) == 2
    assert x.partes[0][1] == pytest.approx(1.68, abs=0.02) and x.partes[1][0] == pytest.approx(3.33, abs=0.02)


def test_pausa_curta_nao_corta():
    ws = [pal("um", 1.0, 1.4), pal("dois", 1.9, 2.3)]
    x, _ = cortar(Item(0, "M", "A", "b", 0.9, 2.4, "um dois"), ws, db_com_voz([(1.0, 1.4), (1.9, 2.3)], 3))
    assert x.partes is None


def test_fim_depois_da_voz_mesmo_com_rabo_fraco():  # "TikTok": Whisper fecha em 5.0, voz vai até 5.12
    ws = [pal("TikTok", 4.5, 5.0)]
    x, _ = cortar(Item(0, "F", "A", "b", 4.4, 5.0, "TikTok"), ws, db_com_voz([(4.5, 5.12)], 6))
    assert x.e == pytest.approx(5.20, abs=0.02)


def test_pedaco_curto_junta_com_o_vizinho():
    ws = [pal("a", 1.0, 1.1), pal("fala", 2.0, 2.6), pal("toda", 2.65, 3.0)]
    x, _ = cortar(Item(0, "M", "A", "b", 0.9, 3.1, "a fala toda"), ws, db_com_voz([(1.0, 1.1), (2.0, 3.0)], 4))
    assert x.partes is None and x.s < 1.0


def test_sem_palavras_mantem_e_avisa():
    x, av = cortar(Item(3, "M", "A", "b", 1.0, 2.0, "x"), [], db_com_voz([], 3))
    assert (x.s, x.e, x.partes) == (1.0, 2.0, None) and av == ["item 3: sem palavras, corte mantido"]


def test_partes_ida_e_volta_no_json():
    velho = {k: v for k, v in asdict(Item(0, "M", "A", "b", 1.0, 2.0, "x")).items() if k != "partes"}
    assert de_json([velho])[0].partes is None
    novo = Item(0, "M", "A", "b", 1.0, 4.0, "x", partes=((1.0, 2.0), (3.0, 4.0)))
    assert de_json(json.loads(json.dumps(para_json([novo]))))[0] == novo

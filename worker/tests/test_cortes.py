import json
from dataclasses import asdict

import numpy as np
import pytest

from staffy_worker.cortes import conferir_bordas, cortar, limite_fim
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


def test_gancho_colado_no_whisper_usa_o_silencio():  # Whisper cola "Gancho." na 1ª palavra (morcego, 306 s)
    ws = [pal("Gancho.", 0.5, 1.6), pal("Vermelho.", 1.6, 2.2)]
    x, _ = cortar(Item(0, "G", "A", "b", 1.6, 2.2, "Vermelho."), ws, db_com_voz([(0.5, 1.0), (1.4, 2.2)], 4))
    assert x.s == pytest.approx(1.05, abs=0.01)


def test_efeito_sonoro_entre_gancho_e_fala_fica():  # "Gancho." … "aaaww" … "que incrível"
    ws = [pal("Gancho.", 0.5, 1.0), pal("que", 2.5, 2.7), pal("incrível", 2.7, 3.2)]
    voz = db_com_voz([(0.5, 1.0), (1.4, 2.0), (2.5, 3.2)], 5)
    x, _ = cortar(Item(0, "G", "A", "b", 2.5, 3.2, "que incrível"), ws, voz)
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


def test_alarga_fim_ate_ouvir_a_ultima_palavra():
    def ouvir(s, e):
        if e >= 5.08:
            return [pal("no", e - 0.8, e - 0.6), pal("TikTok.", e - 0.5, e - 0.1)]
        return [pal("no", e - 0.8, e - 0.6), pal("tik", e - 0.5, e - 0.1), pal("to", e - 0.1, e)]

    y, av = conferir_bordas(Item(0, "F", "A", "b", 1.0, 5.0, "aqui no TikTok"), ouvir)
    assert y.e == pytest.approx(5.08, abs=0.001) and av == ["item 0: fim alargado 0.08s"]


def test_sem_confirmar_nao_alarga_as_cegas():  # revisão final: alargar 0,3 s sem ouvir a palavra pegava o "Mó"
    y, av = conferir_bordas(Item(0, "F", "A", "b", 1.0, 5.0, "TikTok"), lambda s, e: [pal("tik", e - 0.4, e)])
    assert y.e == 5.0 and "item 0: última palavra não confirmada" in av


def test_apara_modulo_no_comeco():
    def ouvir(s, e):
        return [pal("Módulo.", s, s + 0.5), pal("É", s + 0.9, s + 1.0)] if s < 3 else [pal("dia", e - 0.3, e)]

    y, av = conferir_bordas(Item(0, "M", "A", "b", 2.0, 6.0, "É um dia"), ouvir)
    assert y.s == pytest.approx(2.55, abs=0.001) and "item 0: palavra-chave aparada" in av


def test_apara_palavra_chave_no_fim():
    def ouvir(s, e):
        if e - s > 1.2:
            return [pal("laranja.", e - 1.2, e - 0.8), pal("Final", e - 0.5, e - 0.1)]
        return [pal("Esse", s + 0.1, s + 0.3)]

    y, _ = conferir_bordas(Item(0, "F", "A", "b", 1.0, 6.0, "Esse carrinho laranja."), ouvir)
    assert y.e == pytest.approx(5.48, abs=0.001)


def test_retranscricao_vazia_mantem_e_avisa():
    y, av = conferir_bordas(Item(0, "M", "A", "b", 1.0, 3.0, "um dois"), lambda s, e: [])
    assert (y.s, y.e) == (1.0, 3.0) and av == ["item 0: última palavra não confirmada"]


def test_alarga_so_o_ultimo_pedaco():
    x = Item(0, "M", "A", "b", 1.0, 5.0, "um TikTok", partes=((1.0, 2.0), (4.0, 5.0)))
    y, _ = conferir_bordas(x, lambda s, e: [pal("TikTok", e - 0.5, e)] if e >= 5.04 else [pal("tik", e - 0.3, e)])
    assert y.partes == ((1.0, 2.0), (4.0, 5.04))


# ---- referência (brutos reais, fora do git; pulam sem eles) ----
import os  # noqa: E402
import subprocess  # noqa: E402
from pathlib import Path  # noqa: E402

DIAG = Path(os.environ.get("STAFFY_DIAG_DIR", Path(__file__).parents[2] / "dados" / "diag"))
CRE = Path(os.environ.get("CREATOROS_DIR", Path.home() / "mnt/creatoros"))


def _wav16(raw: Path) -> Path:
    from staffy_worker import midia

    cache = Path.home() / ".cache/staffy" / (raw.stem + ".wav")
    cache.parent.mkdir(parents=True, exist_ok=True)
    if not cache.exists():
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(raw), "-vn", "-af", midia.CORRIGE_AUDIO, "-ac", "1",
                        "-ar", "16000", str(cache)], check=True)  # fmt: skip
    return cache


def _modelo():
    from faster_whisper import WhisperModel

    d = os.environ.get("WHISPER_LARGE_DIR") or str(CRE / "whisper-large")
    return WhisperModel(d, device="cpu", compute_type="int8")


@pytest.mark.referencia
def test_referencia_devocional():
    from staffy_worker import midia
    from staffy_worker.cortes import cortar_todos
    from staffy_worker.segmentar import VARIANTES, norm, segmentar
    from staffy_worker.transcrever import carregar

    brutos = list((DIAG / "promax-devocional" / "bruto").glob("*.mov"))
    trs = list((DIAG / "promax-devocional" / "_agente").glob("*/transcricao/*.json"))
    if not brutos or not trs:
        pytest.skip("sem o bruto do Devocional")
    ws = carregar(trs[0])
    fonte = ws[0].fonte
    a, sr = midia.ler_wav(_wav16(brutos[0]))
    itens, _ = segmentar(ws, lambda f, t0, t1: midia.rms_db(a, sr, t0, t1))
    cortados, _ = cortar_todos(itens, {fonte: ws}, {fonte: midia.energia_db(a, sr)})

    def pedacos(x):
        return x.partes or ((x.s, x.e),)

    # nenhuma palavra-chave dentro de um pedaço ("Módulo." soltos, "Gancho")
    chaves = [w for w in ws if norm(w.w) in VARIANTES]
    for x in cortados:
        for s, e in pedacos(x):
            assert not [w.w for w in chaves if s <= w.s and w.e <= e], (x.i, s, e)
    # "…para começar [1,8 s] Garantindo…": o vazio sai
    k = next(n for n, w in enumerate(ws) if norm(w.w) == "garantindo" and ws[n - 1].w.strip() == "começar")
    buraco = (ws[k - 1].e + 0.2, ws[k].s - 0.2)
    x = next(x for x in cortados if x.s <= ws[k].s <= x.e)
    assert x.partes and not any(s <= buraco[0] and buraco[1] <= e for s, e in x.partes)


@pytest.mark.referencia
def test_referencia_morcego_cores():
    from staffy_worker import midia
    from staffy_worker.cortes import cortar
    from staffy_worker.itens import Item
    from staffy_worker.transcrever import retranscrever

    raw = CRE / "videos-raw" / "2026-11-26" / "morcego_um_ombro_so.MOV"
    if not raw.exists():
        pytest.skip("sem creatoros")
    wav = _wav16(raw)
    a, sr = midia.ler_wav(wav)
    ws = retranscrever(wav, 300.0, 321.0, _modelo(), "b", wav.parent)
    x, _ = cortar(Item(0, "G", "A", "b", 306.67, 320.45, "Vermelho… rosa…"), ws, midia.energia_db(a, sr))
    assert x.partes and len(x.partes) >= 2
    falado = [" ".join(w.w.strip() for w in ws if s <= (w.s + w.e) / 2 <= e) for s, e in x.partes]
    assert "ermelho" in falado[0] and "osa" in " ".join(falado[1:]), falado


def test_fim_nunca_passa_do_fim_do_bruto():  # item do segmentar já passava do fim; o vídeo acaba antes do áudio
    ws = [pal("fresco.", 7.5, 7.9)]
    x, _ = cortar(Item(0, "M", "A", "b", 7.4, 8.2, "fresco."), ws, db_com_voz([(7.5, 8.0)], 8))
    assert x.e <= 8.0 - 0.15 + 1e-6


def test_fim_para_antes_da_proxima_palavra():  # "…no TikTok. Módulo." com pausa curta
    ws = [pal("TikTok.", 4.5, 5.0), pal("Módulo.", 5.2, 5.7)]
    x, _ = cortar(Item(0, "F", "A", "b", 4.4, 5.0, "TikTok."), ws, db_com_voz([(4.5, 5.12), (5.2, 5.7)], 7))
    assert x.e <= 5.15 + 1e-6
    assert limite_fim(x, ws, 7.0) == pytest.approx(5.15)


def test_final_que_e_fala_nao_e_aparado():
    def ouvir(s, e):
        return [pal("o", e - 1.0, e - 0.9), pal("resultado", e - 0.9, e - 0.5), pal("final.", e - 0.45, e - 0.05)]

    y, av = conferir_bordas(Item(0, "M", "A", "b", 1.0, 5.0, "Final de semana o resultado final."), ouvir)
    assert (y.s, y.e) == (1.0, 5.0) and not any("aparada" in a for a in av)


def test_aparar_no_comeco_nunca_deixa_pedaco_minusculo():
    x = Item(0, "M", "A", "b", 1.0, 5.0, "um dois", partes=((1.0, 1.6), (3.0, 5.0)))

    def ouvir(s, e):
        return [pal("Módulo", 1.0, 1.5)] if s < 2 else [pal("dois", e - 0.3, e)]

    y, _ = conferir_bordas(x, ouvir)
    assert all(b - a >= 0.25 for a, b in (y.partes or ((y.s, y.e),)))


def test_duracao_de_item_em_pedacos_e_a_soma():
    assert Item(0, "G", "A", "b", 1.0, 40.0, "x", partes=((1.0, 2.0), (19.0, 21.0), (39.0, 40.0))).dur == 4.0

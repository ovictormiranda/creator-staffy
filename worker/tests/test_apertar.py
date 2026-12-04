import json
import os
import subprocess
from pathlib import Path

import numpy as np
import pytest

from staffy_worker import midia
from staffy_worker.apertar import apertar
from staffy_worker.cenarios import separar_cenarios
from staffy_worker.itens import Item


def test_borda_no_tom(video, tmp_path):
    a, sr = midia.ler_wav(midia.extrair_wav(video(dur=3.0, silencios=(1.0, 1.0)), tmp_path / "a.wav"))
    db = midia.energia_db(a, sr)
    x = apertar([Item(0, "M", "A", "b", 0.5, 2.5, "x")], {"b": db})[0]
    assert abs(x.s - 0.98) <= 0.03 and abs(x.e - 1.98) <= 0.03
    assert 0.5 <= x.s and x.e <= 2.55


def test_nunca_sai_do_intervalo():
    db = np.full(500, -10.0)
    x = apertar([Item(0, "G", "A", "b", 1.0, 2.0, "x")], {"b": db})[0]
    assert 1.0 <= x.s and x.e <= 2.05


def quadros(cores):
    def q(fonte, t):
        img = np.zeros((640, 360, 3), np.uint8)
        img[:] = cores[int(t)]
        return img

    return q


def test_cenarios_pela_cor_na_ordem_em_que_aparecem():
    itens = [Item(n, "M", "A", "b", n, n + 0.9, "x") for n in range(6)]
    cores = [(200, 0, 0)] * 3 + [(0, 200, 0)] * 3
    out = separar_cenarios(itens, 2, quadros(cores))
    assert "".join(x.canto for x in out) == "AAABBB"


def test_cenario_duvidoso_pergunta():
    itens = [Item(n, "M", "A", "b", n, n + 0.9, "x") for n in range(4)]
    cores = [(200, 0, 0), (200, 0, 0), (200, 0, 0), (0, 200, 0)]  # 1 item sozinho: pequeno demais
    out = separar_cenarios(itens, 2, quadros(cores), duvida=lambda xs: ["A", "A", "B", "B"])
    assert "".join(x.canto for x in out) == "AABB"


CRE = Path(os.environ.get("CREATOROS_DIR", Path.home() / "mnt/creatoros"))
REFS = {
    "2026-11-26/kit-tshirts-clea-store": "2026-11-26/clea_store.MOV",
    "2026-11-26/blusa-duna-manga-morcego": "2026-11-26/morcego_um_ombro_so.MOV",
}


@pytest.mark.referencia
@pytest.mark.parametrize("ref", list(REFS))
def test_referencia_bordas_ate_007s_do_corte_dela(ref, tmp_path):
    raw = CRE / "videos-raw" / REFS[ref]
    if not raw.exists():
        pytest.skip("sem creatoros")
    cache = Path.home() / ".cache/staffy" / (raw.stem + ".wav")
    cache.parent.mkdir(parents=True, exist_ok=True)
    if not cache.exists():
        subprocess.run(
            [
                "ffmpeg",
                "-v",
                "error",
                "-y",
                "-i",
                str(raw),
                "-vn",
                "-af",
                midia.CORRIGE_AUDIO,
                "-ac",
                "1",
                "-ar",
                "16000",
                str(cache),
            ],
            check=True,
        )
    a, sr = midia.ler_wav(cache)
    db = midia.energia_db(a, sr)
    I = json.loads((CRE / "videos-edited" / ref / "items.json").read_text())
    itens = [Item(n, x["tipo"], "A", "b", x["s_old"], x["e_old"], x["texto"]) for n, x in enumerate(I) if "s_old" in x]
    out = apertar(itens, {"b": db})
    ok = sum(
        1
        for o, x in zip(out, [x for x in I if "s_old" in x], strict=True)
        if abs(o.s - x["s"]) <= 0.07 and abs(o.e - x["e"]) <= 0.07
    )
    assert ok / len(out) >= 0.95, (ok, len(out))


def test_claude_falhando_no_desempate_fica_a_separacao_pela_cor():
    from staffy_worker.erros import ErroIA

    def falha(xs):
        raise ErroIA("resposta cortada")

    itens = [Item(n, "M", "A", "b", n, n + 0.9, "x") for n in range(4)]
    cores = [(200, 0, 0), (200, 0, 0), (200, 0, 0), (0, 200, 0)]
    avisos: list[str] = []
    out = separar_cenarios(itens, 2, quadros(cores), duvida=falha, avisos=avisos)
    assert "".join(x.canto for x in out) == "AAAB"
    assert avisos == ["cenários separados pela cor do fundo (o Claude não respondeu)"]


def test_limite_da_resposta_cresce_com_os_quadros(tmp_path):
    from staffy_worker.decisoes import agrupar_cenarios

    pedidos = []

    class IAFalsa:
        def json(self, p, esquema, imagens=None, max_tokens=800, validar=None):
            pedidos.append(max_tokens)
            return esquema(cenarios=[1] * len(imagens))

    agrupar_cenarios(IAFalsa(), [tmp_path / f"{n}.jpg" for n in range(90)], 2)
    agrupar_cenarios(IAFalsa(), [tmp_path / f"{n}.jpg" for n in range(40)], 2)
    # bruto de 7min37s (~40 trechos) cortou em 800: o Claude escreve a análise antes do JSON
    assert pedidos[0] >= 400 + 8 * 90 and pedidos[1] >= 2000

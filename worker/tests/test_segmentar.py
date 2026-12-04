import json
import os
import re
from difflib import SequenceMatcher
from pathlib import Path

import pytest

from staffy_worker.segmentar import segmentar
from staffy_worker.transcrever import Palavra

silencio = lambda f, a, b: -99.0  # noqa: E731


def P(texto: str, t0: float = 0.0, passo: float = 0.4, fonte: str = "b1", pausas: dict[int, float] | None = None):
    out, t = [], t0
    for n, w in enumerate(texto.split()):
        t += (pausas or {}).get(n, 0)
        out.append(Palavra(" " + w, round(t, 3), round(t + 0.3, 3), 0.9, fonte))
        t += passo
    return out


def test_tipos_e_textos_basicos():
    W = P(
        "Gancho. Esse vestido é lindo demais. Módulo. O tecido é leve e fresquinho. Final. Corre no carrinho laranja."
    )
    itens, _ = segmentar(W, silencio)
    assert [(x.tipo, x.texto) for x in itens] == [
        ("G", "Esse vestido é lindo demais."),
        ("M", "O tecido é leve e fresquinho."),
        ("F", "Corre no carrinho laranja."),
    ]


def test_odulo_conta_como_modulo():
    itens, _ = segmentar(P("Gancho. Olha que vestido maravilhoso. Ódulo. A fenda valoriza demais."), silencio)
    assert [x.tipo for x in itens] == ["G", "M"]


def test_pausa_longa_nao_perde_o_resto():
    W = P("Gancho. Vermelho… rosa… Eu peguei essas duas cores.", pausas={2: 3.0})
    itens, _ = segmentar(W, silencio)
    assert [(x.tipo, x.texto) for x in itens] == [("G", "Vermelho… rosa… Eu peguei essas duas cores.")]


def test_curto_fecha_o_item_e_falso_comeco_sai():
    W = P("Final. E se você também... Se você também ama o básico corre no carrinho. Curto. Começa. Fim.")
    itens, _ = segmentar(W, silencio)
    assert [(x.tipo, x.texto) for x in itens] == [("F", "Se você também ama o básico corre no carrinho.")]


def test_modulo_colado_no_gancho_e_separado():
    W = P("Gancho. Finalmente consegui esse vestido. Olha essa fenda que coisa linda.", pausas={5: 0.5})
    itens, _ = segmentar(W, silencio)
    assert [(x.tipo, x.texto[:10]) for x in itens] == [("G", "Finalmente"), ("M", "Olha essa ")]


def test_troca_de_arquivo_fecha_o_item_e_cenario_falado():
    W = P("Gancho. Esse vestido é lindo demais.", fonte="b1") + P(
        "Cenário dois. Módulo. O tecido é leve e fresquinho.", t0=0.0, fonte="b2"
    )
    itens, cen = segmentar(W, silencio)
    assert [(x.tipo, x.fonte, x.canto) for x in itens] == [("G", "b1", "A"), ("M", "b2", "B")]
    assert cen[0][2] == "B"


CRE = Path(os.environ.get("CREATOROS_DIR", Path.home() / "mnt/creatoros"))
REFS = ["2026-11-25/vestido-estampado", "2026-11-26/kit-tshirts-clea-store", "2026-11-26/blusa-duna-manga-morcego"]
limpa = lambda s: re.sub(r"\W+", " ", s.lower()).strip()  # noqa: E731


@pytest.mark.referencia
@pytest.mark.parametrize("ref", REFS)
def test_referencia_reproduz_os_itens_aprovados(ref):
    pasta = CRE / "videos-edited" / ref
    if not (pasta / "words.json").exists():
        pytest.skip("sem creatoros")
    W = [Palavra(x["w"], x["s"], x["e"], x.get("p", 1), "b1") for x in json.loads((pasta / "words.json").read_text())]
    if isinstance(json.loads((pasta / "words.json").read_text())[0].get("words"), list):
        pytest.skip("words por segmento")
    esperado = [(x["tipo"], limpa(x["texto"])) for x in json.loads((pasta / "items.json").read_text())]
    itens, _ = segmentar(W, silencio)
    obtido = [(x.tipo, limpa(x.texto)) for x in itens]

    def achou(x):  # o texto do items.json foi corrigido à mão às vezes ("prêmio" → "premium"): basta ser parecido
        return any(t == x[0] and SequenceMatcher(None, o, x[1]).ratio() >= 0.85 for t, o in obtido)

    iguais = sum(1 for x in esperado if achou(x))
    faltando = [x for x in esperado if not achou(x) and x[0] in "GF"]
    assert iguais / len(esperado) >= 0.9, (iguais, len(esperado), [x for x in esperado if not achou(x)][:5])
    assert not faltando, faltando


def test_palavra_chave_no_meio_da_frase_nao_corta():
    # kit de pijamas, 03/12: "ele não fica curto" fechou o trecho e o resto foi jogado fora
    W = P("Módulo. Ele é todo em suede. Ele não fica curto e é zero transparência. Final. Corre no carrinho laranja.")
    itens, _ = segmentar(W, silencio)
    assert [(x.tipo, x.texto) for x in itens] == [
        ("M", "Ele é todo em suede. Ele não fica curto e é zero transparência."),
        ("F", "Corre no carrinho laranja."),
    ]


def test_final_e_palma_no_meio_da_frase_tambem_nao():
    W = P("Módulo. Uso no final do dia e cabe na palma da mão. Final. Corre no carrinho laranja.")
    itens, _ = segmentar(W, silencio)
    assert [x.texto for x in itens] == ["Uso no final do dia e cabe na palma da mão.", "Corre no carrinho laranja."]


def test_palavra_chave_depois_de_pausa_conta_mesmo_sem_ponto():
    W = P("Gancho esse vestido é lindo demais módulo o tecido é leve e fresco", pausas={6: 0.8})
    itens, _ = segmentar(W, silencio)
    assert [(x.tipo, x.texto) for x in itens] == [
        ("G", "esse vestido é lindo demais"),
        ("M", "o tecido é leve e fresco"),
    ]


def test_curto_no_comeco_da_fala_continua_fechando_o_bloco():
    W = P("Módulo. O tecido é leve e fresco. Curto. Aqui ela dança um pouco. Final. Corre no carrinho laranja.")
    itens, _ = segmentar(W, silencio)
    assert [(x.tipo, x.texto) for x in itens] == [
        ("M", "O tecido é leve e fresco."),
        ("F", "Corre no carrinho laranja."),
    ]

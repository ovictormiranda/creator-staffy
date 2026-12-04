import json
import os
from pathlib import Path

import pytest

from staffy_worker.itens import Item
from staffy_worker.planejar import corpo_da_sessao, planejar


def itens(cantos="A"):
    out, n = [], 0
    for c in cantos:
        for t, txt in [("G", "Olha esse vestido lindo"), ("G", "Qual tamanho você usa?"), ("M", "O tecido é leve"),
                       ("M", "A fenda valoriza"), ("M", "As costas abertas"), ("M", "Eu uso P e visto 36"), ("F", "Carrinho laranja")]:  # fmt: skip  # noqa: E501
            out.append(Item(n, t, c, "b", n * 10.0, n * 10.0 + 5 + n % 3, txt))
            n += 1
    return out


def test_mesma_semente_mesmo_plano_e_dois_por_gancho():
    a = planejar(itens("AB"), "aleatorio", 1, 2, "s1")
    assert a == planejar(itens("AB"), "aleatorio", 1, 2, "s1")
    assert len(a) == 2 * 4


def test_um_cenario_vira_mesmo_e_zoom_alterna():
    v = planejar(itens("A"), "aleatorio", 2, 3, "s")
    assert {x.modo for x in v} == {"mesmo"}
    assert v[0].zoom[:3] == [0, 1, 0]


def test_gancho_de_tamanho_nao_repete_tamanho():
    I = itens("A")
    v = planejar(I, "mesmo", 1, 2, "s")
    do_tamanho = [x for x in v if I[x.seq[0]].texto.startswith("Qual tamanho")]
    assert all(I[5].i not in x.seq for x in do_tamanho)
    assert all(I[x.seq[-2]].i == 5 for x in v if x not in do_tamanho)


def test_corpo():
    assert corpo_da_sessao("34") == (3, 4) and corpo_da_sessao(None) == (1, 2)


CRE = Path(os.environ.get("CREATOROS_DIR", Path.home() / "mnt/creatoros"))


@pytest.mark.referencia
@pytest.mark.parametrize("ref", ["2026-11-26/kit-tshirts-clea-store", "2026-11-26/blusa-duna-manga-morcego"])
def test_referencia_numero_e_forma_dos_videos(ref):
    pasta = CRE / "videos-edited" / ref
    if not pasta.exists():
        pytest.skip("sem creatoros")
    I = json.loads((pasta / "items.json").read_text())
    P = json.loads((pasta / "plan.json").read_text())
    it = [Item(n, x["tipo"], x["canto"], "b", x["s"], x["e"], x["texto"]) for n, x in enumerate(I)]
    v = planejar(it, P[0]["modo"], 1, 2, "ref")
    assert len(v) == len(P)
    forma = lambda seq: "".join(I[i]["tipo"] for i in seq)  # noqa: E731
    assert [forma(x.seq) for x in v] == [forma(p["seq"]) for p in P]


def test_mesmo_assunto_nao_entra_duas_vezes_no_video():
    """Blusa 04/12: ela regravou os módulos nos dois cenários; a mesma fala não pode repetir no vídeo."""
    xs = []
    for n, (t, c, txt, g) in enumerate([("G", "A", "Olha essa blusa", None), ("M", "A", "Tem em 3 cores", "cores"),
                                        ("M", "B", "Vem em três cores", "cores"), ("M", "A", "O tecido é leve", None),
                                        ("M", "B", "A renda na barra", None), ("F", "A", "Carrinho laranja", None)]):  # fmt: skip
        xs.append(Item(n, t, c, "b", n * 10.0, n * 10.0 + 5, txt, grp=g))
    for v in planejar(xs, "aleatorio", 2, 3, "s"):
        grupos = [xs[i].grp for i in v.seq if xs[i].grp]
        assert len(grupos) == len(set(grupos)), v


def test_cta_da_mesma_loja_do_gancho_fica_de_fora_quando_ha_outro():
    xs = [Item(0, "G", "A", "b", 0, 5, "Na loja Z custa 200", grp="loja-z"), Item(1, "M", "A", "b", 10, 15, "O tecido é leve"),
          Item(2, "F", "A", "b", 20, 25, "Corre na loja Z", grp="loja-z"), Item(3, "F", "A", "b", 30, 35, "Carrinho laranja")]  # fmt: skip
    for v in planejar(xs, "mesmo", 1, 1, "s"):
        assert 2 not in v.seq and v.seq[-1] == 3


def test_item_antigo_sem_grp_continua_lendo():
    from staffy_worker.itens import de_json

    assert de_json([{"i": 0, "tipo": "G", "canto": "A", "fonte": "b", "s": 0, "e": 1, "texto": "oi"}])[0].grp is None

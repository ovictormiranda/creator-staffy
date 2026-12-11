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


# 27 — história
from staffy_worker.historia import Marca  # noqa: E402
from staffy_worker.planejar import de_json  # noqa: E402


@pytest.mark.parametrize("modo", ["aleatorio", "troca", "mesmo"])
def test_sem_marcas_plano_igual_ao_de_hoje(modo):
    assert planejar(itens("AB"), modo, 1, 2, "s") == planejar(itens("AB"), modo, 1, 2, "s", marcas={})


def test_gancho_puxa_o_modulo_que_cumpre_a_promessa():
    v = planejar(itens("A"), "mesmo", 1, 2, "s", marcas={0: Marca(i=0, promete="fenda", pede=[3])})
    do0 = [x for x in v if x.seq[0] == 0]
    assert len(do0) == 2 and all(3 in x.seq and x.historia_ok for x in do0)


def test_corpo_em_ordem_de_historia():
    I = itens("A") + [Item(7, "M", "A", "b", 70.0, 74.0, "O bolso esconde"), Item(8, "M", "A", "b", 80.0, 84.0, "Lavei e não amassou")]
    marcas = {2: Marca(i=2, papel="preco"), 3: Marca(i=3, papel="mostra"), 4: Marca(i=4, papel="prova"),
              7: Marca(i=7, papel="detalhe"), 8: Marca(i=8, papel="prova")}  # fmt: skip
    ordem = {"mostra": 0, "detalhe": 1, "prova": 2, "preco": 3}
    for v in planejar(I, "mesmo", 3, 4, "s", marcas=marcas):
        corpo = [i for i in v.seq[1:] if I[i].tipo == "M" and i != 5]
        ranks = [ordem[marcas[i].papel] for i in corpo]
        assert ranks == sorted(ranks)


def _pares_iguais(v, I):
    return sum(I[a].canto == I[b].canto for a, b in zip(v.seq, v.seq[1:]))


def test_aleatorio_nao_junta_cenario_por_causa_da_ordem():
    I = itens("AB")
    marcas = {x.i: Marca(i=x.i, papel="preco" if x.canto == "A" else "mostra") for x in I if x.tipo == "M"}
    sem = planejar(I, "aleatorio", 2, 3, "s")
    com = planejar(I, "aleatorio", 2, 3, "s", marcas=marcas)
    assert sum(_pares_iguais(v, I) for v in com) <= sum(_pares_iguais(v, I) for v in sem)


def test_evita_assunto_repetido():
    I = itens("A")
    marcas = {2: Marca(i=2, assunto="tecido"), 3: Marca(i=3, assunto="tecido"), 4: Marca(i=4, assunto="costas")}
    for v in planejar(I, "mesmo", 2, 2, "s", marcas=marcas):
        assert not (2 in v.seq and 3 in v.seq)


def test_promessa_sem_modulo_vira_aviso():
    sem = planejar(itens("A"), "mesmo", 1, 2, "s")
    com = planejar(itens("A"), "mesmo", 1, 2, "s", marcas={0: Marca(i=0, promete="cores", pede=[])})
    assert len(com) == len(sem)
    do0 = [x for x in com if x.seq[0] == 0]
    assert all(not x.historia_ok and "cores" in x.falta for x in do0)


def test_cache_antigo_sem_campos_novos():
    v = de_json([{"n": 1, "modo": "mesmo", "seq": [0, 2, 6], "zoom": [0, 1, 0], "cantos": "AAA", "dur": 15.0}])[0]
    assert v.historia_ok is True and v.falta is None


def test_i2_assunto_nao_mexe_no_cta_nem_no_tamanho():
    I = itens("A") + [Item(7, "F", "A", "b", 70.0, 73.0, "Corre no carrinho")]
    sem = planejar(I, "mesmo", 1, 1, "s")
    com = planejar(I, "mesmo", 1, 1, "s", marcas={6: Marca(i=6, assunto="preço"), 2: Marca(i=2, assunto="preço"),
                                                    3: Marca(i=3, assunto="preço"), 4: Marca(i=4, assunto="preço")})  # fmt: skip
    assert [v.seq[-1] for v in com] == [v.seq[-1] for v in sem]


def test_i2_pede_nao_concentra_tudo_num_modulo():
    I = itens("A") + [Item(7, "G", "A", "b", 70.0, 73.0, "Mais um gancho"), Item(8, "G", "A", "b", 80.0, 83.0, "E outro")]
    marcas = {g: Marca(i=g, promete="fenda", pede=[3]) for g in (0, 1, 7, 8)}
    v = planejar(I, "mesmo", 1, 1, "s", marcas=marcas)
    assert sum(3 in x.seq for x in v) < len(v)

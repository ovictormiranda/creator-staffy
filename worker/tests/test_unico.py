import json
from types import SimpleNamespace

import pytest

from staffy_worker import unico
from staffy_worker.erros import ErroDefinitivo, ErroIA
from staffy_worker.ia import IA
from staffy_worker.transcrever import Palavra

BEATS = [{"cena": "Abertura", "o_que": "mostrar o look"}, {"cena": "Detalhe", "o_que": "mostrar o caimento"},
         {"cena": "Final", "o_que": "chamar pro carrinho"}]  # fmt: skip


def pal(fonte, *xs):
    return [Palavra(w, s, e, 0.9, fonte) for w, s, e in xs]


class ClienteFixo:
    def __init__(self, respostas):
        self.respostas = list(respostas)
        self.messages = self

    def create(self, **kw):
        txt = self.respostas.pop(0)
        return SimpleNamespace(
            content=[SimpleNamespace(text=txt)], usage=SimpleNamespace(input_tokens=1, output_tokens=1)
        )


def deps(respostas=()):
    return SimpleNamespace(ia=IA(ClienteFixo(respostas), "claude-haiku-5-5", "claude-sonnet-5-5"))


def sessao():
    return {"id": "s1", "tipo": "unico", "config": {"beats": BEATS, "formato_nome": "Antes e depois"}}


def take(id, k, tentativa, boa=False):
    return {
        "id": id,
        "ordem": tentativa,
        "meta": {"take": {"parte": "cena", "k": str(k), "cenario": 1, "tentativa": tentativa, "boa": boa}},
    }


@pytest.fixture(autouse=True)
def sem_midia(monkeypatch):
    monkeypatch.setattr(unico, "_apertar", lambda itens, pasta: itens)
    monkeypatch.setattr(unico, "_duracao", lambda arq: 3.0)


def test_takes_do_app_usam_a_boa_senao_a_ultima(tmp_path):
    brutos = [take("a1", 0, 1), take("a2", 0, 2), take("b1", 1, 1, boa=True), take("b2", 1, 2), take("c1", 2, 1)]
    palavras = {"a1": pal("a1", ("oi", 0.5, 1.0)), "a2": pal("a2", ("olha", 0.4, 1.2)), "b1": [], "b2": [],
                "c1": pal("c1", ("corre", 0.3, 0.9))}  # fmt: skip
    f = unico.fluxo_unico(sessao(), brutos, palavras, {}, SimpleNamespace(dir=tmp_path), deps())
    assert [x.fonte for x in f.itens] == ["a2", "b1", "c1"]
    assert f.itens[1].s == 0.0 and f.itens[1].e == 3.0  # cena sem fala: o take inteiro
    assert len(f.plano) == 1 and f.plano[0].seq == [x.i for x in f.itens]
    assert f.forcar_barrado == {} and f.nomes == {1: "Único · Antes e depois"}
    assert all(x.tipo == "C" for x in f.itens)


def test_bruto_longo_cena_faltando_vai_barrada(tmp_path):
    ws = pal(
        "L",
        ("olha", 1.0, 1.4),
        ("esse", 1.5, 2.0),
        ("look", 2.1, 2.8),
        ("corre", 8.0, 8.5),
        ("pro", 8.6, 9.0),
        ("carrinho", 9.1, 9.5),
    )
    resposta = json.dumps({"cenas": [{"de": 0, "ate": 0}, None, {"de": 1, "ate": 1}]})
    f = unico.fluxo_unico(
        sessao(), [{"id": "L", "ordem": 1, "meta": {}}], {"L": ws}, {}, SimpleNamespace(dir=tmp_path), deps([resposta])
    )
    assert [(x.s, x.e) for x in f.itens] == [(1.0, 2.8), (8.0, 9.5)]
    assert f.forcar_barrado == {1: "não achei a cena 2: 'mostrar o caimento'"}


def test_nenhuma_cena_e_erro_definitivo(tmp_path):
    resposta = json.dumps({"cenas": [None, None, None]})
    with pytest.raises(ErroDefinitivo, match="nenhuma cena"):
        unico.fluxo_unico(sessao(), [{"id": "L", "ordem": 1, "meta": {}}], {"L": pal("L", ("oi", 1.0, 1.5))}, {},
                          SimpleNamespace(dir=tmp_path), deps([resposta]))  # fmt: skip


def test_alinhar_cenas_fora_do_esquema_duas_vezes(tmp_path):
    from staffy_worker.decisoes import alinhar_cenas

    frases = [{"i": 0, "texto": "oi", "fonte": "L", "s": 0.0, "e": 1.0}]
    ruim = json.dumps({"cenas": [{"de": 0, "ate": 0}]})  # 1 cena para 3 pedidas
    with pytest.raises(ErroIA):
        alinhar_cenas(deps([ruim, ruim]).ia, BEATS, frases)

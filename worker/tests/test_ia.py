import json
from types import SimpleNamespace

import pytest

from staffy_worker.decisoes import escolher_take, revisar_folha
from staffy_worker.erros import ErroIA
from staffy_worker.ia import IA
from staffy_worker.textos import escrever_textos


class Cliente:
    def __init__(self, respostas):
        self.respostas = list(respostas)
        self.pedidos = []
        self.messages = self

    def create(self, **kw):
        self.pedidos.append(kw)
        txt = self.respostas.pop(0)
        return SimpleNamespace(
            content=[SimpleNamespace(text=txt)], usage=SimpleNamespace(input_tokens=1_000_000, output_tokens=0)
        )


def test_tenta_de_novo_e_depois_desiste():
    c = Cliente(["lixo", '{"escolhida": "b"}'])
    ia = IA(c, "claude-haiku-5-5", "claude-sonnet-5-5")
    assert (
        escolher_take(ia, [{"id": "a", "tentativa": 1, "texto": "x"}, {"id": "b", "tentativa": 2, "texto": "y"}]) == "b"
    )
    assert "não era o JSON" in c.pedidos[1]["messages"][0]["content"][-1]["text"]
    assert ia.custo_usd == pytest.approx(2.0)  # 2 chamadas × 1M tokens de entrada do haiku
    ia2 = IA(Cliente(["{}", '{"escolhida": "zz"}']), "claude-haiku-5-5", "x")
    with pytest.raises(ErroIA):
        escolher_take(ia2, [{"id": "a", "tentativa": 1, "texto": "x"}])


def op(h="Saia que gira 💃", hs="#saiamidi #saiaplissada #saiafluida #lookdoverao #achadinhosdemoda"):
    return {
        "headline": [h, "Outra headline", "Mais uma"],
        "legenda": ["Vem ver no carrinho laranja 🧡"] * 3,
        "hashtags": [hs] * 3,
    }


def test_textos_descarta_opcoes_fora_da_regra_e_pede_de_novo_so_o_que_faltou():
    longa = "uma duas tres quatro cinco seis sete oito nove"
    ruim = {"headline": [longa] * 3, "legenda": ["Vem no carrinho laranja"] * 3, "hashtags": ["#fyp #a #b #c #d"] * 3}
    r1 = json.dumps(
        {"videos": {"1": ruim, "2": op(hs="saiamidi #saiaplissada #saiafluida #lookverao #achadinhos #fyp")}}
    )
    r2 = json.dumps({"videos": {"1": op()}})
    c = Cliente([r1, r2])
    erros = []
    r = escrever_textos(
        IA(c, "claude-haiku-5-5", "x"), {"produto": "Saia"}, [{"n": 1, "fala": "a"}, {"n": 2, "fala": "b"}], erros
    )
    assert sorted(r) == [1, 2]
    assert r[2]["hashtags"]["hist"] == [
        "#saiamidi #saiaplissada #saiafluida #lookverao #achadinhos"
    ]  # # acrescentado, #fyp fora
    assert (
        "Vídeo 1" in c.pedidos[1]["messages"][0]["content"][-1]["text"]
        and "Vídeo 2" not in c.pedidos[1]["messages"][0]["content"][-1]["text"]
    )
    assert erros == ["vídeo 1: headline: nenhuma opção dentro das regras"]


def test_textos_ok_com_regras_e_edicoes_no_pedido():
    c = Cliente([json.dumps({"videos": {"1": op(), "2": op(h="Gira demais")}})])
    ctx = {
        "produto": "Saia midi",
        "nicho": "moda",
        "edicoes": [{"campo": "headline", "antes": "A", "depois": "B"}],
        "reprovacoes": ["áudio fora"],
    }
    r = escrever_textos(IA(c, "claude-haiku-5-5", "x"), ctx, [{"n": 1, "fala": "a"}, {"n": 2, "fala": "b"}])
    assert r[1]["headline"] == {"hist": ["Saia que gira 💃"], "i": 0, "alts": ["Outra headline", "Mais uma"]}
    p = c.pedidos[0]["messages"][0]["content"][-1]["text"]
    assert (
        "até 8 palavras" in p
        and "carrinho laranja" in p
        and 'ela deixou "B"' in p
        and "áudio fora" in p
        and "Saia midi" in p
    )


def test_folha_usa_modelo_de_imagem(tmp_path):
    f = tmp_path / "f.jpg"
    f.write_bytes(b"\xff\xd8jpeg")
    c = Cliente(['{"ok": false, "problema": "quadro preto"}'])
    assert revisar_folha(IA(c, "claude-haiku-5-5", "claude-sonnet-5-5"), f) == (False, "quadro preto")
    assert c.pedidos[0]["model"] == "claude-sonnet-5-5"
    assert c.pedidos[0]["messages"][0]["content"][0]["type"] == "image"


def test_pedido_recusado_pela_api_vira_erro_ia():
    class Recusa(Exception):
        status_code = 400

    class C:
        messages = None

        def __init__(self):
            self.messages = self

        def create(self, **kw):
            raise Recusa("imagem grande demais")

    with pytest.raises(ErroIA, match="recusado"):
        revisar_folha(IA(C(), "h", "s"), __import__("pathlib").Path(__file__))


def test_lote_de_textos_sem_resposta_fica_de_fora():
    ok = lambda ns: json.dumps({"videos": {str(n): op() for n in ns}})  # noqa: E731
    c = Cliente([ok(range(1, 6)), "lixo", "lixo", ok([11, 12]), "lixo", "lixo"])
    erros = []
    r = escrever_textos(
        IA(c, "claude-haiku-5-5", "x"), {"produto": "Saia"}, [{"n": n, "fala": "a"} for n in range(1, 13)], erros
    )
    assert sorted(r) == [1, 2, 3, 4, 5, 11, 12]
    assert erros and "fora do formato" in erros[0]

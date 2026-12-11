from staffy_worker.historia import Marca, Marcas, dicas_do_roteiro, historia_do_video, marcar_itens, marcas_de_json, marcas_para_json
from staffy_worker.itens import Item


def it(i, t, txt, canto="A"):
    return Item(i, t, canto, "b", i * 10.0, i * 10.0 + 4, txt)


ITENS = [it(0, "G", "Teste do amassado"), it(1, "M", "Amassa e solta"), it(2, "M", "Eu visto 36"), it(3, "F", "Carrinho")]


class IAFalsa:
    def __init__(self, resposta):
        self.resposta, self.chamadas = resposta, []

    def json(self, p, esquema, imagens=None, max_tokens=800, validar=None):
        self.chamadas.append((p, max_tokens))
        if isinstance(self.resposta, Exception):
            raise self.resposta
        return esquema.model_validate(self.resposta)


def test_dicas_do_roteiro_le_versao_atual_e_so_modulos_escolhidos():
    r = {
        "ganchos": [{"hist": [{"texto": "velho"}, {"texto": "novo", "papel": "abre", "exige": "teste"}], "i": 1}],
        "modulos": [{"texto": "M0"}, {"texto": "M1", "papel": "prova"}],
        "mod_sel": [1],
        "ctas": [{"hist": [{"texto": "C"}], "i": 0}],
    }
    assert dicas_do_roteiro(r) == [
        {"kind": "G", "texto": "novo", "papel": "abre", "exige": "teste"},
        {"kind": "M", "texto": "M1", "papel": "prova", "exige": None},
        {"kind": "F", "texto": "C", "papel": None, "exige": None},
    ]
    assert dicas_do_roteiro(None) == []
    assert dicas_do_roteiro({"ganchos": "x"}) == []


def test_marcar_itens_valida_a_resposta():
    ia = IAFalsa({"itens": [
        {"i": 0, "papel": "abre", "promete": "teste do amassado", "pede": [1, 2, 3, 9]},
        {"i": 1, "papel": "prova", "promete": "x", "pede": [0]},
        {"i": 1, "papel": "mostra"},
        {"i": 7, "papel": "abre"},
        {"i": 3, "papel": "vilao"},
    ]})  # fmt: skip
    m = marcar_itens(ia, ITENS, [])
    assert m[0].pede == [1]
    assert m[1].papel == "prova" and m[1].promete == "" and m[1].pede == []
    assert 7 not in m
    assert m[3].papel is None


def test_marcar_itens_prompt_leva_falas_e_dicas():
    ia = IAFalsa({"itens": []})
    marcar_itens(ia, ITENS, [{"kind": "G", "texto": "Dica do roteiro", "papel": "abre", "exige": None}])
    p, mt = ia.chamadas[0]
    assert "G0: Teste do amassado" in p and "Dica do roteiro" in p
    assert mt == 6000


def test_historia_do_video():
    m = {0: Marca(i=0, promete="teste do amassado", pede=[1])}
    assert historia_do_video([0, 1, 3], m) == (True, None)
    assert historia_do_video([0, 2, 3], m) == (False, "o gancho promete teste do amassado e nenhum módulo do vídeo mostra isso")
    assert historia_do_video([0, 2, 3], {}) == (True, None)


def test_marcas_json_ida_e_volta():
    m = {0: Marca(i=0, papel="abre", assunto="amassado", promete="teste", pede=[1]), 1: Marca(i=1, papel="prova")}
    assert marcas_de_json(marcas_para_json(m)) == m
    assert Marcas().itens == []


def test_etapa_historia_nao_derruba():
    from staffy_worker.historia import etapa_historia

    r = etapa_historia(IAFalsa(RuntimeError("caiu")), ITENS, {"ganchos": []})
    assert r == {"marcas": [], "aviso": "história: marcas indisponíveis (RuntimeError)"}
    ok = etapa_historia(IAFalsa({"itens": [{"i": 0, "papel": "abre"}]}), ITENS, None)
    assert ok["aviso"] is None and ok["marcas"][0]["papel"] == "abre"


def test_textos_com_historia():
    from staffy_worker.historia import textos_com_historia
    from staffy_worker.planejar import Video

    v = Video(1, "mesmo", [0, 1], [0, 1], "AA", 8.0)
    assert textos_com_historia({"legenda": 1}, v) == {"legenda": 1}
    falso = Video(1, "mesmo", [0, 1], [0, 1], "AA", 8.0, False, "o gancho promete cores e nenhum módulo do vídeo mostra isso")
    assert textos_com_historia({"legenda": 1}, falso) == {"legenda": 1, "historia": falso.falta}


def test_m5_resposta_com_campo_ruim_nao_perde_tudo():
    ia = IAFalsa({"itens": [{"i": 0, "papel": "abre", "assunto": None, "promete": None, "pede": ["M3", 1, None]},
                            {"i": 1, "papel": None, "assunto": "tecido"}]})  # fmt: skip
    m = marcar_itens(ia, ITENS, [])
    assert m[0].pede == [1] and m[0].assunto == "" and m[1].assunto == "tecido"


def test_m2_pede_nao_aponta_para_anexo():
    its = [it(0, "G", "Gancho"), Item(1, "M", "A", "b", 10.0, 14.0, "Fenda", anexo=2), it(2, "M", "continua"), it(3, "F", "C")]
    m = marcar_itens(IAFalsa({"itens": [{"i": 0, "promete": "fenda", "pede": [1, 2]}]}), its, [])
    assert m[0].pede == [1]

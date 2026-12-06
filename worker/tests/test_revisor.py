import numpy as np
import pytest

from staffy_worker.erros import ErroIA
from staffy_worker.itens import Item
from staffy_worker.planejar import planejar
from staffy_worker.revisor import Revisao, aplicar_revisao, frases, revisar_itens
from staffy_worker.transcrever import Palavra, retranscrever

DUR = {"b1": 120.0}


def lista():
    return [
        Item(0, "G", "A", "b1", 1.0, 5.0, "Olha essa regata"),
        Item(1, "M", "A", "b1", 10.0, 15.0, "Tecido de poliamida"),
        Item(2, "M", "A", "b1", 20.0, 24.0, "Visto 42 e peguei P"),
        Item(3, "M", "A", "b1", 40.0, 44.0, "Mas ela veste do P ao G"),
        Item(4, "F", "A", "b1", 60.0, 63.0, "Carrinho laranja"),
    ]


def rev(**kw):
    return Revisao.model_validate(kw)


def test_incluir_valido_entra_na_ordem_e_renumera():
    novos, avisos = aplicar_revisao(
        lista(),
        rev(incluir=[{"fonte": "b1", "s": 30, "e": 34, "tipo": "G", "canto": "A", "texto": "Um, dois, três"}]),
        DUR,
        lambda *a: "",
    )
    assert [x.texto for x in novos][3] == "Um, dois, três" and [x.i for x in novos] == list(range(6)) and avisos == []


def test_incluir_fora_do_bruto_curto_ou_canto_errado_e_ignorado_com_aviso():
    r = rev(incluir=[{"fonte": "b1", "s": 110, "e": 130, "tipo": "M", "canto": "A", "texto": "x"},
                     {"fonte": "b1", "s": 50, "e": 50.2, "tipo": "M", "canto": "A", "texto": "y"},
                     {"fonte": "b9", "s": 1, "e": 3, "tipo": "M", "canto": "A", "texto": "z"},
                     {"fonte": "b1", "s": 70, "e": 74, "tipo": "M", "canto": "C", "texto": "w"}])  # fmt: skip
    novos, avisos = aplicar_revisao(lista(), r, DUR, lambda *a: "")
    assert len(novos) == 5 and len(avisos) == 4 and all(a.startswith("revisor:") for a in avisos)


def test_descartar_id_que_nao_existe_avisa_e_o_resto_vale():
    novos, avisos = aplicar_revisao(lista(), rev(descartar=[1, 99]), DUR, lambda *a: "")
    assert [x.texto for x in novos] == [
        "Olha essa regata",
        "Visto 42 e peguei P",
        "Mas ela veste do P ao G",
        "Carrinho laranja",
    ]
    assert len(avisos) == 1 and "99" in avisos[0]


def test_juntar_cola_o_anexo_e_os_dois_ficam_no_mesmo_assunto():
    novos, _ = aplicar_revisao(lista(), rev(juntar=[{"i": 2, "anexo": 3}]), DUR, lambda *a: "")
    a, b = novos[2], novos[3]
    assert a.anexo == b.i and a.grp and a.grp == b.grp


def test_plano_poe_o_anexo_logo_depois_e_nunca_sozinho():
    novos, _ = aplicar_revisao(
        lista(), rev(juntar=[{"i": 2, "anexo": 3}], tipo=[{"i": 2, "tipo": "M"}]), DUR, lambda *a: ""
    )
    for v in planejar(novos, "mesmo", 1, 2, "s"):
        if 3 in v.seq:
            assert v.seq[v.seq.index(3) - 1] == 2
        if 2 in v.seq and v.seq.index(2) + 1 < len(v.seq):
            assert v.seq[v.seq.index(2) + 1] == 3


def test_retranscrever_vira_item_com_o_texto_novo():
    chamadas = []

    def rt(fonte, s, e):
        chamadas.append((fonte, s, e))
        return "Dá pra usar com tudo"

    r = rev(retranscrever=[{"fonte": "b1", "s": 80, "e": 86, "tipo": "M", "canto": "A"}])
    novos, _ = aplicar_revisao(lista(), r, DUR, rt)
    assert chamadas == [("b1", 80, 86)] and novos[-1].texto == "Dá pra usar com tudo" and novos[-1].tipo == "M"


def test_cenario_tipo_e_grupo():
    novos, _ = aplicar_revisao(
        lista(),
        rev(cenario=[{"i": 1, "canto": "A"}], tipo=[{"i": 2, "tipo": "F"}], grupos=[{"i": 1, "grp": "tecido"}]),
        DUR,
        lambda *a: "",
    )
    assert novos[2].tipo == "F" and novos[1].grp == "tecido"


def test_frases_marcam_o_que_ficou_fora_dos_itens():
    ws = [
        Palavra("Olha", 1.0, 1.3, 0.9, "b1"),
        Palavra("essa.", 1.4, 1.7, 0.9, "b1"),
        Palavra("Um,", 30.0, 30.3, 0.9, "b1"),
        Palavra("dois", 33.5, 33.8, 0.9, "b1"),
    ]
    fs = frases(ws, lista())
    assert fs[0]["em_item"] == 0 and fs[1]["em_item"] is None and fs[1]["texto"] == "Um," and len(fs) == 3


def test_revisar_itens_pede_json_com_limite_que_cresce():
    pedidos = []

    class IAFalsa:
        def json(self, p, esquema, imagens=None, max_tokens=800, validar=None):
            pedidos.append((max_tokens, len(imagens or [])))
            assert "nunca invente trecho" in p.lower()
            return esquema()

    r = revisar_itens(
        IAFalsa(), lista(), [{"fonte": "b1", "s": n, "e": n + 1, "texto": "x", "em_item": None} for n in range(100)], []
    )
    assert isinstance(r, Revisao) and pedidos[0][0] >= 3000


def test_retranscrever_devolve_palavras_no_tempo_do_bruto(tmp_path, monkeypatch):
    from types import SimpleNamespace

    from staffy_worker import midia

    monkeypatch.setattr(midia, "ler_wav", lambda p: (np.zeros(16000 * 100, np.float32), 16000))

    class Modelo:
        def transcribe(self, audio, **kw):
            assert len(audio) == 16000 * 6
            return [SimpleNamespace(words=[SimpleNamespace(word=" Dá", start=0.5, end=0.8, probability=0.9)])], None

    ws = retranscrever(tmp_path / "b1.wav", 80.0, 86.0, Modelo(), "b1", tmp_path)
    assert ws[0].w.strip() == "Dá" and ws[0].s == pytest.approx(80.5) and ws[0].fonte == "b1"


def test_erro_do_revisor_propaga_para_o_fluxo_tratar():
    class IAErro:
        def json(self, *a, **k):
            raise ErroIA("x")

    with pytest.raises(ErroIA):
        revisar_itens(IAErro(), lista(), [], [])


def test_revisar_lista_sem_claude_segue_com_a_original():
    from staffy_worker.revisor import revisar_lista

    class IAErro:
        def json(self, *a, **k):
            raise ErroIA("x")

    out, avisos = revisar_lista(lista(), {"b1": []}, DUR, lambda: [], IAErro(), lambda *a: "")
    assert out == lista() and avisos == ["revisor indisponível (x): lista original"]


def test_revisar_lista_aplica_a_revisao():
    from staffy_worker.revisor import revisar_lista

    class IAFalsa:
        def json(self, p, esquema, imagens=None, max_tokens=800, validar=None):
            return esquema(descartar=[1])

    out, avisos = revisar_lista(lista(), {"b1": []}, DUR, lambda: [], IAFalsa(), lambda *a: "")
    assert len(out) == 4 and avisos == []


def test_juntar_so_vale_mesmo_bruto_mesmo_cenario_e_anexo_depois():
    xs = lista()
    xs[3] = xs[3].com(canto="B")
    _, avisos = aplicar_revisao(xs, rev(juntar=[{"i": 2, "anexo": 3}]), DUR, lambda *a: "")
    assert avisos and "cenário" in avisos[0]
    novos, avisos = aplicar_revisao(lista(), rev(juntar=[{"i": 3, "anexo": 2}]), DUR, lambda *a: "")
    assert avisos and "antes" in avisos[0] and all(x.anexo is None for x in novos)


def test_incluir_que_sobrepoe_item_existente_e_ignorado():
    r = rev(incluir=[{"fonte": "b1", "s": 11, "e": 14, "tipo": "M", "canto": "A", "texto": "Tecido"}])
    novos, avisos = aplicar_revisao(lista(), r, DUR, lambda *a: "")
    assert len(novos) == 5 and avisos and "sobrepõe" in avisos[0]


def test_revisor_indisponivel_diz_o_motivo():
    from staffy_worker.revisor import revisar_lista

    class IAErro:
        def json(self, *a, **k):
            raise ErroIA("resposta fora do formato Revisao: JSONDecodeError (resposta cortada: max_tokens)")

    _, avisos = revisar_lista(lista(), {"b1": []}, DUR, lambda: [], IAErro(), lambda *a: "")
    assert "max_tokens" in avisos[0]


@pytest.mark.parametrize("n,esperado", [(10, 4000), (100, 6000), (400, 16000)])
def test_revisor_pede_folga_de_tokens(n, esperado):
    pedidos = []

    class IAFalsa:
        def json(self, p, esquema, imagens=None, max_tokens=800, validar=None):
            pedidos.append(max_tokens)
            return esquema()

    fs = [{"fonte": "b1", "s": k, "e": k + 1, "texto": "x", "em_item": None} for k in range(n)]
    revisar_itens(IAFalsa(), lista(), fs, [])
    assert pedidos == [esperado]

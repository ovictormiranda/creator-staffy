import json
from types import SimpleNamespace

import pytest

from staffy_worker import avulso
from staffy_worker.ia import IA
from staffy_worker.textos import _contexto
from staffy_worker.transcrever import Palavra


class ClienteFixo:
    def __init__(self, respostas):
        self.respostas = list(respostas)
        self.messages = self

    def create(self, **kw):
        return SimpleNamespace(
            content=[SimpleNamespace(text=self.respostas.pop(0))],
            usage=SimpleNamespace(input_tokens=1, output_tokens=1),
        )


def deps(respostas=()):
    return SimpleNamespace(ia=IA(ClienteFixo(respostas), "claude-haiku-5-5", "claude-sonnet-5-5"))


def sessao(cortes=True, audio=True, textos=True, curto=False, obs=""):
    return {"id": "s1", "tipo": "avulso",
            "config": {"produto_nome": "Blusa", "pedido": {"o_que": {"cortes": cortes, "audio": audio, "textos": textos, "curto": curto}, "obs": obs}}}  # fmt: skip


def pal(f, *xs):
    return [Palavra(w, s, e, 0.9, f) for w, s, e in xs]


@pytest.fixture(autouse=True)
def sem_midia(monkeypatch):
    monkeypatch.setattr(avulso, "_apertar", lambda itens, pasta: itens)
    monkeypatch.setattr(avulso, "_duracao", lambda arq: 10.0)
    monkeypatch.setattr(avulso, "achar_curtos", lambda *a, **k: [])


PASTA = SimpleNamespace(dir=None)


def test_sem_cortes_dois_arquivos_na_ordem_de_envio():
    brutos = [{"id": "b2", "ordem": 2, "meta": {}}, {"id": "b1", "ordem": 1, "meta": {}}]
    f = avulso.fluxo_avulso(sessao(cortes=False), brutos, {"b1": [], "b2": []}, {}, {}, PASTA, deps())
    assert [(x.fonte, x.s, x.e) for x in f.itens] == [("b1", 0.0, 10.0), ("b2", 0.0, 10.0)]
    assert f.checar_palavras is False and len(f.plano) == 1 and f.nomes[1] == "Avulso"


def test_com_cortes_nunca_reordena_a_fala():
    ws = pal("b1", ("um", 0.0, 0.5), ("dois", 2.0, 2.5), ("tres", 4.0, 4.5), ("quatro", 6.0, 6.5))
    resp = json.dumps({"ficam": [3, 0, 2], "nao_atendido": None})
    f = avulso.fluxo_avulso(sessao(), [{"id": "b1", "ordem": 1, "meta": {}}], {"b1": ws}, {}, {}, PASTA, deps([resp]))
    assert [x.texto for x in f.itens] == ["um", "tres", "quatro"]
    assert f.checar_palavras is True


def test_chaves_do_pedido_e_observacao():
    ws = pal("b1", ("oi", 0.0, 0.5))
    resp = json.dumps({"ficam": [0], "nao_atendido": "trocar a música"})
    f = avulso.fluxo_avulso(sessao(audio=False, textos=False, obs="tira o começo; troca a música"), [{"id": "b1", "ordem": 1, "meta": {}}],
                            {"b1": ws}, {}, {}, PASTA, deps([resp]))  # fmt: skip
    assert f.normalizar is False and f.textos is False
    assert f.contexto_textos == {"observacoes": "tira o começo; troca a música"}
    assert "observação não atendida: trocar a música" in f.avisos
    assert "Pedido da creator (seguir à risca)" in _contexto({"produto": "Blusa", "observacoes": "tira o começo"})


def test_curto_sem_trecho_bom_publica_so_o_principal():
    f = avulso.fluxo_avulso(
        sessao(cortes=False, curto=True), [{"id": "b1", "ordem": 1, "meta": {}}], {"b1": []}, {}, {}, PASTA, deps()
    )
    assert len(f.plano) == 1 and "não achei curto bom" in f.avisos


def test_curtos_viram_videos_2_e_3(monkeypatch):
    monkeypatch.setattr(avulso, "achar_curtos", lambda *a, **k: [(1.0, 6.0), (7.0, 12.0)])
    f = avulso.fluxo_avulso(
        sessao(cortes=False, curto=True), [{"id": "b1", "ordem": 1, "meta": {}}], {"b1": []}, {}, {}, PASTA, deps()
    )
    assert [v.n for v in f.plano] == [1, 2, 3] and f.nomes == {1: "Avulso", 2: "Curto 1", 3: "Curto 2"}


def test_curtos_sao_opcionais_na_regra_dos_80(monkeypatch):
    monkeypatch.setattr(avulso, "achar_curtos", lambda *a, **k: [(1.0, 6.0), (7.0, 12.0)])
    f = avulso.fluxo_avulso(
        sessao(cortes=False, curto=True), [{"id": "b1", "ordem": 1, "meta": {}}], {"b1": []}, {}, {}, PASTA, deps()
    )
    assert f.nvid == 1 and f.opcionais == {2, 3}


def test_observacao_sem_cortes_fica_anotada():
    f = avulso.fluxo_avulso(sessao(cortes=False, obs="tira o começo onde arrumo o cabelo"), [{"id": "b1", "ordem": 1, "meta": {}}],
                            {"b1": []}, {}, {}, PASTA, deps())  # fmt: skip
    assert "observação não atendida (sem cortes): tira o começo onde arrumo o cabelo" in f.avisos

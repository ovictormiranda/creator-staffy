import json

import pytest

from staffy_worker.manual import ErroManual, publicar_pasta

SESSAO = {
    "id": "5e550000-0000-4000-8000-000000000001",
    "creator_id": "c1",
    "status": "gravado",
    "legado_id": "smx5fyl8txsqd",
}


def slot(t):
    return {"hist": [t], "i": 0, "alts": []}


def post(n):
    a = f"pijama-{n:02d}"
    return {"n": n, "arquivo": a, "nome": f"G{n}", "duracao_s": 30.0 + n, "fala": "fala", "sessao": "smx5fyl8txsqd",
            "headline": slot(f"H{n}"), "legenda": slot("L"), "hashtags": slot("#a #b #c #d #e"), "status": "pendente"}  # fmt: skip


class Banco:
    def __init__(self):
        self.inseridos, self.atualizados, self.publicados = [], [], []

    def ler(self, tabela, params):
        assert tabela == "sessoes"
        return (
            [SESSAO]
            if params.get("legado_id") == "eq.smx5fyl8txsqd" or params.get("id") == f"eq.{SESSAO['id']}"
            else []
        )

    def inserir(self, tabela, linha):
        self.inseridos.append((tabela, linha))
        return {**linha, "id": f"job-{len(self.inseridos)}"}

    def atualizar(self, tabela, filtros, valores):
        self.atualizados.append((tabela, filtros, valores))
        return 30

    def publicar(self, job, status, videos, resumo):
        self.publicados.append((job, status, videos, resumo))
        return len(videos)


class R2:
    def __init__(self):
        self.subidos = []

    def subir(self, origem, chave, tipo):
        self.subidos.append(chave)


@pytest.fixture
def pasta(tmp_path):
    d = tmp_path / "kit"
    (d / "capas").mkdir(parents=True)
    for n in (1, 2):
        (d / f"pijama-{n:02d}.mp4").write_bytes(b"v")
        (d / "capas" / f"pijama-{n:02d}.jpg").write_bytes(b"c")
    (d / "import_pijama.json").write_text(json.dumps([post(1), post(2)]))
    return d


def test_publica_como_nova_edicao(tmp_path, pasta):
    b, r2 = Banco(), R2()
    r = publicar_pasta(b, r2, tmp_path / "w", pasta, "smx5fyl8txsqd")
    assert r == {"sessao": SESSAO["id"], "job": "job-1", "videos": 2, "descartados": 0}
    tabela, job = b.inseridos[0]
    assert (
        tabela == "jobs"
        and job["status"] == "processando"
        and job["worker"] == "manual"
        and job["sessao_id"] == SESSAO["id"]
    )
    _, status, videos, resumo = b.publicados[0]
    assert status == "pronto" and [v["n"] for v in videos] == [1, 2]
    assert videos[0]["textos"] == {"headline": slot("H1"), "legenda": slot("L"), "hashtags": slot("#a #b #c #d #e")}
    assert videos[0]["status"] == "pendente" and videos[0]["duracao_s"] == 31.0
    assert len(r2.subidos) == 4 and resumo["origem"] == "protótipo (edição manual)"


def test_rodar_de_novo_nao_cria_outro_job(tmp_path, pasta):
    b, r2 = Banco(), R2()
    publicar_pasta(b, r2, tmp_path / "w", pasta, "smx5fyl8txsqd")
    publicar_pasta(b, r2, tmp_path / "w", pasta, "smx5fyl8txsqd")
    assert len(b.inseridos) == 1 and len(r2.subidos) == 4  # mesmos ids, nada sobe duas vezes


def test_descartar_a_edicao_anterior(tmp_path, pasta):
    b = Banco()
    r = publicar_pasta(b, R2(), tmp_path / "w", pasta, SESSAO["id"], descartar_anterior=True)
    tabela, filtros, valores = b.atualizados[0]
    assert tabela == "videos" and filtros["sessao_id"] == f"eq.{SESSAO['id']}"
    assert filtros["or"] == "(job_id.is.null,job_id.neq.job-1)" and filtros["na_lixeira_em"] == "is.null"
    assert "na_lixeira_em" in valores and r["descartados"] == 30


def test_arquivo_faltando_para_antes_de_criar_o_job(tmp_path, pasta):
    (pasta / "pijama-02.mp4").unlink()
    b = Banco()
    with pytest.raises(ErroManual, match="pijama-02.mp4"):
        publicar_pasta(b, R2(), tmp_path / "w", pasta, "smx5fyl8txsqd")
    assert b.inseridos == []


def test_sessao_que_nao_existe(tmp_path, pasta):
    with pytest.raises(ErroManual, match="sessão"):
        publicar_pasta(Banco(), R2(), tmp_path / "w", pasta, "xxx")

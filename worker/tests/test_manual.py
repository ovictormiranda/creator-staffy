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
        self.inseridos, self.atualizados, self.publicados, self.sinais = [], [], [], []
        self.status_job = {}
        self.aceita = True

    def sinal(self, worker, versao):
        self.sinais.append((worker, len(self.inseridos)))

    def ler(self, tabela, params):
        if tabela == "jobs":
            jid = params["id"].removeprefix("eq.")
            return [{"id": jid, "status": self.status_job.get(jid, "processando")}]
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
        return len(videos) if self.aceita else 0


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


def test_da_sinal_de_vida_antes_do_job_e_durante_o_envio(tmp_path, pasta):
    """Sem sinal, o claim_job do worker devolve o job 'manual' para a fila e o worker tenta editar sem bruto."""
    b = Banco()
    publicar_pasta(b, R2(), tmp_path / "w", pasta, "smx5fyl8txsqd", sinal_s=0)
    assert b.sinais[0] == ("manual", 0)  # antes de criar o job
    assert len([s for s in b.sinais if s[1] == 1]) >= 2  # e enquanto sobe os arquivos


def test_job_que_saiu_de_processando_vira_um_job_novo(tmp_path, pasta):
    b, r2 = Banco(), R2()
    publicar_pasta(b, r2, tmp_path / "w", pasta, "smx5fyl8txsqd")
    b.status_job["job-1"] = "erro"  # o worker pegou o job e deu "precisa de ajuda"
    r = publicar_pasta(b, r2, tmp_path / "w", pasta, "smx5fyl8txsqd")
    assert r["job"] == "job-2" and len(r2.subidos) == 8
    assert ("jobs", {"id": "eq.job-1"}) in [(t, f) for t, f, _ in b.atualizados]
    velho = next(v for t, f, v in b.atualizados if t == "jobs")
    assert "deleted_at" in velho


def test_job_ja_pronto_nao_publica_de_novo(tmp_path, pasta):
    b, r2 = Banco(), R2()
    publicar_pasta(b, r2, tmp_path / "w", pasta, "smx5fyl8txsqd")
    b.status_job["job-1"] = "pronto"
    r = publicar_pasta(b, r2, tmp_path / "w", pasta, "smx5fyl8txsqd")
    assert r["job"] == "job-1" and len(b.inseridos) == 1 and len(b.publicados) == 1


def test_publicacao_recusada_nao_fica_calada(tmp_path, pasta):
    b = Banco()
    b.aceita = False
    with pytest.raises(ErroManual, match="não publicou"):
        publicar_pasta(b, R2(), tmp_path / "w", pasta, "smx5fyl8txsqd", descartar_anterior=True)
    assert b.atualizados == []  # não manda a edição anterior para a lixeira


def test_sessao_parada_antes_da_edicao_vai_para_gravado(tmp_path, pasta):
    """Sessão que nunca recebeu bruto pelo app (status bruto) abriria em "envie o bruto" em vez da revisão."""
    b = Banco()
    publicar_pasta(b, R2(), tmp_path / "w", pasta, "smx5fyl8txsqd")
    assert (
        "sessoes",
        {"id": f"eq.{SESSAO['id']}", "status": "in.(preparando,gravando,bruto)"},
        {"status": "gravado"},
    ) in b.atualizados


def test_rodar_de_novo_num_job_pronto_tambem_acerta_a_sessao(tmp_path, pasta):
    b = Banco()
    publicar_pasta(b, R2(), tmp_path / "w", pasta, "smx5fyl8txsqd")
    b.status_job["job-1"] = "pronto"
    b.atualizados.clear()
    publicar_pasta(b, R2(), tmp_path / "w", pasta, "smx5fyl8txsqd")
    assert [t for t, _, _ in b.atualizados] == ["sessoes"]


def test_nivel_e_obs_vao_no_pedido(tmp_path, pasta):
    """13: edição PRO MAX feita no Mac — o pedido leva o nível e a observação (que o app mostra no nome)."""
    b = Banco()
    publicar_pasta(b, R2(), tmp_path / "w", pasta, "smx5fyl8txsqd", nivel="pro_max", obs="PRO MAX pelo Mac")
    _, job = b.inseridos[0]
    assert job["nivel"] == "pro_max" and job["motivo"] == "PRO MAX pelo Mac"


def test_sem_nivel_e_obs_fica_como_antes(tmp_path, pasta):
    b = Banco()
    publicar_pasta(b, R2(), tmp_path / "w", pasta, "smx5fyl8txsqd")
    _, job = b.inseridos[0]
    assert job["nivel"] == "pro" and "motivo" not in job


def test_nivel_invalido(tmp_path, pasta):
    with pytest.raises(ErroManual):
        publicar_pasta(Banco(), R2(), tmp_path / "w", pasta, "smx5fyl8txsqd", nivel="ultra")

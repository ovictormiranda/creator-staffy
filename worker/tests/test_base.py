import json
from pathlib import Path

import httpx

from staffy_worker.banco import Banco
from staffy_worker.cli import conferir_ambiente
from staffy_worker.config import load_config
from staffy_worker.erros import ErroDefinitivo
from staffy_worker.laco import processar_um, rodar_laco
from staffy_worker.pasta import Pasta
from tests.test_config import COMPLETO


def test_claim_chama_a_rpc_com_a_chave_de_servico():
    visto = {}

    def h(req: httpx.Request):
        visto["url"] = str(req.url)
        visto["corpo"] = json.loads(req.content)
        visto["apikey"] = req.headers["apikey"]
        visto["auth"] = req.headers["authorization"]
        return httpx.Response(200, json=[{"id": "j1", "sessao_id": "s1"}])

    b = Banco("https://abc.supabase.co/", "srv", httpx.Client(transport=httpx.MockTransport(h)))
    assert b.claim("mac") == {"id": "j1", "sessao_id": "s1"}
    assert visto == {
        "url": "https://abc.supabase.co/rest/v1/rpc/claim_job",
        "corpo": {"p_worker": "mac"},
        "apikey": "srv",
        "auth": "Bearer srv",
    }


def test_chave_nova_sb_secret_vai_so_no_apikey():
    visto = {}

    def h(req: httpx.Request):
        visto.update(req.headers)
        return httpx.Response(200, json=[])

    Banco("https://x", "sb_secret_abc", httpx.Client(transport=httpx.MockTransport(h))).claim("mac")
    assert visto["apikey"] == "sb_secret_abc" and "authorization" not in visto


def test_chave_da_anthropic_do_worker_tem_nome_proprio():
    env = {k: v for k, v in COMPLETO.items() if k != "ANTHROPIC_API_KEY"}
    assert load_config({**env, "ANTHROPIC_API_KEY_WORKER_MAC": "w"}).anthropic_api_key == "w"


def test_claim_vazio_e_none():
    b = Banco("https://x", "k", httpx.Client(transport=httpx.MockTransport(lambda r: httpx.Response(200, json=[]))))
    assert b.claim("mac") is None


def test_pasta_retoma(tmp_path: Path):
    p = Pasta(tmp_path, "job1")
    assert not p.feito("transcrever")
    p.marcar("transcrever", {"blocos": 3})
    q = Pasta(tmp_path, "job1")
    assert q.feito("transcrever") and q.ler("transcrever") == {"blocos": 3}
    assert not q.feito("montar")


class BancoFalso:
    def __init__(self, jobs):
        self.jobs = list(jobs)
        self.falhas = []
        self.sinais = 0

    def claim(self, w):
        return self.jobs.pop(0) if self.jobs else None

    def sinal(self, w, v):
        self.sinais += 1

    def falhou(self, job_id, motivo, definitivo):
        self.falhas.append((job_id, motivo.split(":")[0], definitivo))


def test_falha_definitiva_e_comum():
    b = BancoFalso([])

    def defin(job):
        raise ErroDefinitivo("sem bruto")

    def comum(job):
        raise RuntimeError("rede")

    processar_um({"id": "a"}, b, defin)
    processar_um({"id": "b"}, b, comum)
    assert b.falhas == [("a", "sem bruto", True), ("b", "RuntimeError", False)]


def test_laco_dorme_sem_job_e_processa_com_job():
    cfg = load_config({**COMPLETO, "POLL_S": "7"})
    b = BancoFalso([{"id": "j1"}])
    feitos, sonos, voltas = [], [], iter([False, False, True])
    rodar_laco(cfg, b, lambda j: feitos.append(j["id"]), dormir=sonos.append, parar=lambda: next(voltas))
    assert feitos == ["j1"] and sonos == [7.0]
    assert b.sinais >= 1  # sinal de vida antes do primeiro claim


def test_check_config_aponta_ffmpeg_e_modelos(tmp_path: Path):
    cfg = load_config({**COMPLETO, "WHISPER_LARGE_DIR": str(tmp_path), "WHISPER_SMALL_DIR": str(tmp_path)})
    (tmp_path / "model.bin").write_text("x")
    assert conferir_ambiente(cfg, which=lambda p: None)[0].startswith("ffmpeg não encontrado")
    assert conferir_ambiente(cfg, which=lambda p: "/usr/bin/" + p) == []
    sem = load_config(COMPLETO)
    assert any("WHISPER_LARGE_DIR" in x for x in conferir_ambiente(sem, which=lambda p: "/x"))


def test_nomes_do_credentials_env_por_ambiente():
    env = {
        "SUPABASE_STAGING_URL": "https://stg", "SUPABASE_PROD_URL": "https://prod",
        "SUPABASE_SERVICE_ROLE_KEY": "sb_secret_stg", "SUPABASE_PROD_SECRET_KEY_WORKER_MAC": "sb_secret_prod",
        "R2_ACCOUNT_ID": "conta", "R2_ACCESS_KEY_ID": "app", "R2_SECRET_ACCESS_KEY": "app",
        "R2_ACCESS_KEY_ID_WORKER_MAC": "w", "R2_SECRET_ACCESS_KEY_WORKER_MAC": "ws",
        "R2_STAGING_BUCKET": "creatorstaffy-staging", "R2_PROD_BUCKET": "creatorstaffy-prod", "R2_BUCKET": "outro",
        "ANTHROPIC_API_KEY_WORKER_MAC": "a", "WHISPER_LARGE_DIR": "/l", "WHISPER_SMALL_DIR": "/s", "WORK_DIR": "/w",
    }  # fmt: skip
    c = load_config(env)
    assert (c.supabase_url, c.supabase_service_role_key, c.r2_access_key_id, c.r2_bucket) == (
        "https://stg",
        "sb_secret_stg",
        "w",
        "creatorstaffy-staging",
    )
    p = load_config({**env, "WORKER_AMBIENTE": "prod"})
    assert (p.supabase_url, p.supabase_service_role_key, p.r2_bucket) == (
        "https://prod",
        "sb_secret_prod",
        "creatorstaffy-prod",
    )

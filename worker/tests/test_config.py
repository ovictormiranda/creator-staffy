from pathlib import Path

import pytest

from staffy_worker.config import REQUIRED_VARS, ConfigError, WorkerConfig, load_config

COMPLETO = {
    "SUPABASE_URL": "https://abc.supabase.co",
    "SUPABASE_SERVICE_ROLE_KEY": "srv",
    "R2_ACCOUNT_ID": "conta",
    "R2_ACCESS_KEY_ID": "acesso",
    "R2_SECRET_ACCESS_KEY": "segredo",
    "R2_BUCKET": "bucket",
    "ANTHROPIC_API_KEY": "anthropic",
    "WHISPER_LARGE_DIR": "/modelos/large",
    "WHISPER_SMALL_DIR": "/modelos/small",
    "WORK_DIR": "/tmp/staffy",
}


def test_load_config_lista_tudo_que_falta():
    with pytest.raises(ConfigError) as erro:
        load_config({})
    assert "SUPABASE_URL" in erro.value.missing
    assert "ANTHROPIC_API_KEY" in erro.value.missing
    assert sorted(erro.value.missing) == sorted(REQUIRED_VARS)


def test_load_config_trata_vazio_como_ausente():
    with pytest.raises(ConfigError) as erro:
        load_config({**COMPLETO, "R2_BUCKET": ""})
    assert erro.value.missing == ["R2_BUCKET"]


def test_load_config_ok():
    config = load_config(COMPLETO)
    assert isinstance(config, WorkerConfig)
    assert config.work_dir == Path("/tmp/staffy")
    assert config.anthropic_api_key == "anthropic"


def test_repr_nao_mostra_segredos():
    texto = repr(load_config(COMPLETO))
    for segredo in ("srv", "acesso", "segredo", "anthropic"):
        assert f"'{segredo}'" not in texto
    assert "https://abc.supabase.co" in texto


def test_config_do_08c_padroes_e_env():
    c = load_config(COMPLETO)
    assert (c.modelo_revisor, c.modelo_agente) == ("claude-sonnet-5-5", "claude-sonnet-5-5")
    assert (c.teto_promax_usd, c.teto_promax_min, c.teto_promax_turnos, c.limite_ia_mes_usd) == (5.0, 120, 400, 55.0)
    c = load_config({**COMPLETO, "ANTHROPIC_MODEL_REVISOR": "r", "ANTHROPIC_MODEL_AGENTE": "a", "TETO_PROMAX_USD": "3.5",
                     "TETO_PROMAX_MIN": "90", "TETO_PROMAX_TURNOS": "200", "LIMITE_IA_MES_USD": "40"})  # fmt: skip
    assert (c.modelo_revisor, c.modelo_agente, c.teto_promax_usd, c.teto_promax_min, c.teto_promax_turnos, c.limite_ia_mes_usd) == (
        "r", "a", 3.5, 90, 200, 40.0)  # fmt: skip

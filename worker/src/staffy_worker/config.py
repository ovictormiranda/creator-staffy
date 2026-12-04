"""Configuração do worker, lida das variáveis de ambiente."""

import os
import socket
from collections.abc import Mapping
from dataclasses import dataclass, field
from pathlib import Path

REQUIRED_VARS = [
    "SUPABASE_URL",
    "SUPABASE_SERVICE_ROLE_KEY",
    "R2_ACCOUNT_ID",
    "R2_ACCESS_KEY_ID",
    "R2_SECRET_ACCESS_KEY",
    "R2_BUCKET",
    "ANTHROPIC_API_KEY",
    "WHISPER_LARGE_DIR",
    "WHISPER_SMALL_DIR",
    "WORK_DIR",
]


class ConfigError(Exception):
    def __init__(self, missing: list[str]):
        self.missing = missing
        super().__init__("Faltam variáveis: " + ", ".join(missing))


@dataclass(frozen=True)
class WorkerConfig:
    supabase_url: str
    supabase_service_role_key: str = field(repr=False)
    r2_account_id: str
    r2_access_key_id: str = field(repr=False)
    r2_secret_access_key: str = field(repr=False)
    r2_bucket: str
    anthropic_api_key: str = field(repr=False)
    whisper_large_dir: Path
    whisper_small_dir: Path
    work_dir: Path
    worker_id: str = "mac"
    poll_s: float = 15.0
    modelo: str = "claude-haiku-5-5"
    modelo_imagem: str = "claude-sonnet-5-5"
    ffmpeg: str = "ffmpeg"
    ffprobe: str = "ffprobe"
    paralelo: int = 4
    # 08c
    modelo_revisor: str = "claude-sonnet-5-5"
    modelo_agente: str = "claude-sonnet-5-5"
    teto_promax_usd: float = 5.0
    teto_promax_min: int = 120
    teto_promax_turnos: int = 400
    limite_ia_mes_usd: float = 55.0


def _nomes(nome: str, amb: str) -> list[str]:
    """Nomes aceitos para cada variável, do mais específico ao genérico. O credentials.env do Victor guarda os
    dois ambientes lado a lado (SUPABASE_STAGING_URL, R2_PROD_BUCKET…) e chaves só do worker (…_WORKER_MAC);
    WORKER_AMBIENTE (staging | prod) escolhe o ambiente."""
    A = amb.upper()
    return {
        "SUPABASE_URL": ["SUPABASE_URL_WORKER_MAC", f"SUPABASE_{A}_URL", "SUPABASE_URL"],
        "SUPABASE_SERVICE_ROLE_KEY": [
            f"SUPABASE_{A}_SECRET_KEY_WORKER_MAC",
            "SUPABASE_SECRET_KEY_WORKER_MAC",
            "SUPABASE_SERVICE_ROLE_KEY",
        ],
        "R2_ACCESS_KEY_ID": [f"R2_{A}_ACCESS_KEY_ID_WORKER_MAC", "R2_ACCESS_KEY_ID_WORKER_MAC", "R2_ACCESS_KEY_ID"],
        "R2_SECRET_ACCESS_KEY": [
            f"R2_{A}_SECRET_ACCESS_KEY_WORKER_MAC",
            "R2_SECRET_ACCESS_KEY_WORKER_MAC",
            "R2_SECRET_ACCESS_KEY",
        ],
        "R2_BUCKET": ["R2_BUCKET_WORKER_MAC", f"R2_{A}_BUCKET", "R2_BUCKET"],
        "ANTHROPIC_API_KEY": ["ANTHROPIC_API_KEY_WORKER_MAC", "ANTHROPIC_API_KEY"],
    }.get(nome, [nome])


def resolver(env: Mapping[str, str]) -> tuple[dict[str, str], dict[str, str]]:
    """(valores, de onde veio cada um) — check-config mostra os nomes usados, nunca os valores."""
    amb = (env.get("WORKER_AMBIENTE") or "staging").lower()
    valores, origem = dict(env), {}
    for nome in REQUIRED_VARS:
        for n in _nomes(nome, amb):
            if env.get(n):
                valores[nome], origem[nome] = env[n], n
                break
    return valores, origem


def load_config(env: Mapping[str, str] = os.environ) -> WorkerConfig:
    if (env.get("WORKER_AMBIENTE") or "staging").lower() not in ("staging", "prod"):
        raise ConfigError(["WORKER_AMBIENTE (staging ou prod)"])
    env, _ = resolver(env)
    missing = [nome for nome in REQUIRED_VARS if not env.get(nome)]
    if missing:
        raise ConfigError(missing)
    return WorkerConfig(
        supabase_url=env["SUPABASE_URL"],
        supabase_service_role_key=env["SUPABASE_SERVICE_ROLE_KEY"],
        r2_account_id=env["R2_ACCOUNT_ID"],
        r2_access_key_id=env["R2_ACCESS_KEY_ID"],
        r2_secret_access_key=env["R2_SECRET_ACCESS_KEY"],
        r2_bucket=env["R2_BUCKET"],
        anthropic_api_key=env["ANTHROPIC_API_KEY"],
        whisper_large_dir=Path(env["WHISPER_LARGE_DIR"]),
        whisper_small_dir=Path(env["WHISPER_SMALL_DIR"]),
        work_dir=Path(env["WORK_DIR"]),
        worker_id=env.get("WORKER_ID") or socket.gethostname(),
        poll_s=float(env.get("POLL_S") or 15),
        modelo=env.get("ANTHROPIC_MODEL") or "claude-haiku-5-5",
        modelo_imagem=env.get("ANTHROPIC_MODEL_IMAGEM") or "claude-sonnet-5-5",
        ffmpeg=env.get("FFMPEG") or "ffmpeg",
        ffprobe=env.get("FFPROBE") or "ffprobe",
        paralelo=int(env.get("PARALELO") or max(1, (os.cpu_count() or 2) // 2)),
        modelo_revisor=env.get("ANTHROPIC_MODEL_REVISOR") or "claude-sonnet-5-5",
        modelo_agente=env.get("ANTHROPIC_MODEL_AGENTE") or "claude-sonnet-5-5",
        teto_promax_usd=float(env.get("TETO_PROMAX_USD") or 5),
        teto_promax_min=int(env.get("TETO_PROMAX_MIN") or 120),
        teto_promax_turnos=int(env.get("TETO_PROMAX_TURNOS") or 400),
        limite_ia_mes_usd=float(env.get("LIMITE_IA_MES_USD") or 55),
    )

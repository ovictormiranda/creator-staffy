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


def load_config(env: Mapping[str, str] = os.environ) -> WorkerConfig:
    # a chave da Anthropic só do worker pode ter nome próprio no credentials.env (separada da do app)
    if env.get("ANTHROPIC_API_KEY_WORKER_MAC"):
        env = {**env, "ANTHROPIC_API_KEY": env["ANTHROPIC_API_KEY_WORKER_MAC"]}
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
    )

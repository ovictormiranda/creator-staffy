"""Linha de comando do worker: staffy-worker <comando>."""

import argparse
import shutil
import subprocess
import sys
from importlib.metadata import version

from staffy_worker.config import ConfigError, WorkerConfig, load_config


def conferir_ambiente(cfg: WorkerConfig, which=shutil.which) -> list[str]:
    """Problemas que impedem o worker de rodar no Mac (além das variáveis)."""
    problemas = []
    for nome, prog in (("ffmpeg", cfg.ffmpeg), ("ffprobe", cfg.ffprobe)):
        if not which(prog):
            problemas.append(f"{nome} não encontrado ({prog}). Instale com: brew install ffmpeg")
    for nome, pasta in (("WHISPER_LARGE_DIR", cfg.whisper_large_dir), ("WHISPER_SMALL_DIR", cfg.whisper_small_dir)):
        if not (pasta / "model.bin").exists():
            problemas.append(f"{nome}: não achei o modelo em {pasta}")
    return problemas


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="staffy-worker")
    sub = parser.add_subparsers(dest="comando", required=True)
    sub.add_parser("version", help="mostra a versão")
    sub.add_parser("check-config", help="confere as variáveis, o ffmpeg e os modelos")
    sub.add_parser("rodar", help="fica consultando a fila (launchd)")
    p = sub.add_parser("processar", help="processa um job agora (teste)")
    p.add_argument("job_id")
    r = sub.add_parser("referencia", help="roda o pipeline num bruto de referência, sem banco nem R2")
    r.add_argument("slug")
    r.add_argument("--sem-ia", action="store_true", help="não chama o Claude (folha ok, textos de exemplo)")
    args = parser.parse_args(argv)

    if args.comando == "version":
        print(version("staffy-worker"))
        return 0
    try:
        cfg = load_config()
    except ConfigError as erro:
        print(str(erro), file=sys.stderr)
        return 2
    if args.comando == "check-config":
        problemas = conferir_ambiente(cfg)
        if problemas:
            print("\n".join(problemas), file=sys.stderr)
            return 3
        import os

        from staffy_worker.config import resolver

        v = subprocess.run([cfg.ffmpeg, "-version"], capture_output=True, text=True).stdout.splitlines()[:1]
        amb = (os.environ.get("WORKER_AMBIENTE") or "staging").lower()
        _, origem = resolver(os.environ)
        print(f"Configuração ok. Ambiente: {amb} · Supabase {cfg.supabase_url} · bucket {cfg.r2_bucket}", *v)
        print("Variáveis usadas: " + ", ".join(f"{k} ← {n}" for k, n in origem.items() if k != n))
        return 0
    from staffy_worker.app import comando  # carrega whisper, R2 etc. só quando precisa

    return comando(args, cfg)


if __name__ == "__main__":
    sys.exit(main())

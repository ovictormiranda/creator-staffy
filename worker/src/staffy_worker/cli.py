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


def conferir_conexoes(cfg: WorkerConfig) -> int:
    """Uma leitura no Supabase (fila) e uma no bucket: chave errada aparece aqui, não no primeiro pedido."""
    from staffy_worker.banco import Banco
    from staffy_worker.r2 import R2

    erros = 0
    try:
        Banco(cfg.supabase_url, cfg.supabase_service_role_key).rpc("worker_vivo", {})
        print("Supabase: ok (fila do worker acessível)")
    except Exception as e:
        erros += 1
        print(f"Supabase: falhou ({getattr(getattr(e, 'response', None), 'status_code', type(e).__name__)}). "
              "Confira a secret key e se a migração do 08a foi aplicada (db push).", file=sys.stderr)  # fmt: skip
    try:
        r2 = R2(cfg.r2_account_id, cfg.r2_access_key_id, cfg.r2_secret_access_key, cfg.r2_bucket)
        r2.s3.list_objects_v2(Bucket=cfg.r2_bucket, MaxKeys=1)
        print(f"R2: ok (bucket {cfg.r2_bucket})")
    except Exception as e:
        erros += 1
        print(f"R2: falhou ({type(e).__name__}). Confira o token (Object Read & Write neste bucket).", file=sys.stderr)
    return 4 if erros else 0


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
    r.add_argument("--nivel", choices=["pro", "pro_max"], default="pro", help="08c: Edição PRO ou PRO MAX")
    m = sub.add_parser("publicar-pasta", help="publica como edição nova da sessão os vídeos editados fora do worker")
    m.add_argument("pasta", help="pasta com os .mp4, capas/ e o import_*.json (ou posts.json) do protótipo")
    m.add_argument("--sessao", required=True, help="id da sessão no app ou o id do protótipo (ex.: smx5fyl8txsqd)")
    m.add_argument(
        "--descartar-anterior", action="store_true", help="manda os vídeos das outras edições para a lixeira"
    )
    m.add_argument("--nivel", choices=["pro", "pro_max"], default="pro", help="nível da edição (o app mostra PRO MAX)")
    m.add_argument("--obs", help='observação que aparece no nome da edição no app (ex.: "PRO MAX pelo Mac")')
    f = sub.add_parser("ferramenta", help="ferramentas do agente PRO MAX (presas à pasta do pedido)")
    f.add_argument("resto", nargs=argparse.REMAINDER)
    args = parser.parse_args(argv)
    if args.comando == "ferramenta":  # sem config: para testar uma ferramenta à mão (o agente as chama em processo)
        from staffy_worker.promax.ferramentas import main as ferramenta

        return ferramenta(args.resto)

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
        return conferir_conexoes(cfg)
        return 0
    from staffy_worker.app import comando  # carrega whisper, R2 etc. só quando precisa

    return comando(args, cfg)


if __name__ == "__main__":
    sys.exit(main())

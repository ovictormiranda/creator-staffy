"""Monta as dependências reais (Supabase, R2, Claude, Whisper) e roda os comandos rodar/processar/referencia."""

import functools
import os
from pathlib import Path

from staffy_worker import conferir, midia
from staffy_worker.banco import Banco
from staffy_worker.config import WorkerConfig
from staffy_worker.ia import IA
from staffy_worker.job import Deps, processar_job
from staffy_worker.laco import processar_um, rodar_laco
from staffy_worker.r2 import R2


@functools.cache
def _whisper(pasta: str):
    from faster_whisper import WhisperModel

    return WhisperModel(pasta, device="cpu", compute_type="int8", cpu_threads=os.cpu_count() or 4)


def deps_reais(cfg: WorkerConfig, banco: Banco) -> Deps:
    import anthropic

    midia.FFMPEG, midia.FFPROBE = cfg.ffmpeg, cfg.ffprobe
    r2 = R2(cfg.r2_account_id, cfg.r2_access_key_id, cfg.r2_secret_access_key, cfg.r2_bucket)
    ia = IA(
        anthropic.Anthropic(api_key=cfg.anthropic_api_key, max_retries=4, timeout=120), cfg.modelo, cfg.modelo_imagem
    )

    def ver(trecho: Path, esperado: str):
        return conferir.checar_palavras(trecho, esperado, _whisper(str(cfg.whisper_small_dir)), trecho.parent)

    revisor = IA(ia.cliente, cfg.modelo_revisor, cfg.modelo_revisor)
    return Deps(banco=banco, r2=r2, ia=ia, whisper=lambda: _whisper(str(cfg.whisper_large_dir)), ver=ver,
                work_dir=cfg.work_dir, paralelo=cfg.paralelo, ia_revisor=revisor, cfg=cfg)  # fmt: skip


def acordado(fazer):
    """Mantém o Mac acordado só enquanto processa um job (caffeinate preso a este processo)."""
    import subprocess
    import sys

    def f(job):
        c = (
            subprocess.Popen(["/usr/bin/caffeinate", "-i", "-w", str(os.getpid())])
            if sys.platform == "darwin"
            else None
        )
        try:
            return fazer(job)
        finally:
            if c:
                c.terminate()

    return f


def comando(args, cfg: WorkerConfig) -> int:
    banco = Banco(cfg.supabase_url, cfg.supabase_service_role_key)
    if args.comando == "rodar":
        rodar_laco(cfg, banco, acordado(lambda job: processar_job(job, deps_reais(cfg, banco))))
        return 0
    if args.comando == "processar":
        job = banco.ler("jobs", {"id": f"eq.{args.job_id}", "select": "*"})
        if not job:
            print("job não encontrado")
            return 1
        processar_um(job[0], banco, lambda j: processar_job(j, deps_reais(cfg, banco)))
        return 0
    if args.comando == "referencia":
        from staffy_worker.referencia import rodar_referencia

        return rodar_referencia(args.slug, cfg, deps_reais(cfg, banco), sem_ia=args.sem_ia, nivel=args.nivel)
    if args.comando == "publicar-pasta":
        from pathlib import Path

        from staffy_worker.manual import ErroManual, publicar_pasta

        r2 = R2(cfg.r2_account_id, cfg.r2_access_key_id, cfg.r2_secret_access_key, cfg.r2_bucket)
        try:
            r = publicar_pasta(
                banco,
                r2,
                cfg.work_dir,
                Path(args.pasta),
                args.sessao,
                args.descartar_anterior,
                nivel=args.nivel,
                obs=args.obs,
            )
        except ErroManual as e:
            print(f"não publiquei: {e}")
            return 1
        print(f"publicado: {r['videos']} vídeos na sessão {r['sessao']} (edição {r['job']})")
        print(f"{r['descartados']} vídeos da edição anterior foram para a lixeira")
        return 0
    return 2

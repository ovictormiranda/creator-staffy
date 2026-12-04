"""Laço do worker: sinal de vida a cada minuto, pega um job da fila e processa; erro vira falha registrada."""

import threading
import time
import traceback
from collections.abc import Callable
from importlib.metadata import version

from staffy_worker.erros import ErroDefinitivo

SINAL_S = 60


def _versao() -> str:
    try:
        return version("staffy-worker")
    except Exception:
        return "dev"


def rodar_laco(cfg, banco, processar: Callable[[dict], None], dormir=time.sleep, parar=lambda: False) -> None:
    fim = threading.Event()

    def sinal():
        while not fim.is_set():
            try:
                banco.sinal(cfg.worker_id, _versao())
            except Exception:
                pass
            fim.wait(SINAL_S)

    print(f"worker {cfg.worker_id} ligado (versão {_versao()})", flush=True)
    banco.sinal(cfg.worker_id, _versao())  # antes do 1º claim: senão o próprio job parado volta para a fila
    threading.Thread(target=sinal, daemon=True).start()
    try:
        while not parar():
            job = banco.claim(cfg.worker_id)
            if not job:
                dormir(cfg.poll_s)
                continue
            processar_um(job, banco, processar)
            _avisar_gasto(cfg, banco)
    finally:
        fim.set()


def _avisar_gasto(cfg, banco) -> None:
    from datetime import UTC, datetime

    from staffy_worker.gasto import avisar_gasto

    try:
        if aviso := avisar_gasto(banco, getattr(cfg, "limite_ia_mes_usd", 55.0), datetime.now(UTC)):
            print(f"ATENÇÃO: {aviso}", flush=True)
    except Exception:
        pass  # aviso é informação: não para o worker


def processar_um(job: dict, banco, processar: Callable[[dict], None]) -> None:
    print(f"job {job['id']}: começou (tentativa {job.get('tentativas')})", flush=True)
    try:
        processar(job)
        print(f"job {job['id']}: terminou", flush=True)
    except ErroDefinitivo as e:
        print(f"job {job['id']}: precisa de ajuda: {e}", flush=True)
        banco.falhou(job["id"], str(e), True)
    except Exception as e:
        print(f"job {job['id']}: falhou ({type(e).__name__}: {e})", flush=True)
        banco.falhou(job["id"], f"{type(e).__name__}: {e}\n{traceback.format_exc(limit=3)}", False)

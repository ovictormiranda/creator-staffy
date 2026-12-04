"""08c — PRO MAX no pedido: monta a pasta do agente, roda o agente, confere o que ele entregou e devolve o que o
`publicar` de sempre precisa. As conferências são as do worker; o agente não publica nada."""

import json
import os
import shutil
from pathlib import Path

from staffy_worker import conferir as cf
from staffy_worker import decisoes
from staffy_worker.erros import ErroIA
from staffy_worker.promax.agente import rodar_agente
from staffy_worker.promax.ferramentas import _dims
from staffy_worker.textos import contexto_dos_textos, escrever_textos
from staffy_worker.transcrever import salvar

DUR_MIN, DUR_MAX = 10.0, 120.0


def pasta_do_agente(work_dir: Path, job_id: str) -> Path:
    """Fora das pastas de rodada (`<job>-<n>`): o "Tentar de novo" (08b) não apaga o que o agente já entregou."""
    return Path(work_dir) / "_agente" / job_id


def _ligar(origem: Path, destino: Path) -> None:
    if destino.exists():
        return
    destino.parent.mkdir(parents=True, exist_ok=True)
    try:
        os.link(origem, destino)  # mesmo disco: sem copiar gigas
    except OSError:
        shutil.copy2(origem, destino)


def _montar_pasta(pa: Path, brutos: list[dict], palavras: dict, origens: dict) -> None:
    for b in brutos:
        o = Path(origens[b["id"]])
        _ligar(o, pa / "brutos" / f"{b['id']}{o.suffix}")
        wav = o.parent.parent / "transcricao" / f"{b['id']}.wav"
        if wav.exists():
            _ligar(wav, pa / "transcricao" / f"{b['id']}.wav")
        (pa / "transcricao").mkdir(parents=True, exist_ok=True)
        salvar(palavras.get(b["id"], []), pa / "transcricao" / f"{b['id']}.json")


def _slot(v) -> dict | None:
    if isinstance(v, dict) and isinstance(v.get("hist"), list):
        return v
    if isinstance(v, str) and v.strip():
        return {"hist": [v.strip()], "i": 0, "alts": []}
    return None


def ler_entrega(pa: Path) -> tuple[list[dict], list[dict], str | None]:
    """(vídeos com arquivo, barrados sem arquivo {n, motivo}, problema geral). JSON quebrado = nenhum vídeo."""
    e = pa / "entrega"
    try:
        posts = json.loads((e / "import.json").read_text())
        if not isinstance(posts, list):
            raise ValueError
    except (OSError, ValueError):
        return [], [], "entrega ilegível"
    videos, barrados, vistos = [], [], set()
    for k, p in enumerate(posts, 1):
        if not isinstance(p, dict):
            continue
        n = p.get("n") if isinstance(p.get("n"), int) and p.get("n") not in vistos else k
        vistos.add(n)
        arq = str(p.get("arquivo") or "")
        final = (e / f"{arq}.mp4").resolve()
        if not arq or e.resolve() not in final.parents or not final.exists():
            barrados.append({"n": n, "motivo": f"arquivo {arq or '?'} não entregue"})
            continue
        textos = {c: s for c in ("headline", "legenda", "hashtags") if (s := _slot(p.get(c)))}
        videos.append({"n": n, "final": str(final), "capa": str(e / "capas" / f"{arq}.jpg"), "nome": p.get("nome"),
                       "fala": str(p.get("fala") or ""), "textos": textos})  # fmt: skip
    return videos, barrados, None


def conferir_entrega(videos: list[dict], dc: Path, deps) -> list[dict]:
    dc.mkdir(parents=True, exist_ok=True)
    out = []
    for v in videos:
        f = Path(v["final"])
        if not Path(v["capa"]).exists():
            Path(v["capa"]).parent.mkdir(parents=True, exist_ok=True)
            cf.capa(f, Path(v["capa"]))
        try:
            w, h, dur = _dims(f)
        except Exception:
            out.append({**v, "ok": False, "motivo": "vídeo ilegível", "duracao_s": 0.0})
            continue
        motivo = None if (w, h) == (1080, 1920) else f"fora de 1080x1920 ({w}x{h})"
        motivo = motivo or (None if DUR_MIN <= dur <= DUR_MAX else f"duração fora de 10–120 s ({dur:.1f} s)")
        motivo = motivo or cf.checar_sync(f) or cf.checar_amostras(f)
        if not motivo:
            try:
                ok, problema = decisoes.revisar_folha(deps.ia, cf.folha_de_contato(f, dc / f"{f.stem}.folha.jpg"))
                motivo = None if ok else f"revisão da imagem: {problema or 'problema'}"
            except ErroIA:
                motivo = "revisão automática indisponível"
        out.append({**v, "ok": motivo is None, "motivo": motivo, "duracao_s": round(dur, 2)})
    return out


def fluxo_promax(job, sessao, cfg_sessao, brutos, palavras, origens, deps, prog) -> tuple[str, list[dict], dict]:
    pa = pasta_do_agente(deps.work_dir, job["id"])
    pa.mkdir(parents=True, exist_ok=True)
    _montar_pasta(pa, brutos, palavras, origens)
    nvid = int(cfg_sessao.get("nvid") or 30)
    textos_ctx = contexto_dos_textos(deps.banco, sessao, cfg_sessao, job["creator_id"])
    ctx = {"nvid": nvid, "modo": cfg_sessao.get("modo") or "aleatorio", "corpo": cfg_sessao.get("corpo") or "12",
           "cen": int(cfg_sessao.get("cen") or 1), "roteiro": sessao.get("roteiro"),
           "brutos": [b["id"] for b in brutos], **textos_ctx}  # fmt: skip
    prog.etapa("agente")
    r = rodar_agente(pa, ctx, deps.cfg, prog.avanco)
    videos, sem_arquivo, problema = ler_entrega(pa)
    prog.etapa("conferir")
    conferidos = conferir_entrega(videos, pa / "conferir", deps)
    prog.etapa("textos")
    faltam = [{"n": v["n"], "fala": v["fala"]} for v in conferidos if not v["textos"]]
    if faltam:
        escritos = escrever_textos(deps.ia, textos_ctx, faltam, [])
        conferidos = [{**v, "textos": v["textos"] or escritos.get(v["n"], {})} for v in conferidos]
    conferidos = [
        {**v, "ok": False, "motivo": "textos indisponíveis"} if v["ok"] and not v["textos"] else v for v in conferidos
    ]
    resultados = [cf.Resultado(v["n"], v["ok"], v["motivo"]) for v in conferidos]
    resultados += [cf.Resultado(b["n"], False, b["motivo"]) for b in sem_arquivo]
    bons = [v for v in conferidos if v["ok"]]
    if problema or r.parou:
        status = "precisa_ajuda"
        motivo = problema or f"PRO MAX parou ({r.parou}) com {len(bons)} de {nvid} vídeos"
    else:
        status = cf.decidir_saida(resultados, nvid)
        motivo = None if status == "pronto" else f"só {len(bons)} de {nvid} vídeos passaram nas conferências"
    saida = [{"n": v["n"], "final": v["final"], "capa": v["capa"], "nome": v["nome"], "fala": v["fala"],
              "duracao_s": v["duracao_s"], "textos": v["textos"], "status": "pendente" if v["ok"] else "barrado",
              "motivo": None if v["ok"] else v["motivo"]} for v in conferidos]  # fmt: skip
    resumo = {"videos": len(bons), "pedidos": nvid, "nivel": "pro_max",
              "barrados": [{"n": v["n"], "motivo": v["motivo"]} for v in conferidos if not v["ok"]] + sem_arquivo,
              "custo_ia_usd": round(getattr(deps.ia, "custo_usd", 0.0) + r.custo_usd, 4), "motivo": motivo,
              "agente": {"parou": r.parou, "custo_usd": r.custo_usd, "entregues": r.entregues}}  # fmt: skip
    return status, saida, resumo


def guardar_agente(work_dir: Path, job_id: str, status: str) -> None:
    """Depois de publicar: pronto → guarda o import.json e o log do agente em _planos e apaga a pasta dele;
    precisa de ajuda → a pasta fica para o "Tentar de novo" continuar de onde parou."""
    if status != "pronto":
        return
    pa = pasta_do_agente(work_dir, job_id)
    destino = Path(work_dir) / "_planos" / f"{job_id}-agente"
    destino.mkdir(parents=True, exist_ok=True)
    for nome in ("entrega/import.json", "log.jsonl", "status.json"):
        if (pa / nome).exists():
            shutil.copy2(pa / nome, destino / nome.replace("/", "-"))
    shutil.rmtree(pa, ignore_errors=True)

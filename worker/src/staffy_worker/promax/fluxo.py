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
    """Hard link (mesmo disco: sem copiar gigas) e só leitura: o bruto é o mesmo arquivo da pasta do job."""
    if not destino.exists():
        destino.parent.mkdir(parents=True, exist_ok=True)
        try:
            os.link(origem, destino)
        except OSError:
            shutil.copy2(origem, destino)
    os.chmod(destino, 0o444)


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
    """(vídeos com arquivo, barrados sem arquivo {n, motivo}, problema geral). Sem import.json = nada entregue;
    import.json ilegível = cada mp4 entregue vai barrado (não se perde) e o pedido precisa de ajuda."""
    e = pa / "entrega"
    if not (e / "import.json").exists():
        # o agente caiu antes de escrever a lista (Devocional, 05/12): os mp4 prontos seguem para as conferências e
        # o worker escreve os textos — não se perde o que ele já editou
        soltos = [{"n": k, "final": str(f), "capa": str(e / "capas" / f"{f.stem}.jpg"), "nome": f.stem, "fala": "",
                   "textos": {}} for k, f in enumerate(sorted(e.glob("*.mp4")), 1)]  # fmt: skip
        return soltos, [], None
    try:
        posts = json.loads((e / "import.json").read_text())
        if not isinstance(posts, list):
            raise ValueError
    except (OSError, ValueError):
        mp4s = sorted(e.glob("*.mp4"))
        soltos = [{"n": k, "final": str(f), "capa": str(e / "capas" / f"{f.stem}.jpg"), "nome": f.stem, "fala": "",
                   "textos": {}, "barrar": "import.json ilegível"} for k, f in enumerate(mp4s, 1)]  # fmt: skip
        return soltos, [], "import.json ilegível"
    videos, barrados = [], []
    usados = {p.get("n") for p in posts if isinstance(p, dict) and isinstance(p.get("n"), int)}
    livre = iter(k for k in range(1, 10_000) if k not in usados)
    vistos: set[int] = set()
    for p in posts:
        if not isinstance(p, dict):
            barrados.append({"n": next(livre), "motivo": "item do import.json não é um vídeo"})
            continue
        n = p["n"] if isinstance(p.get("n"), int) and p["n"] not in vistos else next(livre)
        vistos.add(n)
        arq = str(p.get("arquivo") or "").removesuffix(".mp4")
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
        try:
            w, h, dur = _dims(f)
            if not Path(v["capa"]).exists():
                Path(v["capa"]).parent.mkdir(parents=True, exist_ok=True)
                cf.capa(f, Path(v["capa"]))
        except Exception:
            out.append({**v, "ok": False, "motivo": "vídeo ilegível", "duracao_s": 0.0})
            continue
        if v.get("barrar"):
            out.append({**v, "ok": False, "motivo": v["barrar"], "duracao_s": round(dur, 2)})
            continue
        motivo = None if (w, h) == (1080, 1920) else f"fora de 1080x1920 ({w}x{h})"
        motivo = motivo or (None if DUR_MIN <= dur <= DUR_MAX else f"duração fora de 10–120 s ({dur:.1f} s)")
        motivo = motivo or cf.checar_sync(f) or cf.checar_amostras(f, tolerancia_s=0.15)  # vídeo inteiro: como o sync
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
        motivo = f"PRO MAX parou ({r.parou}) com {len(bons)} de {nvid} vídeos" if r.parou else problema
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

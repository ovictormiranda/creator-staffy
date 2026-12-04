"""Publicar à mão uma edição feita fora do worker (ex.: rodada no protótipo) como uma edição nova da sessão.
Usa o mesmo caminho do worker: sobe finais e capas no R2 e publica tudo de uma vez (`publicar_videos`), com o aviso
"Seus vídeos estão prontos" para ela. Rodar de novo não duplica: o job e os ids ficam guardados na pasta de trabalho."""

import json
import re
from datetime import UTC, datetime
from pathlib import Path

from staffy_worker.pasta import Pasta
from staffy_worker.publicar import publicar

UUID = re.compile(r"^[0-9a-f-]{36}$", re.I)


class ErroManual(Exception):
    pass


def _posts(pasta: Path) -> list[dict]:
    """O `import_*.json` que o protótipo gera (senão `posts.json`): n, arquivo, nome, duracao_s, fala e os 3 textos."""
    cands = sorted(pasta.glob("import_*.json")) or [pasta / "posts.json"]
    if not cands[0].exists():
        raise ErroManual(f"não achei import_*.json nem posts.json em {pasta}")
    return sorted(json.loads(cands[0].read_text()), key=lambda x: int(x["n"]))


def _sessao(banco, ref: str) -> dict:
    filtro = {"id": f"eq.{ref}"} if UUID.match(ref) else {"legado_id": f"eq.{ref}"}
    r = banco.ler("sessoes", {**filtro, "select": "id,creator_id,status,legado_id", "deleted_at": "is.null"})
    if not r:
        raise ErroManual(f"não achei a sessão {ref}")
    return r[0]


def publicar_pasta(banco, r2, work_dir: Path, pasta: Path, sessao_ref: str, descartar_anterior: bool = False) -> dict:
    pasta = Path(pasta)
    posts = _posts(pasta)
    videos = []
    for p in posts:
        final, capa = pasta / f"{p['arquivo']}.mp4", pasta / "capas" / f"{p['arquivo']}.jpg"
        for arq in (final, capa):
            if not arq.exists():
                raise ErroManual(f"falta o arquivo {arq.name}")
        textos = {c: p[c] for c in ("headline", "legenda", "hashtags") if isinstance(p.get(c), dict)}
        videos.append({"n": int(p["n"]), "final": final, "capa": capa, "nome": p.get("nome"), "fala": p.get("fala"),
                       "duracao_s": p.get("duracao_s"), "textos": textos,
                       "status": "pendente", "motivo": None})  # fmt: skip
    sessao = _sessao(banco, sessao_ref)
    trabalho = Pasta(Path(work_dir), f"manual-{sessao['id']}")
    if trabalho.feito("job"):
        job_id = trabalho.ler("job")
    else:
        agora = datetime.now(UTC).isoformat()
        linha = {"creator_id": sessao["creator_id"], "sessao_id": sessao["id"], "status": "processando",
                 "worker": "manual", "etapa": "publicar", "iniciado_em": agora, "tentativas": 1,
                 "log": [{"etapa": "manual", "origem": "protótipo", "em": agora}]}  # fmt: skip
        job = banco.inserir("jobs", linha)
        job_id = job["id"]
        trabalho.marcar("job", job_id)
    job = {"id": job_id, "creator_id": sessao["creator_id"], "sessao_id": sessao["id"]}
    resumo = {"videos": len(videos), "pedidos": len(videos), "barrados": [], "origem": "protótipo (edição manual)"}
    publicar(job, "pronto", videos, resumo, r2, banco, trabalho)
    descartados = 0
    if descartar_anterior:  # a edição ruim vai para a lixeira (volta em 30 dias se precisar)
        descartados = banco.atualizar(
            "videos",
            {
                "sessao_id": f"eq.{sessao['id']}",
                "or": f"(job_id.is.null,job_id.neq.{job_id})",
                "na_lixeira_em": "is.null",
            },
            {"na_lixeira_em": datetime.now(UTC).isoformat()},
        )
    return {"sessao": sessao["id"], "job": job_id, "videos": len(videos), "descartados": descartados}

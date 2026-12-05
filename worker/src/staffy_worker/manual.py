"""Publicar à mão uma edição feita fora do worker (ex.: rodada no protótipo) como uma edição nova da sessão.
Usa o mesmo caminho do worker: sobe finais e capas no R2 e publica tudo de uma vez (`publicar_videos`), com o aviso
"Seus vídeos estão prontos" para ela. Rodar de novo não duplica: o job e os ids ficam guardados na pasta de trabalho."""

import json
import re
import shutil
import time
from datetime import UTC, datetime
from pathlib import Path

from staffy_worker.pasta import Pasta
from staffy_worker.publicar import publicar

UUID = re.compile(r"^[0-9a-f-]{36}$", re.I)
MANUAL = "manual"


def _para_revisao(banco, sessao_id: str) -> None:
    """Como o mandar_para_edicao: sessão que não passou do bruto vai para gravado, senão o app abre "envie o bruto"
    em vez da revisão (a edição veio de fora, o bruto nunca subiu pelo app)."""
    banco.atualizar(
        "sessoes", {"id": f"eq.{sessao_id}", "status": "in.(preparando,gravando,bruto)"}, {"status": "gravado"}
    )


class _Vivo:
    """Sinal de vida do worker "manual" (no máximo um por minuto): sem ele, o claim_job devolve o job para a fila."""

    def __init__(self, banco, intervalo_s: float = 60):
        self.banco, self.intervalo_s, self.ultimo = banco, intervalo_s, None

    def __call__(self) -> None:
        agora = time.monotonic()
        if self.ultimo is None or agora - self.ultimo >= self.intervalo_s:
            self.banco.sinal(MANUAL, "manual")
            self.ultimo = agora


class _ComSinal:
    """O R2 de sempre, dando sinal de vida antes de cada arquivo."""

    def __init__(self, r2, vivo: _Vivo):
        self.r2, self.vivo = r2, vivo

    def subir(self, origem, chave, tipo):
        self.vivo()
        return self.r2.subir(origem, chave, tipo)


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


def publicar_pasta(
    banco,
    r2,
    work_dir: Path,
    pasta: Path,
    sessao_ref: str,
    descartar_anterior: bool = False,
    sinal_s: float = 60,
    nivel: str = "pro",
    obs: str | None = None,
) -> dict:
    """13: `nivel` e `obs` vão no pedido (obs no campo motivo de um pedido manual: o app mostra no nome da edição)."""
    if nivel not in ("pro", "pro_max"):
        raise ErroManual(f"nível inválido: {nivel} (use pro ou pro_max)")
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
    vivo = _Vivo(banco, sinal_s)
    vivo()  # antes do job existir: o claim_job do worker só deixa em paz job de worker com sinal recente
    trabalho = Pasta(Path(work_dir), f"manual-{sessao['id']}")
    job_id = trabalho.ler("job") if trabalho.feito("job") else None
    if job_id:
        status = (banco.ler("jobs", {"id": f"eq.{job_id}", "select": "id,status"}) or [{}])[0].get("status")
        if status == "pronto":
            _para_revisao(banco, sessao["id"])
            return {"sessao": sessao["id"], "job": job_id, "videos": len(videos), "descartados": 0}
        if status != "processando":  # o worker pegou o job (e deu ajuda): este fica de lado e começa um novo
            banco.atualizar("jobs", {"id": f"eq.{job_id}"}, {"deleted_at": datetime.now(UTC).isoformat()})
            shutil.rmtree(trabalho.dir, ignore_errors=True)
            trabalho = Pasta(Path(work_dir), f"manual-{sessao['id']}")
            job_id = None
    if not job_id:
        agora = datetime.now(UTC).isoformat()
        linha = {"creator_id": sessao["creator_id"], "sessao_id": sessao["id"], "status": "processando",
                 "worker": MANUAL, "etapa": "publicar", "iniciado_em": agora, "tentativas": 1,
                 "log": [{"etapa": "manual", "origem": "protótipo", "em": agora}], "nivel": nivel}  # fmt: skip
        if obs:
            linha["motivo"] = obs.strip()[:200]
        job_id = banco.inserir("jobs", linha)["id"]
        trabalho.marcar("job", job_id)
    job = {"id": job_id, "creator_id": sessao["creator_id"], "sessao_id": sessao["id"]}
    resumo = {"videos": len(videos), "pedidos": len(videos), "barrados": [], "origem": "protótipo (edição manual)"}
    if not publicar(job, "pronto", videos, resumo, _ComSinal(r2, vivo), banco, trabalho):
        raise ErroManual(f"o banco não publicou (o job {job_id} não está mais em processamento); rode de novo")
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
    _para_revisao(banco, sessao["id"])
    return {"sessao": sessao["id"], "job": job_id, "videos": len(videos), "descartados": descartados}

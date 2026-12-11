"""Um job de ponta a ponta: baixar → transcrever → itens → cenários → bordas → plano → render → conferir →
textos → publicar. Cada etapa fica marcada na pasta do job (retomar não refaz) e aparece no app."""

import math
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path

from staffy_worker import conferir as cf
from staffy_worker import midia
from staffy_worker.erros import ErroDefinitivo
from staffy_worker.fluxo import fluxo_de_json, fluxo_para_json
from staffy_worker.historia import textos_com_historia
from staffy_worker.pasta import Pasta
from staffy_worker.progresso import Progresso
from staffy_worker.publicar import nome_do_video, publicar
from staffy_worker.render import duracao_video, render_todos
from staffy_worker.textos import contexto_dos_textos, escrever_textos
from staffy_worker.transcrever import carregar, salvar, transcrever


@dataclass
class Deps:
    banco: object
    r2: object
    ia: object
    whisper: Callable[[], object]  # large, carregado só quando precisa
    ver: Callable[[Path, str], str | None]  # 1ª/última palavra do trecho (whisper small)
    work_dir: Path
    paralelo: int = 2
    agora: Callable[[], datetime] = field(default=lambda: datetime.now(UTC))
    ia_revisor: object | None = None  # 08c: Claude do revisor do PRO
    cfg: object | None = None  # 08c: WorkerConfig (tetos do PRO MAX)


def _etapa(
    deps: Deps,
    job: dict,
    pasta: Pasta,
    nome: str,
    fazer: Callable[[], object],
    log: Callable[[object], dict] | None = None,
):
    if prog := job.get("_progresso"):
        prog.etapa(nome)
    if pasta.feito(nome):
        return pasta.ler(nome)
    deps.banco.etapa(job["id"], nome, {})
    r = fazer()
    pasta.marcar(nome, r)
    if log:
        deps.banco.etapa(job["id"], nome, log(r))
    return r


def nivel_do_job(job: dict) -> str:
    """08c: 'pro' (padrão, também para job antigo) ou 'pro_max'."""
    return "pro_max" if job.get("nivel") == "pro_max" else "pro"


def nivel_efetivo(job: dict, tipo: str) -> str:
    """PRO MAX só na sessão normal: único e avulso seguem o caminho de sempre (PRO)."""
    return nivel_do_job(job) if tipo == "normal" else "pro"


def pasta_confere(pasta: Pasta) -> bool:
    """A retomada só vale se os arquivos que o estado.json cita ainda existem (uma limpeza antiga apagou os wavs
    e deixou o estado: o job falhou 3 vezes com FileNotFoundError no staging, 03/12)."""
    if not pasta.feito("baixar"):
        return True
    arquivos = [Path(p) for p in pasta.ler("baixar")["arquivos"].values()]
    if pasta.feito("transcrever"):
        dt = pasta.dir / "transcricao"
        arquivos += [dt / f"{a.stem}.wav" for a in arquivos] + [dt / f"{a.stem}.json" for a in arquivos]
    if pasta.feito("montar"):
        arquivos += [Path(p) for p in pasta.ler("montar").values()]
    return all(a.exists() for a in arquivos)


def pasta_do_job(raiz: Path, job: dict) -> Pasta:
    """Pasta de trabalho da rodada atual do job (`<id>-<rodada>`). "Tentar de novo" (08b) sobe a rodada: as pastas
    de outras rodadas (e a do 08a, só `<id>`) são apagadas e tudo recomeça do zero."""
    import shutil

    raiz = Path(raiz)
    nome = f"{job['id']}-{int(job.get('rodada') or 0)}"
    if raiz.exists():
        for d in raiz.iterdir():
            if d.is_dir() and d.name != nome and (d.name == job["id"] or d.name.startswith(f"{job['id']}-")):
                shutil.rmtree(d, ignore_errors=True)
    return Pasta(raiz, nome)


def processar_job(job: dict, deps: Deps) -> None:
    banco, pasta = deps.banco, pasta_do_job(deps.work_dir, job)
    if not pasta_confere(pasta):
        import shutil

        shutil.rmtree(pasta.dir, ignore_errors=True)  # estado aponta para arquivo que sumiu: recomeça do zero
        pasta = pasta_do_job(deps.work_dir, job)
    sessao = banco.sessao(job["sessao_id"])
    tipo = sessao.get("tipo") or "normal"
    nivel = nivel_efetivo(job, tipo)
    prog = Progresso(banco, job["id"], nivel=nivel)
    job = {**job, "_progresso": prog}
    if tipo not in ("normal", "unico", "avulso"):
        raise ErroDefinitivo(f"tipo de sessão desconhecido: {tipo}")
    cfg = sessao.get("config") or {}
    brutos = banco.brutos(job["sessao_id"])
    if not brutos:
        raise ErroDefinitivo("a sessão não tem bruto enviado")
    dbr = pasta.dir / "brutos"

    def baixar():
        avisos = []
        for b in brutos:
            ext = Path(b["r2_key"]).suffix
            arq = dbr / f"{b['id']}{ext}"
            if not arq.exists():
                deps.r2.baixar(b["r2_key"], arq)
            s = midia.sonda(arq)
            enviado = datetime.fromisoformat(str(b.get("updated_at") or b.get("created_at")).replace("Z", "+00:00"))
            if midia.possivelmente_recomprimido(s, enviado):
                avisos.append(f"{b.get('nome')} possivelmente recomprimido pela Fototeca")
        return {
            "arquivos": {b["id"]: str(dbr / f"{b['id']}{Path(b['r2_key']).suffix}") for b in brutos},
            "avisos": avisos,
        }

    baixado = _etapa(
        deps, job, pasta, "baixar", baixar, lambda r: {"arquivos": len(r["arquivos"]), "avisos": r["avisos"]}
    )
    origens = {k: Path(v) for k, v in baixado["arquivos"].items()}
    duracoes = {k: midia.sonda(p).duracao_v for k, p in origens.items()}
    prog.previsao(sum(duracoes.values()))

    def transc():
        modelo = deps.whisper()
        total_blocos = sum(max(1, math.ceil(d / 120)) for d in duracoes.values())
        feitos = [0]

        def bloco():
            feitos[0] += 1
            prog.avanco(feitos[0], total_blocos)

        dt = pasta.dir / "transcricao"
        dt.mkdir(exist_ok=True)
        for b in brutos:
            wav = dt / f"{b['id']}.wav"
            if not wav.exists():
                midia.extrair_wav(origens[b["id"]], wav)
            ps = transcrever(wav, modelo, b["id"], dt, ao_bloco=bloco)
            salvar(ps, dt / f"{b['id']}.json")
            deps.banco.etapa(job["id"], "transcrever", {"arquivo": b.get("nome"), "palavras": len(ps)})
        return True

    _etapa(deps, job, pasta, "transcrever", transc)
    dt = pasta.dir / "transcricao"
    palavras = {b["id"]: carregar(dt / f"{b['id']}.json") for b in brutos}
    audio = {b["id"]: midia.ler_wav(dt / f"{b['id']}.wav") for b in brutos}

    if nivel == "pro_max":
        from staffy_worker.promax.fluxo import fluxo_promax, guardar_agente

        status, videos, resumo = fluxo_promax(job, sessao, cfg, brutos, palavras, origens, deps, prog)
        resumo["avisos"] = baixado["avisos"] + resumo.get("avisos", [])
        prog.etapa("publicar")
        banco.etapa(job["id"], "publicar", {})
        publicar(job, status, videos, resumo, deps.r2, banco, pasta)
        guardar_agente(deps.work_dir, job["id"], status)
        limpar(pasta, Path(deps.work_dir) / "_planos")
        return
    if tipo == "normal":
        from staffy_worker.normal import fluxo_normal

        fluxo = fluxo_normal(sessao, cfg, brutos, palavras, audio, origens, pasta, deps, job)
    else:

        def outro():
            if tipo == "unico":
                from staffy_worker.unico import fluxo_unico

                return fluxo_para_json(fluxo_unico(sessao, brutos, palavras, origens, pasta, deps))
            from staffy_worker.avulso import fluxo_avulso

            return fluxo_para_json(fluxo_avulso(sessao, brutos, palavras, audio, origens, pasta, deps))

        fluxo = fluxo_de_json(
            _etapa(deps, job, pasta, "segmentar", outro, lambda r: {"itens": len(r["itens"]), "avisos": r["avisos"]})
        )
    lista, plano, nvid = fluxo.itens, fluxo.plano, fluxo.nvid or len(fluxo.plano)

    finais = _etapa(deps, job, pasta, "montar",
                    lambda: {str(n): str(f) for n, f in render_todos(plano, lista, origens, pasta.dir, deps.paralelo, ao_avancar=prog.avanco, normalizar=fluxo.normalizar).items()})  # fmt: skip
    por_i = {x.i: x for x in lista}
    from staffy_worker.conferir_job import conferir_videos

    resultados = _etapa(deps, job, pasta, "conferir", lambda: conferir_videos(plano, por_i, finais, audio, pasta, deps, ao_avancar=prog.avanco, checar_palavras=fluxo.checar_palavras),
                        lambda r: {"barrados": [x for x in r if not x["ok"]]})  # fmt: skip
    # cena do único não achada etc.: barra mesmo tendo passado nas conferências
    resultados = [
        {**x, "ok": False, "motivo": fluxo.forcar_barrado[x["n"]]} if x["ok"] and x["n"] in fluxo.forcar_barrado else x
        for x in resultados
    ]
    falas = {v.n: " ".join(por_i[i].texto for i in v.seq if por_i[i].texto) for v in plano}

    def textos():
        ctx = {**contexto_dos_textos(banco, sessao, cfg, job["creator_id"]), **fluxo.contexto_textos}
        erros: list[str] = []
        # 08b: textos de todos os vídeos montados — o barrado já fica pronto se o Victor liberar
        r = escrever_textos(deps.ia, ctx, [{"n": x["n"], "fala": falas[x["n"]]} for x in resultados], erros)
        if erros:
            banco.etapa(
                job["id"], "textos", {"sem_texto": len(resultados) - len(r), "erros": "; ".join(erros[:4])[:400]}
            )
        return {str(n): t for n, t in r.items()}

    txt = _etapa(deps, job, pasta, "textos", textos) if resultados and fluxo.textos else {}
    # sem texto (o Claude não acertou aquele lote) o vídeo vai barrado: conta na regra dos 80%
    if fluxo.textos:
        resultados = [
            {**x, "ok": False, "motivo": "textos indisponíveis"} if x["ok"] and str(x["n"]) not in txt else x
            for x in resultados
        ]
    bons = [x for x in resultados if x["ok"]]
    status = cf.decidir_saida(
        [cf.Resultado(x["n"], x["ok"], x.get("motivo")) for x in resultados], nvid, fluxo.opcionais
    )
    por_n = {v.n: v for v in plano}
    videos = [
        {"n": x["n"], "final": finais[str(x["n"])], "capa": x["capa"], "nome": fluxo.nomes.get(x["n"]) or nome_do_video(por_n[x["n"]], por_i, lista),
         "fala": falas[x["n"]], "duracao_s": round(duracao_video(Path(finais[str(x["n"])])), 2), "textos": textos_com_historia(txt.get(str(x["n"]), {}), por_n[x["n"]]),
         "status": "pendente" if x["ok"] else "barrado", "motivo": None if x["ok"] else x["motivo"]}
        for x in resultados
    ]  # fmt: skip
    barrados = [{"n": x["n"], "motivo": x["motivo"]} for x in resultados if not x["ok"]]
    resumo = {
        "videos": len(bons), "pedidos": nvid, "barrados": barrados, "avisos": baixado["avisos"] + fluxo.avisos,
        "custo_ia_usd": round(getattr(deps.ia, "custo_usd", 0.0) + getattr(deps.ia_revisor, "custo_usd", 0.0), 4),
        "motivo": None if status == "pronto" else f"só {len(bons)} de {nvid} vídeos passaram nas conferências",
    }  # fmt: skip
    prog.etapa("publicar")
    banco.etapa(job["id"], "publicar", {})
    publicar(job, status, videos, resumo, deps.r2, banco, pasta)
    limpar(pasta, Path(deps.work_dir) / "_planos")


def limpar(pasta: Pasta, guardar_em: Path | None = None, dias: int = 30) -> None:
    """Depois de publicar, apaga a pasta do job no Mac (brutos baixados, wavs, trechos, finais). O R2 não é tocado;
    reprocessar (08b) começa do zero, baixando de novo. 08c: antes, guarda os .json de decisão (estado, itens,
    plano, revisão, entrega do agente) em `guardar_em/<pasta>` por `dias` dias, para comparar edições."""
    import shutil
    import time

    if guardar_em is not None:
        destino = Path(guardar_em) / pasta.dir.name
        for arq in pasta.dir.rglob("*"):
            if arq.is_file() and arq.suffix in (".json", ".jsonl") and "transcricao" not in arq.parts:
                alvo = destino / arq.relative_to(pasta.dir)
                alvo.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(arq, alvo)
        limite = time.time() - dias * 86400
        for d in Path(guardar_em).iterdir():
            if d.is_dir() and d.stat().st_mtime < limite:
                shutil.rmtree(d, ignore_errors=True)
    shutil.rmtree(pasta.dir, ignore_errors=True)

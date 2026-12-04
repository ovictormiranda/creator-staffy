"""Um job de ponta a ponta: baixar → transcrever → itens → cenários → bordas → plano → render → conferir →
textos → publicar. Cada etapa fica marcada na pasta do job (retomar não refaz) e aparece no app."""

import math
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path

from staffy_worker import conferir as cf
from staffy_worker import decisoes, midia
from staffy_worker.apertar import apertar
from staffy_worker.cenarios import separar_cenarios
from staffy_worker.erros import ErroDefinitivo, ErroIA
from staffy_worker.fluxo import Fluxo, fluxo_de_json, fluxo_para_json
from staffy_worker.itens import Item, de_json, para_json
from staffy_worker.pasta import Pasta
from staffy_worker.planejar import corpo_da_sessao, planejar
from staffy_worker.planejar import de_json as plano_de_json
from staffy_worker.planejar import para_json as plano_para_json
from staffy_worker.progresso import Progresso
from staffy_worker.publicar import nome_do_video, publicar
from staffy_worker.render import duracao_video, render_todos
from staffy_worker.segmentar import segmentar
from staffy_worker.takes import itens_dos_takes, juntar_itens
from staffy_worker.textos import escrever_textos
from staffy_worker.transcrever import Palavra, carregar, salvar, transcrever

PAUSA_LONGA = 2.5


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


def _pausas_longas(x: Item, ws: list[Palavra]) -> float | None:
    dentro = [w for w in ws if w.fonte == x.fonte and x.s <= w.s and w.e <= x.e + 0.2]
    for a, b in zip(dentro, dentro[1:], strict=False):
        if b.s - a.e > PAUSA_LONGA:
            return a.e
    return None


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
    prog = Progresso(banco, job["id"])
    job = {**job, "_progresso": prog}
    sessao = banco.sessao(job["sessao_id"])
    tipo = sessao.get("tipo") or "normal"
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

    if tipo == "normal":

        def itens():
            longos = [b for b in brutos if not (b.get("meta") or {}).get("take")]
            takes = [b for b in brutos if (b.get("meta") or {}).get("take")]
            ws = [p for b in longos for p in palavras[b["id"]]]
            fal, cen = segmentar(ws, lambda f, a, b: midia.rms_db(*audio[f], a, b)) if longos else ([], [])
            tk, avisos = (
                itens_dos_takes(takes, palavras, lambda c: decisoes.escolher_take(deps.ia, c)) if takes else ([], [])
            )
            todos = juntar_itens(fal, tk)
            for n, x in enumerate(todos):
                p = _pausas_longas(x, palavras[x.fonte])
                if p is not None:
                    try:
                        todos[n] = decisoes.trecho_com_pausa(deps.ia, x, palavras[x.fonte], p)
                    except ErroIA:
                        avisos.append(f"item {x.i}: pausa longa mantida (Claude não respondeu)")
            n_cen = int(cfg.get("cen") or 1)
            if n_cen > 1 and longos and not cen:
                fala = [x for x in todos if x.origem == "fala"]
                dq = pasta.dir / "quadros"
                dq.mkdir(exist_ok=True)

                def duvida(xs):
                    qs = [midia.salvar_quadro(origens[x.fonte], x.s + x.dur / 2, dq / f"{x.i}.jpg") for x in xs]
                    return decisoes.agrupar_cenarios(deps.ia, qs, n_cen)

                sep = separar_cenarios(fala, n_cen, lambda f, t: midia.quadro(origens[f], t), duvida, avisos)
                por = {x.i: x for x in sep}
                todos = [por.get(x.i, x) for x in todos]
            energia = {f: midia.energia_db(*audio[f]) for f in {x.fonte for x in todos}}
            return {"itens": para_json(apertar(todos, energia)), "avisos": avisos}

        r_it = _etapa(deps, job, pasta, "segmentar", itens, lambda r: {"itens": len(r["itens"]), "avisos": r["avisos"]})
        lista = de_json(r_it["itens"])
        if not any(x.tipo == "G" for x in lista):
            raise ErroDefinitivo("não achei nenhum gancho na gravação")

        minimo, maximo = corpo_da_sessao(cfg.get("corpo"))
        plano = plano_de_json(
            _etapa(deps, job, pasta, "planejar",
                   lambda: plano_para_json(planejar(lista, str(cfg.get("modo") or "aleatorio"), minimo, maximo, job["sessao_id"])),
                   lambda r: {"videos": len(r)})
        )  # fmt: skip
        nvid = int(cfg.get("nvid") or len(plano))
        fluxo = Fluxo(itens=lista, plano=plano, avisos=r_it["avisos"], nvid=nvid)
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
        produto = banco.produto(sessao.get("produto_id")) or {}
        evs = banco.eventos_texto(job["creator_id"])
        ctx = {
            "produto": produto.get("nome") or cfg.get("produto_nome") or "produto",
            "nicho": produto.get("nicho"),
            "edicoes": [{"campo": (e.get("depois") or {}).get("campo"), "antes": e.get("antes"), "depois": (e.get("depois") or {}).get("texto")}
                        for e in evs if e.get("tipo") == "editar" and isinstance(e.get("depois"), dict)],
            "reprovacoes": [e.get("motivo") for e in evs if e.get("tipo") == "reprovar" and e.get("motivo")],
            **fluxo.contexto_textos,
        }  # fmt: skip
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
         "fala": falas[x["n"]], "duracao_s": round(duracao_video(Path(finais[str(x["n"])])), 2), "textos": txt.get(str(x["n"]), {}),
         "status": "pendente" if x["ok"] else "barrado", "motivo": None if x["ok"] else x["motivo"]}
        for x in resultados
    ]  # fmt: skip
    barrados = [{"n": x["n"], "motivo": x["motivo"]} for x in resultados if not x["ok"]]
    resumo = {
        "videos": len(bons), "pedidos": nvid, "barrados": barrados, "avisos": baixado["avisos"] + fluxo.avisos,
        "custo_ia_usd": round(getattr(deps.ia, "custo_usd", 0.0), 4),
        "motivo": None if status == "pronto" else f"só {len(bons)} de {nvid} vídeos passaram nas conferências",
    }  # fmt: skip
    prog.etapa("publicar")
    banco.etapa(job["id"], "publicar", {})
    publicar(job, status, videos, resumo, deps.r2, banco, pasta)
    limpar(pasta)


def limpar(pasta: Pasta) -> None:
    """Depois de publicar, apaga a pasta do job no Mac (brutos baixados, wavs, trechos, finais). O R2 não é tocado;
    reprocessar (08b) começa do zero, baixando de novo."""
    import shutil

    shutil.rmtree(pasta.dir, ignore_errors=True)

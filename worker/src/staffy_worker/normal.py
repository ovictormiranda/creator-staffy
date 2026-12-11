"""Fluxo da sessão normal (G/M/F): itens da fala e dos takes → cenários → bordas → plano. Saiu do job.py no 08c."""

from staffy_worker import decisoes, midia
from staffy_worker.cenarios import separar_por_tempo
from staffy_worker.erros import ErroDefinitivo, ErroIA
from staffy_worker.fluxo import Fluxo
from staffy_worker.historia import etapa_historia, marcas_de_json
from staffy_worker.itens import Item, de_json, para_json
from staffy_worker.planejar import corpo_da_sessao, planejar
from staffy_worker.planejar import de_json as plano_de_json
from staffy_worker.planejar import para_json as plano_para_json
from staffy_worker.revisor import revisar_lista
from staffy_worker.segmentar import segmentar
from staffy_worker.takes import itens_dos_takes, juntar_itens
from staffy_worker.transcrever import Palavra, retranscrever

PAUSA_LONGA = 2.5


def _pausas_longas(x: Item, ws: list[Palavra]) -> float | None:
    dentro = [w for w in ws if w.fonte == x.fonte and x.s <= w.s and w.e <= x.e + 0.2]
    for a, b in zip(dentro, dentro[1:], strict=False):
        if b.s - a.e > PAUSA_LONGA:
            return a.e
    return None


def _cortar(itens: list[Item], palavras: dict, audio: dict, pasta, deps) -> tuple[list[Item], list[str]]:
    """15: corte fino (cortes.py) + conferência das bordas com o Whisper do job (local, sem API)."""
    from staffy_worker.cortes import conferir_bordas, cortar_todos, limite_fim
    from staffy_worker.transcrever import retranscrever

    energia = {f: midia.energia_db(*audio[f]) for f in {x.fonte for x in itens} if f in audio}
    cortados, avisos = cortar_todos(itens, palavras, energia)
    dt = pasta.dir / "transcricao"
    modelo = []
    out = []
    for x in cortados:
        if x.tipo == "C" or x.fonte not in energia:
            out.append(x)
            continue
        if not modelo:
            modelo.append(deps.whisper())

        def ouvir(s: float, e: float, f: str = x.fonte):
            return retranscrever(dt / f"{f}.wav", s, e, modelo[0], f, dt)

        y, av = conferir_bordas(x, ouvir, fim_max=limite_fim(x, palavras[x.fonte], len(energia[x.fonte]) / 100))
        out.append(y)
        avisos += av
    return out, avisos


def _revisar(lista: list[Item], brutos, palavras, audio, origens, pasta, deps) -> dict:
    """08c: etapa do revisor Claude (PRO). Itens novos passam pelo apertar como os outros."""
    longos = [b["id"] for b in brutos if not (b.get("meta") or {}).get("take")]
    dur = {f: len(audio[f][0]) / audio[f][1] for f in longos}
    dq = pasta.dir / "revisor"
    dq.mkdir(exist_ok=True)

    def folhas() -> list:
        out = []
        for c in sorted({x.canto for x in lista}):
            xs = [x for x in lista if x.canto == c and x.fonte in dur]
            for x in xs[:: max(1, len(xs) // 6)][:6]:
                out.append(
                    midia.salvar_quadro(
                        origens[x.fonte],
                        (x.partes[0][0] + x.partes[0][1]) / 2 if x.partes else x.s + x.dur / 2,
                        dq / f"{c}-{x.i}.jpg",
                    )
                )
        return out[:12]

    modelo = []

    def rt(f: str, s: float, e: float) -> str:
        if not modelo:
            modelo.append(deps.whisper())
        dt = pasta.dir / "transcricao"
        return " ".join(w.w.strip() for w in retranscrever(dt / f"{f}.wav", s, e, modelo[0], f, dt))

    novos, av = revisar_lista(lista, {f: palavras[f] for f in longos}, dur, folhas, deps.ia_revisor, rt)
    velhos = {(x.fonte, x.s, x.e) for x in lista}
    so_novos = [x for x in novos if (x.fonte, x.s, x.e) not in velhos]
    cortados, av2 = _cortar(so_novos, palavras, audio, pasta, deps)
    por = {(x.fonte, x.s, x.e): y for x, y in zip(so_novos, cortados, strict=True)}
    novos = [por.get((x.fonte, x.s, x.e), x) for x in novos]
    return {"itens": para_json(novos), "avisos": av + av2}


def _revisar_plano(ia, plano, lista, marcas) -> dict:
    """27: se a revisão falhar, fica o plano das regras."""
    from staffy_worker.revisar_plano import aplicar_revisao_plano, pedir_revisao

    try:
        novo, av = aplicar_revisao_plano(plano, lista, marcas, pedir_revisao(ia, plano, lista, marcas))
    except Exception as e:  # noqa: BLE001
        novo, av = plano, [f"história: revisão do plano indisponível ({type(e).__name__})"]
    return {"plano": plano_para_json(novo), "avisos": av}


def fluxo_normal(
    sessao: dict, cfg: dict, brutos: list[dict], palavras: dict, audio: dict, origens: dict, pasta, deps, job: dict
) -> Fluxo:
    from staffy_worker.job import _etapa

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
            # 08c: pelo ponto de virada no tempo (o k-means trocava o item que "parecia" o outro cenário)
            fala = [x for x in todos if x.origem == "fala"]
            sep = separar_por_tempo(fala, n_cen, lambda f, t: midia.quadro(origens[f], t), avisos)
            por = {x.i: x for x in sep}
            todos = [por.get(x.i, x) for x in todos]
        cortados, av = _cortar(todos, palavras, audio, pasta, deps)
        return {"itens": para_json(cortados), "avisos": avisos + av}

    r_it = _etapa(deps, job, pasta, "segmentar", itens, lambda r: {"itens": len(r["itens"]), "avisos": r["avisos"]})
    lista = de_json(r_it["itens"])
    avisos = list(r_it["avisos"])
    from staffy_worker.job import nivel_do_job

    if deps.ia_revisor is not None and nivel_do_job(job) == "pro":
        revisar = lambda: _revisar(lista, brutos, palavras, audio, origens, pasta, deps)  # noqa: E731
        r_rv = _etapa(deps, job, pasta, "revisar", revisar,
                      lambda r: {"itens": len(r["itens"]), "avisos": r["avisos"]})  # fmt: skip
        lista = de_json(r_rv["itens"])
        avisos += r_rv["avisos"]
    if not any(x.tipo == "G" for x in lista):
        raise ErroDefinitivo("não achei nenhum gancho na gravação")

    # 27: história — marcas dos itens (1 chamada), plano com as marcas, revisão do plano (1 chamada)
    ia_h = deps.ia_revisor or deps.ia
    # job que já tinha plano antes do 27 (retomado depois do deploy): não mexe, os vídeos podem estar montados
    plano_antigo = pasta.feito("planejar") and not pasta.feito("historia")
    r_h = {"marcas": [], "aviso": None} if plano_antigo else _etapa(deps, job, pasta, "historia", lambda: etapa_historia(ia_h, lista, sessao.get("roteiro")),
                 lambda r: {"marcas": len(r["marcas"]), "aviso": r["aviso"]})  # fmt: skip
    marcas = marcas_de_json(r_h["marcas"])
    if r_h["aviso"]:
        avisos.append(r_h["aviso"])
    minimo, maximo = corpo_da_sessao(cfg.get("corpo"))
    modo = str(cfg.get("modo") or "aleatorio")
    plano = plano_de_json(
        _etapa(deps, job, pasta, "planejar",
               lambda: plano_para_json(planejar(lista, modo, minimo, maximo, job["sessao_id"], marcas=marcas)),
               lambda r: {"videos": len(r)})
    )  # fmt: skip
    if marcas:
        r_rp = _etapa(deps, job, pasta, "revisar_plano", lambda: _revisar_plano(ia_h, plano, lista, marcas),
                      lambda r: {"sem_historia": sum(not v["historia_ok"] for v in r["plano"]), "avisos": r["avisos"]})  # fmt: skip
        plano = plano_de_json(r_rp["plano"])
        avisos += r_rp["avisos"]
    nvid = int(cfg.get("nvid") or len(plano))
    fluxo = Fluxo(itens=lista, plano=plano, avisos=avisos, nvid=nvid)
    return fluxo

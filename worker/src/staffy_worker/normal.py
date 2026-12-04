"""Fluxo da sessão normal (G/M/F): itens da fala e dos takes → cenários → bordas → plano. Saiu do job.py no 08c."""

from staffy_worker import decisoes, midia
from staffy_worker.apertar import apertar
from staffy_worker.cenarios import separar_cenarios
from staffy_worker.erros import ErroDefinitivo, ErroIA
from staffy_worker.fluxo import Fluxo
from staffy_worker.itens import Item, de_json, para_json
from staffy_worker.planejar import corpo_da_sessao, planejar
from staffy_worker.planejar import de_json as plano_de_json
from staffy_worker.planejar import para_json as plano_para_json
from staffy_worker.segmentar import segmentar
from staffy_worker.takes import itens_dos_takes, juntar_itens
from staffy_worker.transcrever import Palavra

PAUSA_LONGA = 2.5


def _pausas_longas(x: Item, ws: list[Palavra]) -> float | None:
    dentro = [w for w in ws if w.fonte == x.fonte and x.s <= w.s and w.e <= x.e + 0.2]
    for a, b in zip(dentro, dentro[1:], strict=False):
        if b.s - a.e > PAUSA_LONGA:
            return a.e
    return None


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
    modo = str(cfg.get("modo") or "aleatorio")
    plano = plano_de_json(
        _etapa(deps, job, pasta, "planejar",
               lambda: plano_para_json(planejar(lista, modo, minimo, maximo, job["sessao_id"])),
               lambda r: {"videos": len(r)})
    )  # fmt: skip
    nvid = int(cfg.get("nvid") or len(plano))
    fluxo = Fluxo(itens=lista, plano=plano, avisos=r_it["avisos"], nvid=nvid)
    return fluxo

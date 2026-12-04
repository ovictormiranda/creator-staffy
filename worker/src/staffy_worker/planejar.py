"""Plano dos vídeos (porta do plan.py v3, 27/11): 2 vídeos por gancho (mínimo e máximo de módulos do corpo),
tamanhos e CTA; modos de cenário; zoom alternado em cortes seguidos no mesmo cenário. Desempates com semente
fixa por sessão: reprocessar dá o mesmo plano."""

import random
import re
from collections import Counter
from dataclasses import asdict, dataclass

from staffy_worker.itens import Item

TAM = re.compile(r"tamanho|veste d[oa]|visto (o )?\d|numera|uso (o )?\d|p ao g", re.I)
STOP = set("esse essa isso aqui muito super para pra você vocês tem que com como mais esse daqui gente olha".split())
CICLO = ["aleatorio", "troca", "mesmo"]
CORPOS = {"12": (1, 2), "23": (2, 3), "34": (3, 4)}


@dataclass(frozen=True)
class Video:
    n: int
    modo: str
    seq: list[int]
    zoom: list[int]
    cantos: str
    dur: float


def para_json(vs: list[Video]) -> list[dict]:
    return [asdict(v) for v in vs]


def de_json(xs: list[dict]) -> list[Video]:
    return [Video(**x) for x in xs]


def corpo_da_sessao(corpo: str | None) -> tuple[int, int]:
    return CORPOS.get(str(corpo or "12"), (1, 2))


def _pal(t: str) -> set[str]:
    return {w for w in re.findall(r"\w{5,}", t.lower())} - STOP


def _regra(modo: str, ultimo: str, alvo: str):
    """aleatorio: troca de cenário a cada corte; senão, fica no cenário alvo."""
    if modo == "aleatorio":
        return lambda x: x.canto != ultimo
    return lambda x: x.canto == alvo


def planejar(itens: list[Item], modo: str, minimo: int, maximo: int, semente: str) -> list[Video]:
    rnd = random.Random(semente)
    desempate = {x.i: rnd.random() for x in itens}
    H = [x for x in itens if x.tipo == "G"]
    C = [x for x in itens if x.tipo == "F"]
    T = [x for x in itens if x.tipo == "M" and TAM.search(x.texto)]
    M = [x for x in itens if x.tipo == "M" and x not in T]
    cantos = sorted({x.canto for x in itens})
    por_i = {x.i: x for x in itens}
    anexos = {x.anexo for x in itens if x.anexo is not None}
    H, C, T, M = ([x for x in L if x.i not in anexos] for L in (H, C, T, M))  # anexo só entra colado no dono
    curtos_primeiro = maximo >= 3  # módulos dela são longos (vestido longo, 01/12): no corpo 3–4 prefere os curtos
    use: Counter = Counter()
    cuse: Counter = Counter()

    def pick(pool, ok, hook=None, longo=False, seq=()):
        usados = {y.grp for y in seq if y.grp}
        pool = [x for x in pool if not (x.grp and x.grp in usados)] or pool
        c = [x for x in pool if ok(x)] or pool
        if not c:
            return None
        return min(
            c,
            key=lambda x: (
                use[x.i],
                bool(_pal(x.texto) & _pal(hook.texto)) if hook else False,
                (x.dur if curtos_primeiro else -x.dur) if longo else 0,
                desempate[x.i],
            ),
        )

    V: list[Video] = []
    for hi, h in enumerate(H):
        m = CICLO[hi % 3] if modo == "misturar" else modo
        if len(cantos) == 1:
            m = "mesmo"
        alvo = h.canto
        if m == "troca":
            outros = [c for c in cantos if c != h.canto] or cantos
            alvo = min(outros, key=lambda c: (cuse[c], c))
            cuse[alvo] += 1
        for var in (minimo, maximo):
            seq = [h]
            for _ in range(var):
                last = seq[-1].canto
                ok = _regra(m, last, alvo)
                x = pick([y for y in M if y not in seq], ok, h, longo=var == maximo, seq=seq)
                if x:
                    seq.append(x)
                    use[x.i] += 1
                    if x.anexo is not None and x.anexo in por_i and por_i[x.anexo] not in seq:
                        seq.append(por_i[x.anexo])
                        use[x.anexo] += 1
            for pool in (C,) if TAM.search(h.texto) else (T, C):
                last = seq[-1].canto
                ok = _regra(m, last, alvo)
                x = pick(pool, ok, seq=seq)
                if x:
                    seq.append(x)
                    use[x.i] += 1
                    if x.anexo is not None and x.anexo in por_i and por_i[x.anexo] not in seq:
                        seq.append(por_i[x.anexo])
                        use[x.anexo] += 1
            z = [0]
            for a, b in zip(seq, seq[1:], strict=False):
                z.append(1 - z[-1] if a.canto == b.canto else 0)
            V.append(
                Video(
                    len(V) + 1,
                    m,
                    [x.i for x in seq],
                    z,
                    "".join(x.canto for x in seq),
                    round(sum(x.dur for x in seq), 1),
                )
            )
    return V

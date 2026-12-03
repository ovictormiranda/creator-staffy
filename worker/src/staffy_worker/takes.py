"""Takes gravados pelo app (07c2): cada bruto já diz cenário, parte e take (meta.take) — vira item sem
depender das palavras faladas. Sessão mista: o mesmo item falado e gravado pelo app fica uma vez só."""

import re
from collections import defaultdict
from collections.abc import Callable

from staffy_worker.itens import Item, renumerar
from staffy_worker.transcrever import Palavra

TIPO = {"gancho": "G", "corpo": "M", "final": "F"}
MARGEM_INI, MARGEM_FIM = 0.12, 0.1


def _texto(ws: list[Palavra]) -> str:
    return "".join(x.w for x in ws).strip()


def itens_dos_takes(
    brutos: list[dict], palavras: dict[str, list[Palavra]], escolher: Callable[[list[dict]], str]
) -> tuple[list[Item], list[str]]:
    """(itens, avisos). `escolher` recebe as tentativas completas sem "boa" e devolve o id escolhido."""
    grupos: dict[tuple[int, str], list[dict]] = defaultdict(list)
    for b in brutos:
        t = (b.get("meta") or {}).get("take")
        if t and t.get("parte") in TIPO:
            grupos[(int(t["cenario"]), t["k"])].append(b)
    itens, avisos = [], []
    for (cen, k), bs in grupos.items():
        bs.sort(key=lambda b: b["meta"]["take"]["tentativa"])
        boa = [b for b in bs if b["meta"]["take"].get("boa")]
        completas = [b for b in bs if not b["meta"]["take"].get("incompleta")]
        if boa:
            esc = boa[-1]
        elif len(completas) > 1:
            cands = [
                {"id": b["id"], "tentativa": b["meta"]["take"]["tentativa"], "texto": _texto(palavras.get(b["id"], []))}
                for b in completas
            ]
            eid = escolher(cands)
            esc = next((b for b in completas if b["id"] == eid), completas[-1])
        elif completas:
            esc = completas[-1]
        else:
            esc = bs[-1]
        ws = palavras.get(esc["id"], [])
        if not ws:
            avisos.append(f"take {k} sem fala reconhecida")
            continue
        t = esc["meta"]["take"]
        itens.append(
            Item(
                0,
                TIPO[t["parte"]],
                "ABCDEFGHIJ"[cen - 1],
                esc["id"],
                round(max(0.0, ws[0].s - MARGEM_INI), 3),
                round(ws[-1].e + MARGEM_FIM, 3),
                _texto(ws),
                k=k,
                origem="take",
            )
        )
    return renumerar(itens), avisos


_palavras = re.compile(r"\w+")


def _parecido(a: str, b: str) -> bool:
    x, y = set(_palavras.findall(a.lower())), set(_palavras.findall(b.lower()))
    return bool(x and y) and len(x & y) / min(len(x), len(y)) >= 0.7


def juntar_itens(fala: list[Item], takes: list[Item]) -> list[Item]:
    """Item falado que repete um take do app (mesmo tipo, texto parecido) sai: fica o take."""
    resto = [f for f in fala if not any(t.tipo == f.tipo and _parecido(t.texto, f.texto) for t in takes)]
    return renumerar(resto + takes)

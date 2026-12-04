"""Bruto longo com as palavras faladas → itens (porta do seg.py, com as regras dos ajustes manuais)."""

import re
from collections.abc import Callable

from staffy_worker.itens import Item, renumerar
from staffy_worker.transcrever import Palavra

_n = re.compile(r"[^\wáéíóúãõâêôç]")


def norm(s: str) -> str:
    return _n.sub("", s.lower())


# palavra-chave → tipo; inclui o que o Whisper já ouviu errado ("Ódulo", vestido longo 01/12)
VARIANTES = {
    "gancho": "G", "ganchos": "G", "gancio": "G",
    "módulo": "M", "modulo": "M", "módulos": "M", "modulos": "M", "ódulo": "M", "odulo": "M",
    "final": "F", "finau": "F",
}  # fmt: skip
NUM = {"1": 1, "um": 1, "uma": 1, "primeiro": 1, "2": 2, "dois": 2, "segundo": 2, "3": 3, "três": 3, "tres": 3,
       "terceiro": 3, "4": 4, "quatro": 4, "quarto": 4, "5": 5, "cinco": 5, "quinto": 5}  # fmt: skip
# começo típico de um módulo colado no gancho (vestido longo: "Finalmente consegui… Olha essa fenda")
MARCADORES_MODULO = (
    "olha",
    "agora olha",
    "e o ",
    "e a ",
    "além",
    "o tecido",
    "a fenda",
    "as costas",
    "o caimento",
    "ele é",
    "ela é",
)
PAUSA_LONGA = 2.5  # não fecha nem descarta: o item segue (o seg.py antigo perdia o resto); o Claude olha se precisar
CURTO = (
    "curto",
    "curta",
    "palma",
)  # bloco de curtos (fora do escopo): fecha o item e ignora até a próxima palavra-chave
PAUSA_COLADO = 0.35
MIN_PALAVRAS_RESTO = 3


PAUSA_MARCADOR = 0.5


def comeco_de_fala(W: list[Palavra], i: int) -> bool:
    """Palavra-chave só vale no começo de uma fala: 1ª do arquivo, depois de pausa ou de fim de frase. No meio da
    frase é palavra comum ("ele não fica curto", "no final do dia" — kit de pijamas, 03/12)."""
    if i == 0 or W[i - 1].fonte != W[i].fonte:
        return True
    return W[i].s - W[i - 1].e >= PAUSA_MARCADOR or W[i - 1].w.strip()[-1:] in ".!?…"


def _cenarios(W: list[Palavra]) -> list[tuple[float, str]]:
    cen = []
    for i, x in enumerate(W):
        if comeco_de_fala(W, i) and norm(x.w) in ("cenário", "cenario", "canto") and i + 1 < len(W):
            v = NUM.get(norm(W[i + 1].w))
            if v:
                cen.append((x.fonte, x.s, "ABCDE"[v - 1]))
    return cen


def _sem_falso_comeco(ws: list[Palavra]) -> list[Palavra]:
    """ "E se você também... Se você também ama…": fica a partir do recomeço (Clea, 27/11)."""
    for j in range(len(ws) - 2):
        if ws[j].w.strip().endswith(("...", "…")):
            depois = [norm(x.w) for x in ws[j + 1 : j + 3]]
            antes = [norm(x.w) for x in ws[: j + 1]]
            if len(depois) == 2 and depois in (antes[0:2], antes[1:3]):  # recomeça do começo da frase
                return ws[j + 1 :]
    return ws


def _texto(ws: list[Palavra]) -> str:
    return "".join(x.w for x in ws).strip()


def _dividir_colado(ws: list[Palavra]) -> tuple[list[Palavra], list[Palavra]] | None:
    """Gancho com uma 2ª frase de módulo depois de pausa curta → (gancho, módulo)."""
    for j in range(1, len(ws)):
        pausa = ws[j].s - ws[j - 1].e
        fim_frase = ws[j - 1].w.strip()[-1:] in ".!?"
        if pausa >= PAUSA_COLADO and fim_frase:
            resto = _texto(ws[j:]).lower()
            if any(resto.startswith(m) for m in MARCADORES_MODULO) and len(ws) - j >= MIN_PALAVRAS_RESTO:
                return ws[:j], ws[j:]
    return None


def segmentar(
    W: list[Palavra], rms: Callable[[str, float, float], float]
) -> tuple[list[Item], list[tuple[str, float, str]]]:
    cen = _cenarios(W)
    marcas = {(f, round(t, 3)) for f, t, _ in cen}

    ordem = {f: n for n, f in enumerate(dict.fromkeys(x.fonte for x in W))}

    def canto(fonte: str, t: float) -> str:
        c = "A"
        for f, t0, letra in cen:
            if (ordem[f], t0) <= (ordem[fonte], t):
                c = letra
        return c

    blocos: list[tuple[str, float, list[Palavra]]] = []  # (tipo, fim da palavra-chave, palavras)
    cur = None
    pula = False
    for i, x in enumerate(W):
        if (x.fonte, round(x.s, 3)) in marcas:
            if cur and cur[2]:
                blocos.append(cur)
            cur, pula = None, True
            continue
        if pula:  # o número depois de "CENÁRIO"
            pula = False
            continue
        marcador = comeco_de_fala(W, i)
        k = VARIANTES.get(norm(x.w)) if marcador else None
        trocou_arquivo = i > 0 and W[i - 1].fonte != x.fonte
        if k or trocou_arquivo or (marcador and norm(x.w) in CURTO):
            if cur and cur[2]:
                blocos.append(cur)
            cur = (k, x.e, []) if k else None
            continue
        if cur is None:
            continue
        cur[2].append(x)
    if cur and cur[2]:
        blocos.append(cur)

    out: list[Item] = []
    for tipo, kw_e, ws in blocos:
        ws = _sem_falso_comeco(ws)
        partes = [(tipo, kw_e, ws)]
        if tipo == "G":
            d = _dividir_colado(ws)
            if d:
                partes = [("G", kw_e, d[0]), ("M", d[0][-1].e, d[1])]
        for t, ke, p in partes:
            txt = _texto(p)
            if len(txt) < 8 or len(p) < (1 if ke == kw_e else MIN_PALAVRAS_RESTO):
                continue
            f = p[0].fonte
            s = max(ke + 0.05, p[0].s - 0.12)
            while s - 0.02 > ke + 0.05 and rms(f, s - 0.04, s) > -38:
                s -= 0.02
            e = p[-1].e + 0.1
            n = 0
            while n < 20 and rms(f, e, e + 0.04) > -40:
                e += 0.02
                n += 1
            out.append(Item(0, t, canto(f, s), f, round(s, 3), round(e, 3), txt))
    return renumerar(out), cen

"""15 — corte fino das falas, o mesmo no PRO e no PRO MAX: folga antes do gancho (efeito antes da fala), vazios
do meio cortados (1 s antes de cada volta no gancho, respiro nos módulos/finais), fim depois da voz."""

from collections.abc import Callable

import numpy as np

from staffy_worker.itens import Item
from staffy_worker.transcrever import Palavra

FOLGA_GANCHO = 2.0
FOLGA_VOLTA = 1.0
VAZIO = 0.6
RESPIRO = 0.15
FOLGA_FIM = 0.08
ALARGA_MAX = 0.3
ALARGA_PASSO = 0.04
MARGEM_CHAVE = 0.05
BORDA_INI = 1.0
BORDA_FIM = 1.5
MIN_PARTE = 0.25
ANTES_SILABA = 0.03  # módulo/final entram na 1ª sílaba (o padrão dela)
BUSCA = 0.3  # quanto a voz pode passar dos tempos do Whisper
FIM_SEGURO = 0.15  # distância mínima do fim do bruto (o AAC do vídeo acaba um pouco antes do wav)


def palavras_do_item(item: Item, palavras: list[Palavra]) -> list[Palavra]:
    return [w for w in palavras if w.fonte == item.fonte and w.s >= item.s - 0.05 and w.e <= item.e + 0.2]


def _limite(primeira: Palavra, palavras: list[Palavra], db: np.ndarray, thr: float) -> float:
    """Fim da voz da palavra anterior na mesma fonte (+ margem): a palavra-chave "gancho" ou a fala de antes.
    O Whisper às vezes cola o fim dela na 1ª palavra ("Gancho." 306,3–307,1 + "Vermelho." 307,1, morcego):
    vale o começo do 1º silêncio (≥ 0,1 s) depois dela, se houver — nunca depois de um efeito sonoro."""
    antes = [w for w in palavras if w.fonte == primeira.fonte and w.e <= primeira.s + 1e-6 and w is not primeira]
    if not antes:
        return 0.0
    ant = max(antes, key=lambda w: w.e)
    a, b = int(round(ant.s * 100)) + 10, int(round(max(ant.s, primeira.e - 0.2) * 100))
    quieto = db[a:b] <= thr if b > a else np.array([], bool)
    j = 0
    while j < len(quieto):  # 1º trecho quieto de ≥ 10 quadros depois da palavra: o efeito ("aaaww") vem depois
        if quieto[j]:
            k = j
            while k < len(quieto) and quieto[k]:
                k += 1
            if k - j >= 10:
                return round(min(ant.e, (a + j) / 100) + MARGEM_CHAVE, 3)
            j = k
        else:
            j += 1
    return round(ant.e + MARGEM_CHAVE, 3)


def _limiar(db: np.ndarray, ws: list[Palavra]) -> float:
    voz = np.concatenate([db[int(w.s * 100) : max(int(w.s * 100) + 1, int(w.e * 100))] for w in ws])
    return float(np.percentile(voz, 70)) - 20 if len(voz) else -40.0


def _acima(db: np.ndarray, t: float, thr: float) -> bool:
    k = int(round(t * 100))
    return 0 <= k < len(db) and db[k] > thr


def _inicio_voz(db: np.ndarray, w: Palavra, piso: float, thr: float) -> float:
    t = w.s
    if not _acima(db, t, thr):  # Whisper adiantado: a voz começa um pouco depois
        fim = w.s + 0.2
        while t < fim and not _acima(db, t, thr):
            t = round(t + 0.01, 2)
        if t >= fim:
            return w.s
    while t - 0.01 >= max(piso, w.s - BUSCA) and _acima(db, t - 0.01, thr):
        t = round(t - 0.01, 2)
    return t


def _fim_voz(db: np.ndarray, w: Palavra, teto: float, thr: float) -> float:
    a, b = int(round(w.s * 100)), min(len(db), int(round(min(w.e + BUSCA, teto) * 100)))
    seg = np.nonzero(db[a:b] > thr)[0]
    fim = (a + int(seg[-1]) + 1) / 100 if len(seg) else w.e
    return max(w.e, fim)


def _grupos(ws: list[Palavra]) -> list[list[Palavra]]:
    g = [[ws[0]]]
    for a, b in zip(ws, ws[1:], strict=False):
        if b.s - a.e > VAZIO:
            g.append([])
        g[-1].append(b)
    return g


def _pedacos(tipo: str, grupos, palavras, db, thr) -> list[tuple[float, float]]:
    todas = sorted(palavras, key=lambda w: w.s)
    out: list[tuple[float, float]] = []
    for n, g in enumerate(grupos):
        prox = [w.s for w in todas if w.fonte == g[-1].fonte and w.s >= g[-1].e]
        teto = min(prox) if prox else g[-1].e + BUSCA
        e = _fim_voz(db, g[-1], teto, thr) + FOLGA_FIM
        if prox:
            e = min(e, min(prox) - MARGEM_CHAVE)
        if n == 0:
            lim = _limite(g[0], palavras, db, thr)
            if tipo == "G":
                s = max(lim, g[0].s - FOLGA_GANCHO)
            else:
                s = max(lim, _inicio_voz(db, g[0], lim, thr) - ANTES_SILABA)
        elif tipo == "G":
            s = max(out[-1][1], g[0].s - FOLGA_VOLTA)
        else:
            s = max(out[-1][1], _inicio_voz(db, g[0], out[-1][1], thr) - (RESPIRO - FOLGA_FIM))
        out.append((round(s, 3), round(e, 3)))
    return out


def cortar(item: Item, palavras: list[Palavra], db: np.ndarray) -> tuple[Item, list[str]]:
    ws = palavras_do_item(item, palavras)
    if not ws:
        return item, [f"item {item.i}: sem palavras, corte mantido"]
    thr = _limiar(db, ws)
    grupos = _grupos(ws)
    while True:
        ped = _pedacos(item.tipo, grupos, palavras, db, thr)
        curtos = [k for k, (s, e) in enumerate(ped) if e - s < MIN_PARTE]
        if not curtos or len(grupos) == 1:
            break
        k = curtos[0]
        if k == 0:
            j = 1
        elif k == len(grupos) - 1:
            j = k - 1
        else:
            j = k - 1 if ped[k][0] - ped[k - 1][1] <= ped[k + 1][0] - ped[k][1] else k + 1
        a, b = sorted((k, j))
        grupos = grupos[:a] + [grupos[a] + grupos[b]] + grupos[b + 1 :]
    fim_bruto = len(db) / 100 - FIM_SEGURO
    ped = [(a, round(max(a + MIN_PARTE, min(b, fim_bruto)), 3)) for a, b in ped]
    return item.com(s=ped[0][0], e=ped[-1][1], partes=tuple(ped) if len(ped) > 1 else None), []


def limite_fim(item: Item, palavras: list[Palavra], dur_fonte: float) -> float:
    """Até onde o fim pode ir (conferência): antes da próxima palavra da fonte e longe do fim do bruto."""
    prox = [w.s for w in palavras if w.fonte == item.fonte and w.s >= item.e - 1e-6]
    return round(min([dur_fonte - FIM_SEGURO, *(t - MARGEM_CHAVE for t in prox)]), 3)


def cortar_todos(
    itens: list[Item], palavras: dict[str, list[Palavra]], energia: dict[str, np.ndarray]
) -> tuple[list[Item], list[str]]:
    out, avisos = [], []
    for x in itens:
        if x.tipo == "C" or x.fonte not in energia:
            out.append(x)
            continue
        y, av = cortar(x, palavras.get(x.fonte, []), energia[x.fonte])
        out.append(y)
        avisos += av
    return out, avisos


def _n(w: Palavra) -> str:
    from staffy_worker.segmentar import norm

    return norm(w.w)


def _confirmada(esperada: str, ouvidas: list[Palavra]) -> bool:
    if not ouvidas:
        return False
    ult = _n(ouvidas[-1])
    duas = (_n(ouvidas[-2]) if len(ouvidas) > 1 else "") + ult
    return ult == esperada or (len(ouvidas) > 1 and duas == esperada)


def conferir_bordas(
    item: Item, ouvir: Callable[[float, float], list[Palavra]], fim_max: float = float("inf")
) -> tuple[Item, list[str]]:
    """Retranscreve as bordas (Whisper local): apara palavra-chave que sobrou e alarga o fim até a última palavra
    aparecer inteira ("tik to" → "TikTok"), no máximo ALARGA_MAX."""
    from staffy_worker.segmentar import VARIANTES, norm

    partes = [list(p) for p in (item.partes or ((item.s, item.e),))]
    avisos: list[str] = []
    textos = item.texto.split()
    pontas = {norm(textos[0]), norm(textos[-1])} if textos else set()  # "Final de semana…": é fala, fica
    s0, e0 = partes[0]
    ini = ouvir(s0, min(s0 + BORDA_INI, e0))
    if ini and _n(ini[0]) in VARIANTES and _n(ini[0]) not in pontas:
        novo = round(ini[0].e + MARGEM_CHAVE, 3)
        if novo + MIN_PARTE <= e0:
            partes[0][0] = novo
        elif len(partes) > 1:
            partes.pop(0)
        avisos.append(f"item {item.i}: palavra-chave aparada")
    sl, el = partes[-1]
    a = max(sl, el - BORDA_FIM)
    fim = ouvir(a, el)
    if fim and _n(fim[-1]) in VARIANTES and _n(fim[-1]) not in pontas and fim[-1].s - 0.02 >= sl + MIN_PARTE:
        el = round(fim[-1].s - 0.02, 3)
        fim = fim[:-1]
        avisos.append(f"item {item.i}: palavra-chave aparada")
    esperada = norm(textos[-1]) if textos else ""
    if esperada and not _confirmada(esperada, fim):
        if fim:
            d = 0.0
            teto = max(0.0, min(ALARGA_MAX, fim_max - el))
            while d < teto - 1e-9:
                d = round(min(teto, d + ALARGA_PASSO), 3)
                if _confirmada(esperada, ouvir(a, round(el + d, 3))):
                    break
            else:
                d = -1.0  # não confirmou
            if d >= 0:
                el = round(el + d, 3)
                avisos.append(f"item {item.i}: fim alargado {d:.2f}s")
            else:  # não ouviu a palavra mesmo alargando: fica o corte da energia (não alarga às cegas)
                avisos.append(f"item {item.i}: última palavra não confirmada")
        else:
            avisos.append(f"item {item.i}: última palavra não confirmada")
    partes[-1][1] = el
    ps = tuple((p[0], p[1]) for p in partes)
    return item.com(s=ps[0][0], e=ps[-1][1], partes=ps if len(ps) > 1 else None), avisos

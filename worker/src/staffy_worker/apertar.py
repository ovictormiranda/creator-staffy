"""Bordas no padrão de corte dela (porta do tight.py, v3 de 25/11): entra 0,02 s antes do início da voz e
sai 0,02 s antes do fim da última palavra; diferença para o corte dela ≤ 0,07 s."""

import numpy as np

from staffy_worker.itens import Item


def _corridas(seg: np.ndarray, thr: float) -> list[tuple[bool, int, int]]:
    on = seg > thr
    r, k = [], 0
    while k < len(on):
        j = k
        while j < len(on) and on[j] == on[k]:
            j += 1
        r.append((bool(on[k]), k, j))
        k = j
    return r


def apertar_um(x: Item, db: np.ndarray) -> Item:
    """db = energia (dB a cada 10 ms) do arquivo de onde o item é cortado."""
    s0, e0 = x.s, x.e
    seg = db[int(s0 * 100) : int(e0 * 100)]
    if len(seg) < 5:
        return x
    thr = np.percentile(seg, 70) - 20
    R = _corridas(seg, thr)
    onset = None
    for idx, (fala, k, j) in enumerate(R):
        if not fala or np.mean(seg[k : k + 40] > thr) < 0.6:
            continue
        if idx == 0 and k == 0 and j - k < 35:  # começa com som curto (rabo da palavra-chave): pula
            continue
        onset = k
        break
    offset = None
    for fala, _k, j in reversed(R):
        if fala and np.mean(seg[max(0, j - 40) : j] > thr) >= 0.5:
            offset = j
            break
    if onset is None or offset is None or offset <= onset:
        return x
    s = round(s0 + onset / 100 - 0.02, 3)
    e = round(s0 + offset / 100 - 0.02, 3)
    return x.com(s=max(s, s0), e=min(e, e0 + 0.05))


def apertar(itens: list[Item], energia: dict[str, np.ndarray]) -> list[Item]:
    return [apertar_um(x, energia[x.fonte]) for x in itens]

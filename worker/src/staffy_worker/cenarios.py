"""Cenários pela imagem quando ela não fala "CENÁRIO N" (porta do cenario_img.py: cor do fundo no topo e nas
laterais, k-means). Agrupamento duvidoso vai para o Claude (ponto de decisão 3)."""

from collections.abc import Callable

import cv2
import numpy as np

from staffy_worker.erros import ErroIA
from staffy_worker.itens import Item

LETRAS = "ABCDEFGHIJ"


def assinatura(quadro_bgr: np.ndarray) -> np.ndarray:
    f = cv2.resize(quadro_bgr, (90, 160))
    hsv = cv2.cvtColor(f, cv2.COLOR_BGR2HSV)
    m = np.zeros((160, 90), np.uint8)
    m[:30, :] = 1
    m[:, :16] = 1
    m[:, -16:] = 1
    h = cv2.calcHist([hsv], [0, 1, 2], m, [8, 4, 4], [0, 180, 0, 256, 0, 256]).flatten()
    return h / max(h.sum(), 1e-9)


def separar_cenarios(
    itens: list[Item],
    n: int,
    quadro: Callable[[str, float], np.ndarray],
    duvida: Callable[[list[Item]], list[str]] | None = None,
    avisos: list[str] | None = None,
) -> list[Item]:
    if n <= 1 or len(itens) < 2:
        return [x.com(canto="A") for x in itens]
    X = np.array(
        [
            (assinatura(quadro(x.fonte, x.s + 0.3 * x.dur)) + assinatura(quadro(x.fonte, x.s + 0.7 * x.dur))) / 2
            for x in itens
        ],
        np.float32,
    )
    crit = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 100, 1e-4)
    cv2.setRNGSeed(7)
    _, lab, centros = cv2.kmeans(X, n, None, crit, 10, cv2.KMEANS_PP_CENTERS)
    lab = lab.flatten()
    for i in range(1, len(lab) - 1):  # gravação é sequencial por cenário: isolado entre dois iguais vira deles
        if lab[i - 1] == lab[i + 1] != lab[i]:
            lab[i] = lab[i - 1]
    # dúvida: algum item quase no meio de dois centros, ou cenário com menos de 2 itens
    d = np.array([[np.abs(x - c).sum() for c in centros] for x in X])
    d.sort(axis=1)
    ambiguo = bool(np.any((d[:, 1] - d[:, 0]) < 0.1 * d[:, 1]))
    pequeno = min(np.bincount(lab, minlength=n)) < 2
    if (ambiguo or pequeno) and duvida:
        try:
            cantos = duvida(itens)
        except ErroIA:  # o Claude é só desempate: sem ele, fica a separação pela cor (não derruba o job)
            cantos = []
            if avisos is not None:
                avisos.append("cenários separados pela cor do fundo (o Claude não respondeu)")
        if len(cantos) == len(itens):
            return [x.com(canto=c) for x, c in zip(itens, cantos, strict=True)]
    ordem: list[int] = []
    for v in lab:
        if v not in ordem:
            ordem.append(int(v))
    return [x.com(canto=LETRAS[ordem.index(int(v))]) for x, v in zip(itens, lab, strict=True)]


# ---------- 08c: cenário pelo ponto de virada no tempo ----------
# Ela grava um cenário inteiro e depois o outro: em vez de agrupar item a item (k-means troca o item que "parece"
# o outro cenário), procura os n−1 pontos na linha do tempo que melhor separam a imagem.


def _custo(X: np.ndarray, a: int, b: int) -> float:
    seg = X[a:b]
    return float(np.abs(seg - seg.mean(axis=0)).sum())


def viradas(X: np.ndarray, n: int) -> list[int]:
    """Índices onde começam os segmentos 2..n (X em ordem de tempo, uma assinatura por linha)."""
    m = len(X)
    n = max(1, min(n, m))
    inf = float("inf")
    # melhor[k][j]: menor custo para os j primeiros itens em k segmentos; de[k][j]: onde começa o último
    melhor = [[inf] * (m + 1) for _ in range(n + 1)]
    de = [[0] * (m + 1) for _ in range(n + 1)]
    melhor[0][0] = 0.0
    for k in range(1, n + 1):
        for j in range(k, m + 1):
            for i in range(k - 1, j):
                c = melhor[k - 1][i] + _custo(X, i, j)
                if c < melhor[k][j] - 1e-9:
                    melhor[k][j], de[k][j] = c, i
    cortes, j = [], m
    for k in range(n, 1, -1):
        j = de[k][j]
        cortes.append(j)
    return sorted(cortes)


def separar_por_tempo(
    itens: list[Item], n: int, quadro: Callable[[str, float], np.ndarray], avisos: list[str]
) -> list[Item]:
    if n <= 1 or len(itens) < 2:
        return [x.com(canto="A") for x in itens]
    fontes: list[str] = []
    for x in itens:
        if x.fonte not in fontes:
            fontes.append(x.fonte)
    ordem = sorted(range(len(itens)), key=lambda k: (fontes.index(itens[k].fonte), itens[k].s))
    X = np.array(
        [
            (assinatura(quadro(itens[k].fonte, itens[k].s + 0.3 * itens[k].dur))
             + assinatura(quadro(itens[k].fonte, itens[k].s + 0.7 * itens[k].dur))) / 2
            for k in ordem
        ],
        np.float32,
    )  # fmt: skip
    cortes = viradas(X, n)
    limites = [0, *cortes, len(ordem)]
    canto: dict[int, str] = {}
    for s, (a, b) in enumerate(zip(limites, limites[1:], strict=False)):
        if b - a == 1:
            avisos.append(f"cenário {LETRAS[s]} com 1 item só: confira")
        for k in ordem[a:b]:
            canto[k] = LETRAS[s]
    return [x.com(canto=canto[k]) for k, x in enumerate(itens)]

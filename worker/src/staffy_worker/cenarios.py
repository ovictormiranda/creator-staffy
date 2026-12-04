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

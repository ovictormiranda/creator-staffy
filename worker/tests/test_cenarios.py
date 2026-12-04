import numpy as np

from staffy_worker.cenarios import separar_por_tempo, viradas
from staffy_worker.itens import Item

AZUL, VERMELHO = (255, 0, 0), (0, 0, 255)  # BGR


def _x(seq):
    return np.array([[1.0, 0.0] if c == "s" else [0.0, 1.0] for c in seq], np.float32)


def test_virada_onde_ela_trocou_de_cenario_mesmo_com_um_item_parecido_com_o_outro():
    # sala, (sala parecida com quarto), sala, sala | quarto ×4
    assert viradas(_x("sqssqqqq"), 2) == [4]


def test_tres_cenarios():
    assert viradas(np.array([[1, 0, 0]] * 3 + [[0, 1, 0]] * 2 + [[0, 0, 1]] * 3, np.float32), 3) == [3, 5]


def _itens(cores):
    return [Item(i, "M", "?", "b1", i * 10.0, i * 10.0 + 4, f"fala {i}") for i in range(len(cores))]


def _quadro(cores):
    def q(fonte, t):
        img = np.zeros((1920, 1080, 3), np.uint8)
        img[:] = cores[int(t // 10)]
        return img

    return q


def test_separar_por_tempo_nao_troca_o_item_parecido():
    cores = [AZUL, VERMELHO, AZUL, AZUL, VERMELHO, VERMELHO, VERMELHO, VERMELHO]
    avisos = []
    r = separar_por_tempo(_itens(cores), 2, _quadro(cores), avisos)
    assert [x.canto for x in r] == list("AAAABBBB") and avisos == []


def test_um_cenario_e_mais_cenarios_que_itens():
    cores = [AZUL, VERMELHO]
    assert [x.canto for x in separar_por_tempo(_itens(cores), 1, _quadro(cores), [])] == ["A", "A"]
    avisos = []
    r = separar_por_tempo(_itens(cores), 3, _quadro(cores), avisos)
    assert [x.canto for x in r] == ["A", "B"] and avisos and "1 item só" in avisos[0]

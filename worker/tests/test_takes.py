from staffy_worker.itens import Item
from staffy_worker.takes import itens_dos_takes, juntar_itens
from staffy_worker.transcrever import Palavra


def B(id, k, parte="gancho", tentativa=1, boa=False, incompleta=False, cenario=1):
    t = {"jeito": 1, "cenario": cenario, "parte": parte, "k": k, "n": k, "tentativa": tentativa, "boa": boa}
    if incompleta:
        t["incompleta"] = True
    return {"id": id, "meta": {"take": t}}


def fala(texto, fonte, t0=0.5):
    return [Palavra(" " + w, t0 + n * 0.4, t0 + n * 0.4 + 0.3, 0.9, fonte) for n, w in enumerate(texto.split())]


PAL = {x: fala(f"texto do take {x} aqui", x) for x in ["a", "b", "c", "d", "e"]}
nunca = lambda c: (_ for _ in ()).throw(AssertionError("não devia perguntar"))  # noqa: E731


def test_fica_a_boa():
    itens, _ = itens_dos_takes(
        [B("a", "g1"), B("b", "g1", tentativa=2, boa=True), B("c", "g1", tentativa=3)], PAL, nunca
    )
    assert [(x.fonte, x.tipo, x.k, x.origem) for x in itens] == [("b", "G", "g1", "take")]
    assert itens[0].s == 0.38 and itens[0].texto == "texto do take b aqui"


def test_sem_boa_com_uma_completa_fica_ela():
    itens, _ = itens_dos_takes([B("a", "m1", "corpo"), B("b", "m1", "corpo", 2, incompleta=True)], PAL, nunca)
    assert [(x.fonte, x.tipo) for x in itens] == [("a", "M")]


def test_duas_completas_sem_boa_pergunta():
    perguntas = []

    def escolher(c):
        perguntas.append([x["id"] for x in c])
        return "a"

    itens, _ = itens_dos_takes([B("a", "c1", "final"), B("b", "c1", "final", 2)], PAL, escolher)
    assert perguntas == [["a", "b"]] and itens[0].fonte == "a" and itens[0].tipo == "F"


def test_cenario_vira_canto_e_take_sem_fala_avisa():
    itens, avisos = itens_dos_takes([B("d", "g2", cenario=2, boa=True), B("x", "g3", boa=True)], PAL, nunca)
    assert [(x.canto, x.fonte) for x in itens] == [("B", "d")]
    assert avisos == ["take g3 sem fala reconhecida"]


def test_sessao_mista_nao_duplica():
    takes = [Item(0, "G", "A", "t1", 0, 2, "Esse vestido é lindo demais", "g1", "take")]
    falados = [
        Item(0, "G", "A", "b1", 5, 8, "Esse vestido é lindo demais!"),
        Item(1, "M", "A", "b1", 9, 12, "O tecido é leve"),
    ]
    out = juntar_itens(falados, takes)
    assert [(x.i, x.tipo, x.fonte) for x in out] == [(0, "M", "b1"), (1, "G", "t1")]

from staffy_worker.progresso import Progresso


class B:
    def __init__(self):
        self.enviados = []

    def progresso(self, job, dados):
        self.enviados.append(dict(dados))


def test_pesos_monotonico_e_limite_de_5s():
    t = [0.0]
    b = B()
    p = Progresso(b, "j", agora=lambda: t[0])
    p.etapa("baixar")
    assert b.enviados[-1] == {"etapa": "baixar", "feito": 0, "total": 0, "pct": 0.0}
    p.etapa("transcrever")
    assert b.enviados[-1]["pct"] == 3.0  # troca de etapa sempre envia
    t[0] = 1.0
    p.avanco(1, 4)
    assert len(b.enviados) == 2  # menos de 5 s: guarda
    t[0] = 6.0
    p.avanco(2, 4)
    assert b.enviados[-1]["pct"] == 3 + 25 * 0.5 and b.enviados[-1]["feito"] == 2
    p.avanco(4, 4)  # fim da etapa sempre envia
    assert b.enviados[-1]["pct"] == 28.0
    p.etapa("montar")
    assert b.enviados[-1]["pct"] == 3 + 25 + 5 + 1
    p.previsao(492)
    assert b.enviados[-1]["previsto_s"] == int(492 * 2.2 + 60)


def test_nunca_volta_e_falha_no_banco_nao_para():
    class Ruim:
        def progresso(self, *a):
            raise RuntimeError("rede")

    p = Progresso(Ruim(), "j", agora=lambda: 0.0)
    p.etapa("montar")
    p.avanco(10, 10)
    alto = p.pct
    p.etapa("baixar")
    assert p.pct == alto

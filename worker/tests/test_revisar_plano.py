from staffy_worker.historia import Marca
from staffy_worker.itens import Item
from staffy_worker.planejar import video_de
from staffy_worker.revisar_plano import AvisoHistoria, RevisaoPlano, Troca, aplicar_revisao_plano, pedir_revisao


def it(i, t, txt, canto="A", **kw):
    return Item(i, t, canto, "b", i * 10.0, i * 10.0 + 3 + i % 2, txt, **kw)


I = [it(0, "G", "Teste do amassado"), it(1, "M", "O tecido é leve"), it(2, "M", "Amassa e solta"),
     it(3, "M", "Eu visto 36"), it(4, "F", "Carrinho"), it(5, "M", "Costas", canto="B"), it(6, "M", "Bolso", grp="x"),
     it(7, "M", "Bolso de novo", grp="x"), it(8, "M", "Fenda", anexo=9), it(9, "M", "continua"), it(10, "G", "Outro")]  # fmt: skip
P = {x.i: x for x in I}
MARCAS = {0: Marca(i=0, promete="teste do amassado", pede=[2]), 2: Marca(i=2, papel="prova"), 1: Marca(i=1, papel="mostra")}


def plano():
    return [video_de(1, "mesmo", [P[0], P[1], P[3], P[4]], MARCAS), video_de(2, "mesmo", [P[0], P[6], P[3], P[4]], MARCAS)]


def test_troca_valida_entra_reordena_e_recalcula():
    v0 = plano()
    assert v0[0].historia_ok is False
    out, avisos = aplicar_revisao_plano(v0, I, MARCAS, RevisaoPlano(trocas=[Troca(n=1, sai=1, entra=2)]))
    v = out[0]
    assert v.seq == [0, 2, 3, 4] and v.historia_ok and v.falta is None
    assert v.dur == round(sum(P[i].dur for i in v.seq), 1) and v.cantos == "AAAA" and v.zoom == [0, 1, 0, 1]
    assert avisos == []


def test_trocas_invalidas_sao_recusadas():
    ruins = [Troca(n=1, sai=1, entra=99), Troca(n=1, sai=2, entra=1), Troca(n=1, sai=0, entra=10),
             Troca(n=1, sai=3, entra=2), Troca(n=1, sai=1, entra=3), Troca(n=2, sai=6, entra=6),
             Troca(n=1, sai=1, entra=5), Troca(n=1, sai=1, entra=9), Troca(n=1, sai=1, entra=8),
             Troca(n=2, sai=3, entra=7), Troca(n=9, sai=1, entra=2)]  # fmt: skip
    for t in ruins:
        out, avisos = aplicar_revisao_plano(plano(), I, MARCAS, RevisaoPlano(trocas=[t]))
        assert out == plano(), t
        assert len(avisos) == 1, t


def test_grp_igual_recusado():
    pl = [video_de(1, "mesmo", [P[0], P[6], P[1], P[4]], MARCAS)]
    out, avisos = aplicar_revisao_plano(pl, I, MARCAS, RevisaoPlano(trocas=[Troca(n=1, sai=1, entra=7)]))
    assert out == pl and len(avisos) == 1


def test_uso_concentrado_recusado():
    pl = [video_de(n, "mesmo", [P[0], P[2], P[4]], MARCAS) for n in (1, 2)] + [video_de(3, "mesmo", [P[0], P[1], P[4]], MARCAS)]
    pl += [video_de(4, "mesmo", [P[0], P[6], P[4]], MARCAS)]
    # uso: 2→2, 1→1, 6→1; trocar 6 por 2 deixaria 2 com 3 = máximo atual (2) + 1 → aceito; depois 1 por 2 → 4 > 3
    out, avisos = aplicar_revisao_plano(pl, I, MARCAS, RevisaoPlano(trocas=[Troca(n=4, sai=6, entra=2), Troca(n=3, sai=1, entra=2)]))
    assert out[3].seq == [0, 2, 4] and out[2].seq == [0, 1, 4] and len(avisos) == 1


def test_segunda_troca_no_mesmo_video_recusada():
    out, avisos = aplicar_revisao_plano(plano(), I, MARCAS, RevisaoPlano(trocas=[Troca(n=1, sai=1, entra=2), Troca(n=1, sai=2, entra=6)]))
    assert out[0].seq == [0, 2, 3, 4] and len(avisos) == 1


def test_aviso_so_derruba():
    pl = [video_de(1, "mesmo", [P[0], P[2], P[3], P[4]], MARCAS), video_de(2, "mesmo", [P[0], P[1], P[3], P[4]], MARCAS)]
    rev = RevisaoPlano(avisos=[AvisoHistoria(n=1, frase="x" * 300), AvisoHistoria(n=2, frase="tudo certo")])
    out, _ = aplicar_revisao_plano(pl, I, MARCAS, rev)
    assert out[0].historia_ok is False and out[0].falta == "x" * 160
    assert out[1].historia_ok is False and out[1].falta == pl[1].falta


def test_quantidade_nunca_muda():
    out, _ = aplicar_revisao_plano(plano(), I, MARCAS, RevisaoPlano(trocas=[Troca(n=1, sai=1, entra=2)]))
    assert [v.n for v in out] == [1, 2]


def test_pedir_revisao_prompt():
    class IA:
        def json(self, p, esquema, imagens=None, max_tokens=800, validar=None):
            self.p, self.mt = p, max_tokens
            return esquema.model_validate({"trocas": [{"n": 1, "sai": 1, "entra": 2}]})

    ia = IA()
    r = pedir_revisao(ia, plano(), I, MARCAS)
    assert r.trocas[0].entra == 2 and ia.mt == 4000
    assert "1: G0" in ia.p and "M1 mostra" in ia.p and "promete: teste do amassado" in ia.p


def test_i1_troca_no_aleatorio_nao_junta_cenario_com_o_fim():
    J = [it(0, "G", "Gancho", canto="A"), it(1, "M", "Um", canto="B"), it(2, "M", "Dois", canto="C"),
         it(3, "M", "Eu visto 36", canto="B"), it(4, "F", "Carrinho", canto="A"), it(5, "M", "Cinco", canto="C")]  # fmt: skip
    Q = {x.i: x for x in J}
    mk = {1: Marca(i=1, papel="preco"), 5: Marca(i=5, papel="mostra")}
    pl = [video_de(1, "aleatorio", [Q[0], Q[1], Q[2], Q[3], Q[4]], mk)]
    out, _ = aplicar_revisao_plano(pl, J, mk, RevisaoPlano(trocas=[Troca(n=1, sai=2, entra=5)]))
    cantos = out[0].cantos
    assert sum(a == b for a, b in zip(cantos, cantos[1:])) == 0
    assert 5 in out[0].seq


def test_m3_anexo_fora_da_lista_de_modulos():
    class IA:
        def json(self, p, esquema, imagens=None, max_tokens=800, validar=None):
            self.p = p
            return esquema()

    ia = IA()
    pedir_revisao(ia, plano(), I, MARCAS)
    assert "M9 " not in ia.p and "M8 " not in ia.p

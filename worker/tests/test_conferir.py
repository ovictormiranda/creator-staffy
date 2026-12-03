from types import SimpleNamespace

import numpy as np

from staffy_worker import conferir as c


def S(dv, da, nb, sr=48000):
    return [
        {"codec_type": "video", "duration": str(dv)},
        {"codec_type": "audio", "duration": str(da), "nb_frames": str(nb), "sample_rate": str(sr)},
    ]


def test_sync():
    ok = round(10 * 48000 / 1024)
    assert c.avaliar_sync(S(10, 10, ok)) is None
    assert c.avaliar_sync(S(10, 10, ok - 3)).startswith("buraco no áudio")  # ~64 ms faltando
    assert c.avaliar_sync(S(10, 9.8, round(9.8 * 48000 / 1024))).startswith("áudio x vídeo")


def test_sync_do_final_montado_passa(video, tmp_path):
    from staffy_worker.itens import Item
    from staffy_worker.render import render_trecho

    t = render_trecho(Item(0, "G", "A", "b", 0.1, 1.5, "x"), 0, video(dur=2.0), tmp_path / "c.mp4")
    assert c.checar_sync(t) is None


def test_atraso():
    sr = 8000
    rng = np.random.default_rng(1)
    fonte = rng.standard_normal(sr * 6).astype(np.float32)
    final = np.concatenate(
        [np.zeros(int(0.04 * sr), np.float32), fonte[sr * 1 :]]
    )  # trecho começa em 1 s, 40 ms atrasado
    assert abs(c.atraso(fonte, final, sr, 1.0, 0.0) - 0.04) <= 0.002
    assert abs(c.atraso(fonte, fonte[sr:], sr, 1.0, 0.0)) <= 0.001


def test_palavras():
    assert c.palavras_conferem("Esse vestido é lindo demais", "esse vestido é lindo demais")
    assert not c.palavras_conferem("Esse vestido é lindo demais", "vestido é lindo de")
    assert c.palavras_conferem(
        "Todo look começa com isso aqui. Uma boa t-shirt.", "Todo look começa com isso aqui, uma boa tchart!"
    )
    assert not c.palavras_conferem("Corre no carrinho laranja", "Corre no carrinho")


def test_palavras_conferem_numero_por_extenso_e_acento():
    # reteste da Clea, 03/12: barrados por engano
    assert c.palavras_conferem("Amiga, tudo bem? Leva aqui por três", "Amiga, tudo bem? Leva aqui por 3.")
    assert c.palavras_conferem(
        "Essa t-shirt é de algodão penteado premium.", "Essa t-shirt é de algodão penteado prêmio."
    )
    assert c.palavras_conferem("São 2 cores lindas", "São duas cores lindas")
    assert not c.palavras_conferem("Leva aqui por três", "Leva aqui por")


def test_checar_palavras_com_modelo_falso(video, tmp_path):
    falso = SimpleNamespace(transcribe=lambda *a, **k: ([SimpleNamespace(text=" vestido é lindo")], None))
    assert c.checar_palavras(video(dur=1.0), "Esse vestido é lindo", falso, tmp_path).startswith(
        "primeira ou última palavra cortada (esperado"
    )
    certo = SimpleNamespace(transcribe=lambda *a, **k: ([SimpleNamespace(text=" Esse vestido é lindo.")], None))
    assert c.checar_palavras(video(dur=1.0), "Esse vestido é lindo", certo, tmp_path) is None


def test_capa_e_folha(video, tmp_path):
    v = video(dur=3.0)
    cp = c.capa(v, tmp_path / "capa.jpg")
    fl = c.folha_de_contato(v, tmp_path / "folha.jpg")
    from staffy_worker import midia

    assert midia.sonda(cp).largura == 540
    assert midia.sonda(fl).largura == 320 * 6


def test_folha_de_video_longo_tem_no_maximo_24_quadros(video, tmp_path):
    from staffy_worker import midia

    fl = c.folha_de_contato(video(dur=60.0), tmp_path / "folha.jpg")
    s = midia.sonda(fl)
    assert s.largura == 320 * 6 and s.altura <= 4 * 570


def test_regra_dos_80():
    rs = [c.Resultado(n, n <= 24) for n in range(1, 31)]
    assert c.decidir_saida(rs, 30) == "pronto"
    assert c.decidir_saida(rs[1:], 30) == "precisa_ajuda"
    assert c.decidir_saida([], 0) == "precisa_ajuda"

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


def test_conferir_pula_palavra(tmp_path, monkeypatch):
    from types import SimpleNamespace

    from staffy_worker import conferir_job
    from staffy_worker.itens import Item
    from staffy_worker.pasta import Pasta
    from staffy_worker.planejar import Video

    chamadas = []
    monkeypatch.setattr(conferir_job.cf, "checar_sync", lambda f: None)
    monkeypatch.setattr(conferir_job.cf, "checar_amostras", lambda t: None)
    monkeypatch.setattr(conferir_job.cf, "checar_lag", lambda *a, **k: None)
    monkeypatch.setattr(conferir_job.cf, "capa", lambda f, d: d)
    monkeypatch.setattr(conferir_job.cf, "folha_de_contato", lambda f, d: d)
    monkeypatch.setattr(conferir_job.decisoes, "revisar_folha", lambda ia, f: (True, ""))
    monkeypatch.setattr(conferir_job, "duracao_video", lambda t: 1.0)
    pasta = Pasta(tmp_path, "j")
    deps = SimpleNamespace(ia=None, ver=lambda t, e: chamadas.append(e))
    import numpy as np

    audio = {"b": (np.zeros(16000), 16000)}
    plano = [Video(1, "x", [0, 1], [0, 0], "AA", 2.0)]
    por_i = {0: Item(0, "C", "A", "b", 0.0, 1.0, "tem fala"), 1: Item(1, "C", "A", "b", 1.0, 2.0, "")}
    finais = {"1": str(tmp_path / "f.mp4")}
    r = conferir_job.conferir_videos(plano, por_i, finais, audio, pasta, deps, checar_palavras=False)
    assert r[0]["ok"] and chamadas == []
    conferir_job.conferir_videos(plano, por_i, finais, audio, pasta, deps)
    assert chamadas == ["tem fala"]  # trecho sem texto nunca confere palavra


def test_curto_barrado_nao_derruba_o_principal():
    R = c.Resultado
    # avulso: vídeo 1 é o principal; 2 e 3 são curtos (opcionais)
    assert c.decidir_saida([R(1, True, None), R(2, False, "x"), R(3, True, None)], 1, opcionais={2, 3}) == "pronto"
    assert (
        c.decidir_saida([R(1, False, "x"), R(2, True, None), R(3, True, None)], 1, opcionais={2, 3}) == "precisa_ajuda"
    )


def _clip(destino, dv, da):
    import subprocess

    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"color=c=blue:s=360x640:r=30:d={dv}",
                    "-f", "lavfi", "-i", f"sine=f=440:sample_rate=48000:d={da}", "-c:v", "libx264", "-preset", "ultrafast",
                    "-pix_fmt", "yuv420p", "-c:a", "aac", str(destino)], check=True)  # fmt: skip
    return destino


def test_amostras_de_audio_batem_com_o_video(tmp_path):
    assert c.checar_amostras(_clip(tmp_path / "ok.mp4", 4.0, 4.0)) is None


def test_amostras_a_mais_no_trecho(tmp_path):
    """Regata 03/12: 26 s de amostras num trecho de 18,7 s (pacote AAC sobreposto do iPhone)."""
    m = c.checar_amostras(_clip(tmp_path / "c003.mp4", 4.0, 5.4))
    assert m and "c003.mp4" in m and "5.4" in m and "4.0" in m

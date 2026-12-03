from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import numpy as np
import pytest

from staffy_worker import midia
from staffy_worker.erros import ErroDefinitivo
from staffy_worker.transcrever import Palavra, linha_do_tempo, transcrever


def test_extrair_wav_bate_com_o_video(video, tmp_path):
    v = video(dur=3.0)
    w = midia.extrair_wav(v, tmp_path / "a.wav")
    a, sr = midia.ler_wav(w)
    assert sr == 16000 and abs(len(a) / sr - 3.0) <= 0.1


def test_sem_audio_e_definitivo(video, tmp_path):
    with pytest.raises(ErroDefinitivo, match="não tem áudio"):
        midia.extrair_wav(video(sem_audio=True), tmp_path / "a.wav")


def test_arquivo_ilegivel_e_definitivo(tmp_path):
    ruim = tmp_path / "x.mov"
    ruim.write_bytes(b"nada")
    with pytest.raises(ErroDefinitivo, match="ilegível"):
        midia.sonda(ruim)


def test_energia_mostra_o_tom(video, tmp_path):
    a, sr = midia.ler_wav(midia.extrair_wav(video(dur=2.0, silencios=(0.5, 0.5)), tmp_path / "a.wav"))
    db = midia.energia_db(a, sr)
    assert db[10] < -60 and db[100] > -20
    assert midia.rms_db(a, sr, 0.0, 0.4) < -60 < midia.rms_db(a, sr, 0.8, 1.2)


def test_recomprimido():
    agora = datetime(2026, 12, 4, 15, tzinfo=UTC)
    s = midia.Sonda(10, 10, "h264", agora - timedelta(minutes=3), 1080, 1920)
    assert midia.possivelmente_recomprimido(s, agora)
    assert not midia.possivelmente_recomprimido(s.__class__(10, 10, "hevc", agora, 1080, 1920), agora)
    assert not midia.possivelmente_recomprimido(
        s.__class__(10, 10, "h264", agora - timedelta(days=1), 1080, 1920), agora
    )


class ModeloFalso:
    def __init__(self):
        self.chamadas = 0

    def transcribe(self, arq, **kw):
        self.chamadas += 1
        w = SimpleNamespace(word=" oi", start=1.0, end=1.5, probability=0.9)
        return [SimpleNamespace(words=[w])], None


def test_transcrever_em_blocos_com_deslocamento_e_retomada(video, tmp_path):
    wav = midia.extrair_wav(video(dur=5.0), tmp_path / "a.wav")
    m = ModeloFalso()
    ps = transcrever(wav, m, "b1", tmp_path, bloco_s=2.0)
    assert m.chamadas == 3
    assert [p.s for p in ps] == [1.0, 3.0, 5.0] and all(p.fonte == "b1" for p in ps)
    transcrever(wav, m, "b1", tmp_path, bloco_s=2.0)
    assert m.chamadas == 3  # blocos já salvos não rodam de novo


def test_linha_do_tempo_preserva_fonte_e_ordem():
    a = [Palavra("a", 0, 1, 1, "x")]
    b = [Palavra("b", 0, 1, 1, "y")]
    assert [p.fonte for p in linha_do_tempo({"x": a, "y": b})] == ["x", "y"]
    assert np.isclose(linha_do_tempo({"x": a})[0].s, 0)

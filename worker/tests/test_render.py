import json
import subprocess

import pytest

from staffy_worker.itens import Item
from staffy_worker.planejar import Video
from staffy_worker.render import duracao_video, fr, render_todos, render_trecho


def info(f):
    j = json.loads(
        subprocess.run(
            ["ffprobe", "-v", "error", "-show_streams", "-of", "json", str(f)], capture_output=True, text=True
        ).stdout
    )
    v = next(s for s in j["streams"] if s["codec_type"] == "video")
    a = next(s for s in j["streams"] if s["codec_type"] == "audio")
    return v, a


def loudness(f):
    r = subprocess.run(
        ["ffmpeg", "-hide_banner", "-i", str(f), "-af", "loudnorm=print_format=json", "-f", "null", "-"],
        capture_output=True,
        text=True,
    ).stderr
    return float(json.loads(r[r.rindex("{") : r.rindex("}") + 1])["input_i"])


def test_trecho_no_formato_final(video, tmp_path):
    src = video(dur=2.0)
    out = render_trecho(Item(0, "G", "A", "b", 0.2, 1.4, "x"), 1, src, tmp_path / "t" / "c000z.mp4")
    v, a = info(out)
    assert (v["width"], v["height"], v["codec_name"], v["codec_tag_string"]) == (1080, 1920, "hevc", "hvc1")
    assert (
        v["r_frame_rate"] == "30/1" and a["codec_name"] == "aac" and a["channels"] == 2 and a["sample_rate"] == "48000"
    )
    assert abs(float(a["duration"]) - float(v["duration"])) <= 0.05
    assert (tmp_path / "t" / "v" / "c000z.mp4").exists()


def test_video_de_tres_trechos_sincronizado_e_retomavel(video, tmp_path):
    srcs = {"b": video("b.mp4", dur=3.0), "c": video("c.mp4", dur=3.0, cor="red", tom_hz=660)}
    itens = [
        Item(0, "G", "A", "b", 0.1, 1.0, "x"),
        Item(1, "M", "A", "c", 0.5, 1.6, "y"),
        Item(2, "F", "A", "b", 1.5, 2.4, "z"),
    ]
    plano = [Video(1, "mesmo", [0, 1, 2], [0, 1, 0], "AAA", 2.9)]
    out = render_todos(plano, itens, srcs, tmp_path / "job", 2)[1]
    v, a = info(out)
    soma = sum(duracao_video(tmp_path / "job" / "trechos" / n) for n in ["c000.mp4", "c001z.mp4", "c002.mp4"])
    assert abs(float(v["duration"]) - soma) <= 1 / 30 + 0.01
    assert abs(float(a["duration"]) - float(v["duration"])) <= 0.1  # sync barra só acima de 150 ms
    assert abs(loudness(out) + 14) <= 1
    antes = out.stat().st_mtime
    render_todos(plano, itens, srcs, tmp_path / "job", 2)
    assert out.stat().st_mtime == antes


def test_render_sem_normalizar_mantem_nivel(video, tmp_path):
    srcs = {"b": video("b.mp4", dur=3.0)}
    itens = [Item(0, "C", "A", "b", 0.2, 2.6, "")]
    plano = [Video(1, "unico", [0], [0], "A", 2.4)]
    fonte = loudness(srcs["b"])
    sem = render_todos(plano, itens, srcs, tmp_path / "sem", 1, normalizar=False)[1]
    assert abs(loudness(sem) - fonte) <= 2
    com = render_todos(plano, itens, srcs, tmp_path / "com", 1)[1]
    assert abs(loudness(com) + 14) <= 1


def _ffmpegs():
    import os

    extra = os.environ.get("STAFFY_FFMPEG_EXTRA")
    return ["ffmpeg", *([extra] if extra else [])]


@pytest.mark.parametrize("ff", _ffmpegs())
def test_trecho_nao_perde_quadros_com_fonte_29_97(ff, tmp_path, monkeypatch):
    """ffmpeg 9 + -shortest + fps=30 (round padrão) entregava vídeo ~0.1 s mais curto que o áudio."""
    from staffy_worker import midia

    src = tmp_path / "f.mov"
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "color=c=blue:s=360x640:r=30000/1001:d=4",
         "-f", "lavfi", "-i", "sine=f=440:sample_rate=44100:d=4", "-c:v", "libx264", "-pix_fmt", "yuv420p",
         "-preset", "medium", "-bf", "3", "-g", "30", "-c:a", "aac", "-shortest", "-video_track_timescale", "600", str(src)],
        check=True,
    )  # fmt: skip
    monkeypatch.setattr(midia, "FFMPEG", ff)
    item = Item(0, "G", "A", "b", 0.37, 3.0, "x")
    wav = tmp_path / "a.wav"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(src), "-vn", "-ar", "48000", str(wav)], check=True)
    out = render_trecho(item, 0, src, tmp_path / "t" / "c.mp4", audio=wav)
    v, a = info(out)
    pedido = fr(item.e) - fr(item.s)  # 79 quadros
    assert abs(float(v["duration"]) - pedido) < 0.5 / 30
    assert abs(float(a["duration"]) - float(v["duration"])) < 0.5 / 30


@pytest.mark.parametrize("ff", _ffmpegs())
def test_trecho_com_partes_emenda_sem_o_vazio(ff, video, tmp_path, monkeypatch):
    from staffy_worker import midia

    monkeypatch.setattr(midia, "FFMPEG", ff)
    src = video(dur=4.0, silencios=(0.5, 0.5))
    wav = tmp_path / "a.wav"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(src), "-vn", "-ar", "48000", str(wav)], check=True)
    item = Item(0, "M", "A", "b", 0.5, 3.0, "x", partes=((0.5, 1.5), (2.5, 3.0)))
    v, a = info(render_trecho(item, 0, src, tmp_path / "t" / "c.mp4", audio=wav))
    assert abs(float(v["duration"]) - 1.5) < 0.5 / 30
    assert abs(float(a["duration"]) - float(v["duration"])) < 0.5 / 30

import subprocess

import pytest

from staffy_worker.curtos import achar_curtos
from staffy_worker.transcrever import Palavra


def gerar(destino, partes):
    """partes = [(fonte lavfi, duração)], emendadas; 360x640, 30 fps, sem áudio."""
    entradas, filtro = [], ""
    for n, (src, d) in enumerate(partes):
        sep = ":" if "=" in src else "="
        entradas += ["-f", "lavfi", "-i", f"{src}{sep}s=360x640:r=30:d={d}"]
        filtro += f"[{n}:v]"
    filtro += f"concat=n={len(partes)}:v=1:a=0[v]"
    subprocess.run(
        [
            "ffmpeg",
            "-v",
            "error",
            "-y",
            *entradas,
            "-filter_complex",
            filtro,
            "-map",
            "[v]",
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            str(destino),
        ],
        check=True,
    )
    return destino


@pytest.fixture(scope="module")
def video(tmp_path_factory):
    d = tmp_path_factory.mktemp("c")
    # 0–8 s movimento, 8–16 s preto, 16–24 s movimento
    return gerar(d / "v.mp4", [("testsrc2", 8), ("color=c=black", 8), ("testsrc2", 8)])


def test_preto_nunca_e_escolhido(video):
    cs = achar_curtos(video, [], n_max=3)
    assert cs and all(not (8.0 <= (s + e) / 2 <= 16.0) for s, e in cs)
    assert all(4.0 <= e - s <= 9.0 for s, e in cs)


def test_trecho_com_fala_nunca_e_escolhido(video):
    fala = [Palavra("oi", 2.0, 2.5, 0.9, "v"), Palavra("gente", 20.0, 20.6, 0.9, "v")]
    for s, e in achar_curtos(video, fala, n_max=3):
        assert not (s - 0.3 < 2.5 and e + 0.3 > 2.0) and not (s - 0.3 < 20.6 and e + 0.3 > 20.0)


def test_dois_bons_sem_sobreposicao_e_repetivel(video):
    a = achar_curtos(video, [], n_max=2, semente="s1")
    assert len(a) == 2 and a[0][1] <= a[1][0]
    assert achar_curtos(video, [], n_max=2, semente="s1") == a


def test_sem_trecho_bom_devolve_vazio(tmp_path):
    v = gerar(tmp_path / "p.mp4", [("color=c=black", 12)])
    assert achar_curtos(v, [], n_max=2) == []

import subprocess
from pathlib import Path

import pytest


def gerar_video(
    destino: Path,
    dur: float = 2.0,
    cor: str = "blue",
    tom_hz: int = 440,
    sem_audio: bool = False,
    silencios: tuple[float, float] | None = None,
    codec: str = "libx264",
    ruido: bool = False,
) -> Path:
    """Vídeo sintético pequeno (360x640) com um tom; silencios=(antes, depois) deixa o tom só no meio."""
    cmd = ["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"color=c={cor}:s=360x640:r=30:d={dur}"]
    if not sem_audio:
        if ruido:
            cmd += ["-f", "lavfi", "-i", f"anoisesrc=d={dur}:c=pink:r=48000:a=0.3"]
        elif silencios:
            a, d = silencios
            expr = f"sin(2*PI*{tom_hz}*t)*0.5*between(t,{a},{dur - d})"
            cmd += ["-f", "lavfi", "-i", f"aevalsrc='{expr}':s=48000:d={dur}"]
        else:
            cmd += ["-f", "lavfi", "-i", f"sine=f={tom_hz}:sample_rate=48000:d={dur}"]
    cmd += ["-c:v", codec, "-pix_fmt", "yuv420p", "-preset", "ultrafast"]
    if not sem_audio:
        cmd += ["-c:a", "aac", "-shortest"]
    subprocess.run(cmd + [str(destino)], check=True)
    return destino


@pytest.fixture
def video(tmp_path):
    def fazer(nome="v.mp4", **kw):
        return gerar_video(tmp_path / nome, **kw)

    return fazer

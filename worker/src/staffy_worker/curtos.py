"""Cortes curtos sem fala do avulso (08b), porte do `curtos.py` do protótipo (25/11): trechos sem fala escolhidos
pela imagem — movimento dela no centro sem a câmera tremer, nitidez, sem quadro escuro. A folha de contato de cada
curto passa depois pela mesma conferência dos outros vídeos (Claude)."""

import hashlib
import subprocess
from pathlib import Path

import cv2
import numpy as np

from staffy_worker import midia
from staffy_worker.transcrever import Palavra

FPS, W, H, GRID = 10, 180, 320, 0.5
MIN_S, MAX_S = 4.0, 9.0
FOLGA_FALA = 0.3
NOTA_MINIMA = 0.5
ESCURO = 25


def _sem_fala(palavras: list[Palavra], dur: float) -> list[tuple[float, float]]:
    livres, t = [], 0.0
    for w in sorted(palavras, key=lambda x: x.s):
        if w.s - FOLGA_FALA - t >= MIN_S:
            livres.append((t, w.s - FOLGA_FALA))
        t = max(t, w.e + FOLGA_FALA)
    if dur - t >= MIN_S:
        livres.append((t, dur))
    return livres


def _quadros(origem: Path, t0: float, t1: float) -> np.ndarray:
    p = subprocess.run(
        [midia.FFMPEG, "-v", "error", "-ss", f"{t0:.3f}", "-t", f"{t1 - t0:.3f}", "-i", str(origem),
         "-vf", f"fps={FPS},scale={W}:{H}", "-f", "rawvideo", "-pix_fmt", "gray", "-"],
        capture_output=True,
        check=True,
        timeout=600,
    )  # fmt: skip
    return np.frombuffer(p.stdout, np.uint8).reshape(-1, H, W)


def _analisar(fs: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """(bom por quadro, movimento dela por quadro) — critérios do protótipo + quadro escuro."""
    borda = np.zeros((H, W), bool)
    borda[:, : int(W * 0.18)] = borda[:, -int(W * 0.18) :] = True
    borda[: int(H * 0.12), :] = True
    centro = np.zeros((H, W), bool)
    centro[int(H * 0.1) : int(H * 0.95), int(W * 0.25) : int(W * 0.75)] = True
    cam, sub, nit, div, luz = [], [], [], [], []
    prev = fs[0]
    for f in fs:
        fl = cv2.calcOpticalFlowFarneback(prev, f, None, 0.5, 3, 15, 3, 5, 1.2, 0)
        mag = np.linalg.norm(fl, axis=2)
        mb = np.median(fl[borda], axis=0)
        dx, dy = np.gradient(fl[..., 0], axis=1), np.gradient(fl[..., 1], axis=0)
        cam.append(float(np.median(mag[borda])))
        sub.append(float(np.mean(np.linalg.norm(fl[centro] - mb, axis=1))))
        nit.append(float(cv2.Laplacian(f, cv2.CV_64F).var()))
        div.append(float(np.median((dx + dy)[centro])))
        luz.append(float(f.mean()))
        prev = f
    cam_, nit_, div_, luz_ = map(np.array, (cam, nit, div, luz))
    k = int(3 * FPS)
    camref = np.array([np.median(cam_[max(0, i - k) : i + k]) for i in range(len(cam_))])
    ruim = (
        (cam_ > np.maximum(2.0, camref * 2.5 + 1.0))
        | (np.abs(div_) > 0.06)
        | (nit_ < 0.45 * np.median(nit_))
        | (luz_ < ESCURO)
    )
    d = int(0.4 * FPS)  # mão na câmera / aproximação: alarga 0,4 s para os dois lados
    r2 = ruim.copy()
    for i in np.where(ruim)[0]:
        r2[max(0, i - d) : i + d + 1] = True
    return ~r2, np.array(sub)


def _nota(sub: np.ndarray) -> float:
    m = float(sub.mean()) if len(sub) else 0.0
    return float(np.clip(m, 0, 5)) - (2.0 if m < 0.8 else 0.0)


def achar_curtos(origem: Path, palavras: list[Palavra], n_max: int = 2, semente: str = "") -> list[tuple[float, float]]:
    """Até `n_max` trechos de 4–9 s sem fala, sem sobreposição, na ordem do vídeo. Mesma entrada → mesmo resultado
    (a `semente` só desempata notas iguais)."""
    dur = midia.sonda(Path(origem)).duracao_v
    cands: list[tuple[float, float, float]] = []
    for a, b in _sem_fala(palavras, dur):
        fs = _quadros(Path(origem), a, b)
        if len(fs) < MIN_S * FPS:
            continue
        bom, sub = _analisar(fs)
        i = 0
        while i < len(bom):
            if not bom[i]:
                i += 1
                continue
            j = i
            while j < len(bom) and bom[j]:
                j += 1
            ts, te = np.ceil((a + i / FPS) / GRID) * GRID, np.floor((a + j / FPS) / GRID) * GRID
            t = ts
            while te - t >= MIN_S:
                fim = min(te, t + MAX_S)
                i0, i1 = int(round((t - a) * FPS)), int(round((fim - a) * FPS))
                cands.append((round(float(t), 2), round(float(fim), 2), _nota(sub[i0:i1])))
                t = fim
            i = j
    cands = [c for c in cands if c[2] >= NOTA_MINIMA]
    desempate = lambda c: hashlib.sha1(f"{semente}:{c[0]}".encode()).hexdigest()  # noqa: E731 — estável entre execuções
    cands.sort(key=lambda c: (-c[2], desempate(c), c[0]))
    escolhidos: list[tuple[float, float]] = []
    for s, e, _ in cands:
        if len(escolhidos) >= n_max:
            break
        if all(e <= x or s >= y for x, y in escolhidos):
            escolhidos.append((s, e))
    return sorted(escolhidos)

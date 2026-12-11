from pathlib import Path

import staffy_worker.promax as pm


def test_regras_tem_historia():
    regras = (Path(pm.__file__).parent / "REGRAS_AGENTE.md").read_text()
    assert "## História do vídeo" in regras
    assert "mostra → detalhe → prova → preço" in regras
    assert "nunca deixe de entregar" in regras

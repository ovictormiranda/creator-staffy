from pathlib import Path

LIMITE = 350


def test_nenhum_arquivo_do_worker_passa_de_350_linhas():
    raiz = Path(__file__).parent.parent / "src"
    grandes = [str(p) for p in raiz.rglob("*.py") if len(p.read_text().splitlines()) > LIMITE]
    assert grandes == []

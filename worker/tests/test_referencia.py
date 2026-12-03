from staffy_worker.referencia import comparar_bordas


def test_comparar_bordas_casa_pelo_texto():
    nossos = [
        {"texto": "Esse vestido é lindo demais", "s": 1.00, "e": 3.00},
        {"texto": "O tecido é leve", "s": 5.0, "e": 7.0},
    ]
    dela = [{"texto": "Esse vestido é lindo demais!", "s": 1.05, "e": 3.02}, {"texto": "O tecido é leve", "s": 5.2, "e": 7.0},
            {"texto": "Outra coisa nada a ver", "s": 9, "e": 10}]  # fmt: skip
    r = comparar_bordas(nossos, dela)
    assert r == {"itens_dela": 3, "casados": 2, "bordas_ate_007s": 1, "pior_s": 0.2}


def test_instalar_seco_mostra_o_plist_com_os_caminhos():
    import subprocess
    from pathlib import Path

    raiz = Path(__file__).parent.parent
    r = subprocess.run(["bash", str(raiz / "scripts/instalar.sh"), "--seco"], capture_output=True, text=True)
    assert r.returncode == 0
    assert "staffy-worker rodar" in r.stdout and str(raiz) in r.stdout and "__" not in r.stdout
    assert "_secrets/credentials.env" in r.stdout and "dados/worker/worker.log" in r.stdout

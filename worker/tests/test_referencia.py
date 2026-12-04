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
    assert "staffy-worker rodar" in r.stdout and "__" not in r.stdout
    # fora de Documentos: o macOS não deixa o launchd ler lá
    assert "Library/Application Support/CreatorStaffy/worker" in r.stdout
    assert (
        "Application Support/CreatorStaffy/credentials.env" in r.stdout and "CreatorStaffy/logs/worker.log" in r.stdout
    )
    assert "_secrets" not in r.stdout


def test_referencia_por_nivel_le_o_plano_guardado_e_mostra_custo(tmp_path, monkeypatch):
    import json
    from types import SimpleNamespace

    from staffy_worker import referencia as ref
    from staffy_worker.job import Deps

    monkeypatch.setattr(ref, "CREATOROS", tmp_path)
    (tmp_path / "videos-raw/2026-12-03").mkdir(parents=True)
    (tmp_path / "videos-raw/2026-12-03/33a4a6cd49604890bcb12687df66df56.MOV").write_bytes(b"x")
    vistos = {}

    def processar(job, d):
        vistos["job"] = job
        p = d.work_dir / "_planos" / f"{job['id']}-0"
        p.mkdir(parents=True)
        (p / "estado.json").write_text(json.dumps({"conferir": []}))
        d.banco.etapa(job["id"], "agente", {})
        d.banco.publicar(job, "pronto", [{}] * 3, {"custo_ia_usd": 3.2, "agente": {"parou": None, "entregues": 30}})

    monkeypatch.setattr(ref, "processar_job", processar)
    cfg = SimpleNamespace(work_dir=tmp_path / "w")
    deps = Deps(banco=None, r2=None, ia=None, whisper=lambda: None, ver=lambda t, e: None, work_dir=tmp_path / "w")
    assert ref.rodar_referencia("regata", cfg, deps, nivel="pro_max") == 0
    assert vistos["job"]["nivel"] == "pro_max" and vistos["job"]["id"] == "regata-pro_max"
    rel = json.loads((tmp_path / "w" / "referencia" / "regata-pro_max.json").read_text())
    assert (
        rel["nivel"] == "pro_max"
        and rel["custo_ia_usd"] == 3.2
        and "agente" in rel["tempos_s"]
        and rel["status"] == "pronto"
    )

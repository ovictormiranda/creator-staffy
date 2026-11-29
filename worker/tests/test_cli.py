import subprocess
import sys

from staffy_worker.cli import main


def test_check_config_sem_env_sai_com_2():
    resultado = subprocess.run(
        [sys.executable, "-m", "staffy_worker.cli", "check-config"],
        env={},
        capture_output=True,
        text=True,
    )
    assert resultado.returncode == 2
    assert "Faltam variáveis: " in resultado.stderr
    assert "Traceback" not in resultado.stderr


def test_version(capsys):
    assert main(["version"]) == 0
    assert capsys.readouterr().out.strip() == "0.1.0"

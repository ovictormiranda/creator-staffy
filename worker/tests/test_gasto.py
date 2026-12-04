import os
import time
from datetime import UTC, datetime

from staffy_worker.gasto import avisar_gasto, gasto_do_mes

AGORA = datetime(2026, 12, 4, 18, 0, tzinfo=UTC)


class B:
    def __init__(self, custos):
        self.custos, self.pedidos = custos, []

    def ler(self, tabela, params):
        self.pedidos.append((tabela, params))
        return [{"custo_ia_usd": c} for c in self.custos]


def test_gasto_do_mes_soma_desde_o_dia_1_em_sao_paulo():
    b = B([10, "2.5", None])
    assert gasto_do_mes(b, AGORA) == 12.5
    tabela, p = b.pedidos[0]
    assert tabela == "jobs" and p["created_at"] == "gte.2026-12-01T03:00:00+00:00" and p["select"] == "custo_ia_usd"


def test_avisar_gasto_so_quando_passou():
    assert avisar_gasto(B([60]), 55, AGORA) == "IA no mês: US$ 60.00 (limite US$ 55.00)"
    assert avisar_gasto(B([40]), 55, AGORA) is None


def test_limpar_guarda_os_json_de_decisao_e_apaga_planos_velhos(tmp_path):
    from staffy_worker.job import limpar
    from staffy_worker.pasta import Pasta

    p = Pasta(tmp_path / "w", "job9-0")
    p.marcar("itens", {"x": 1})
    (p.dir / "trechos").mkdir()
    (p.dir / "trechos" / "c000.mp4").write_bytes(b"v")
    (p.dir / "revisor").mkdir()
    (p.dir / "revisor" / "A-1.jpg").write_bytes(b"j")
    velho = tmp_path / "w" / "_planos" / "job-antigo"
    velho.mkdir(parents=True)
    antigo = time.time() - 31 * 86400
    os.utime(velho, (antigo, antigo))
    limpar(p, tmp_path / "w" / "_planos")
    guardado = tmp_path / "w" / "_planos" / "job9-0"
    assert (
        (guardado / "estado.json").exists() and not list(guardado.rglob("*.mp4")) and not list(guardado.rglob("*.jpg"))
    )
    assert not p.dir.exists() and not velho.exists()

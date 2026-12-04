"""08c: quanto a IA custou no mês (custo_ia_usd dos jobs) e o aviso para o Victor quando passa do limite."""

from datetime import datetime
from zoneinfo import ZoneInfo

SP = ZoneInfo("America/Sao_Paulo")


def gasto_do_mes(banco, agora: datetime) -> float:
    ini = agora.astimezone(SP).replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    linhas = banco.ler(
        "jobs", {"select": "custo_ia_usd", "created_at": f"gte.{ini.astimezone(ZoneInfo('UTC')).isoformat()}"}
    )
    return round(sum(float(x.get("custo_ia_usd") or 0) for x in linhas), 4)


def avisar_gasto(banco, limite_usd: float, agora: datetime) -> str | None:
    g = gasto_do_mes(banco, agora)
    return f"IA no mês: US$ {g:.2f} (limite US$ {limite_usd:.2f})" if g > limite_usd else None

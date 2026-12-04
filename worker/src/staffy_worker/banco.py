"""Supabase pela API REST (PostgREST) com a chave de serviço: fila, etapas, publicação e leituras."""

from typing import Any

import httpx


class Banco:
    def __init__(self, url: str, chave: str, cliente: httpx.Client | None = None):
        self.base = url.rstrip("/") + "/rest/v1"
        self.http = cliente or httpx.Client(timeout=60)
        self.cab = {"apikey": chave, "Content-Type": "application/json"}
        if not chave.startswith("sb_"):  # chave antiga (JWT service_role) vai também no Authorization;
            self.cab["Authorization"] = f"Bearer {chave}"  # a nova (sb_secret_…) só no apikey, senão é recusada

    def rpc(self, nome: str, args: dict[str, Any]) -> Any:
        r = self.http.post(f"{self.base}/rpc/{nome}", json=args, headers=self.cab)
        r.raise_for_status()
        return r.json() if r.content else None

    def ler(self, tabela: str, params: dict[str, str]) -> list[dict]:
        r = self.http.get(f"{self.base}/{tabela}", params=params, headers=self.cab)
        r.raise_for_status()
        return r.json()

    def inserir(self, tabela: str, linha: dict[str, Any]) -> dict:
        r = self.http.post(f"{self.base}/{tabela}", json=linha, headers={**self.cab, "Prefer": "return=representation"})
        r.raise_for_status()
        return r.json()[0]

    def atualizar(self, tabela: str, filtros: dict[str, str], valores: dict[str, Any]) -> int:
        """PATCH com os filtros do PostgREST; devolve quantas linhas mudaram."""
        r = self.http.patch(f"{self.base}/{tabela}", params=filtros, json=valores,
                            headers={**self.cab, "Prefer": "return=representation"})  # fmt: skip
        r.raise_for_status()
        return len(r.json())

    # fila
    def claim(self, worker: str) -> dict | None:
        r = self.rpc("claim_job", {"p_worker": worker})
        return r[0] if isinstance(r, list) and r else None

    def sinal(self, worker: str, versao: str) -> None:
        self.rpc("worker_sinal", {"p_worker": worker, "p_versao": versao})

    def etapa(self, job_id: str, etapa: str, log: dict | None = None) -> None:
        self.rpc("job_etapa", {"p_job": job_id, "p_etapa": etapa, "p_log": log or {}})

    def progresso(self, job_id: str, dados: dict) -> None:
        self.rpc("job_progresso", {"p_job": job_id, "p_progresso": dados})

    def falhou(self, job_id: str, motivo: str, definitivo: bool) -> str:
        return self.rpc("job_falhou", {"p_job": job_id, "p_motivo": motivo[:500], "p_definitivo": definitivo})

    def publicar(self, job_id: str, status: str, videos: list[dict], resumo: dict) -> int:
        return self.rpc(
            "publicar_videos", {"p_job": job_id, "p_status": status, "p_videos": videos, "p_resumo": resumo}
        )

    # leituras
    def sessao(self, sessao_id: str) -> dict:
        r = self.ler("sessoes", {"id": f"eq.{sessao_id}", "select": "*"})
        return r[0]

    def brutos(self, sessao_id: str) -> list[dict]:
        return self.ler(
            "brutos",
            {
                "sessao_id": f"eq.{sessao_id}",
                "status": "eq.enviado",
                "deleted_at": "is.null",
                "na_lixeira_em": "is.null",
                "order": "ordem",
                "select": "id,nome,r2_key,tamanho_bytes,meta,created_at,updated_at",
            },
        )

    def produto(self, produto_id: str | None) -> dict | None:
        if not produto_id:
            return None
        r = self.ler("produtos", {"id": f"eq.{produto_id}", "select": "id,nome,nicho,dados"})
        return r[0] if r else None

    def roteiro(self, produto_id: str | None) -> dict | None:
        if not produto_id:
            return None
        r = self.ler(
            "roteiros",
            {
                "produto_id": f"eq.{produto_id}",
                "deleted_at": "is.null",
                "order": "updated_at.desc",
                "limit": "1",
                "select": "conteudo",
            },
        )
        return r[0]["conteudo"] if r else None

    def eventos_texto(self, creator_id: str, limite: int = 40) -> list[dict]:
        return self.ler(
            "eventos",
            {
                "creator_id": f"eq.{creator_id}",
                "alvo_tipo": "eq.video",
                "tipo": "in.(editar,reprovar)",
                "order": "criado_em.desc",
                "limit": str(limite),
                "select": "tipo,antes,depois,motivo",
            },
        )

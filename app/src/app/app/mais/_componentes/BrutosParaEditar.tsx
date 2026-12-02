"use client";

import { useState } from "react";
import { Button, Card } from "@/design-system";
import { tamanhoLegivel } from "@/lib/preparacao/brutos";
import type { PedidoNaFila } from "@/lib/preparacao/fila";

const quando = (iso: string) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/** Até o worker (plano 08): o operador baixa os brutos mandados para edição e tira da fila depois de editar no Mac. */
export function BrutosParaEditar({ pedidos: iniciais }: { pedidos: PedidoNaFila[] }) {
  const [pedidos, setPedidos] = useState(iniciais);
  const [erro, setErro] = useState("");
  async function editado(jobId: string) {
    setErro("");
    const r = await fetch("/api/sessao/editado", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jobId }) }).catch(() => null);
    if (r?.ok) setPedidos((xs) => xs.filter((x) => x.jobId !== jobId));
    else setErro("Não consegui marcar agora. Tente de novo.");
  }
  return (
    <Card>
      <h2 className="h3">Brutos para editar</h2>
      {pedidos.length === 0 ? (
        <p className="body-sm fila-vazia">Nada esperando edição.</p>
      ) : (
        <ul className="fila">
          {pedidos.map((p) => (
            <li key={p.jobId}>
              <b>{p.produto}</b>
              <span className="caption">
                {quando(p.criadoEm)} · {p.detalhe}
              </span>
              <ul className="fila-brutos">
                {p.brutos.map((b) => (
                  <li key={b.id}>
                    <a className="cs-btn cs-btn-secondary cs-btn-sm" href={`/api/media/bruto/${b.id}?baixar=1`} aria-label={`Baixar ${b.nome}`}>
                      Baixar
                    </a>
                    <span className="body-sm">
                      {b.nome} · {tamanhoLegivel(b.tamanho)}
                    </span>
                  </li>
                ))}
              </ul>
              <Button size="sm" variant="primary" onClick={() => editado(p.jobId)}>
                Marcar como editado
              </Button>
            </li>
          ))}
        </ul>
      )}
      {erro ? <p className="prep-aviso" role="alert">{erro}</p> : null}
    </Card>
  );
}

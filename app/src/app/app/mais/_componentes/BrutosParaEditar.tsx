"use client";

import { useState } from "react";
import { Button, Card } from "@/design-system";
import { tamanhoLegivel } from "@/lib/preparacao/brutos";
import { estadoDoJob } from "@/lib/jobs/estado";
import type { PedidoNaFila } from "@/lib/preparacao/fila";

const quando = (iso: string) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/**
 * Pedidos de edição: o estado da edição automática (08a), o log e os vídeos barrados. Plano B: o operador baixa
 * os brutos, edita no Mac e marca como editado (na fila ou quando precisa de ajuda).
 */
export function BrutosParaEditar({ pedidos: iniciais, sinalEm = null, agoraIso }: { pedidos: PedidoNaFila[]; sinalEm?: string | null; agoraIso: string }) {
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
              <a className="caption" href={`/app/sessao/${p.sessaoId}`}>
                Abrir a sessão
              </a>
              <span className="caption">
                {quando(p.criadoEm)} · {p.detalhe}
              </span>
              {(() => {
                const e = estadoDoJob({ status: p.status, etapa: p.etapa }, sinalEm ? new Date(sinalEm) : null, new Date(agoraIso));
                return e ? <span className="body-sm">{e.rotulo === "Precisa de ajuda: o Victor foi avisado." ? "Precisa de ajuda" : e.rotulo}{e.detalhe ? ` · ${e.detalhe}` : ""}</span> : null;
              })()}
              {p.log.length ? (
                <details>
                  <summary className="caption">Log</summary>
                  <ul className="fila-log">
                    {p.log.map((l, i) => (
                      <li key={i} className="caption">
                        {l}
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
              {p.barrados.length ? (
                <ul className="fila-log">
                  {p.barrados.map((b) => (
                    <li key={b.n} className="caption">
                      Vídeo {b.n} barrado: {b.motivo}
                    </li>
                  ))}
                </ul>
              ) : null}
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
              {p.status !== "processando" ? (
                <Button size="sm" variant="primary" onClick={() => editado(p.jobId)}>
                  Marcar como editado
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {erro ? <p className="prep-aviso" role="alert">{erro}</p> : null}
    </Card>
  );
}

"use client";

import { duracao, ETAPAS_TRABALHO, ROTULO_ETAPA_TRABALHO, type TotalDia } from "@/lib/trabalho/blocos";

/** 23: "Trabalhado" do período, com a divisão por etapa. */
export function ResumoTrabalho({ total, periodo }: { total: TotalDia; periodo: "no dia" | "na semana" | "no mês" }) {
  const partes = ETAPAS_TRABALHO.filter((e) => total[e] >= 60_000).map((e) => `${ROTULO_ETAPA_TRABALHO[e]} ${duracao(total[e])}`);
  return (
    <section className="ag-trabalho" aria-label="Trabalhado">
      <span className="caption">Trabalhado {periodo}</span>
      {total.total >= 60_000 ? (
        <>
          <b className="ag-trabalho-total">{duracao(total.total)}</b>
          <span className="caption">{partes.join(" · ")}</span>
        </>
      ) : (
        <span className="body-sm">Nenhuma hora registrada.</span>
      )}
    </section>
  );
}

/** Total de um dia na grade (Semana, Mês e Esta semana); some abaixo de 1 minuto. */
export function HorasDoDia({ dia, ms }: { dia: string; ms: number }) {
  if (ms < 60_000) return null;
  const rotulo = duracao(ms);
  return (
    <span className="ag-horas-dia caption">
      <span aria-hidden="true">{rotulo}</span>
      <span className="sr-only">{`Trabalhado em ${dia.slice(8)}/${dia.slice(5, 7)}: ${rotulo}`}</span>
    </span>
  );
}

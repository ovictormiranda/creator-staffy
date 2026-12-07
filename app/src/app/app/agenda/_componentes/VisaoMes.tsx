"use client";

import type { ItemJson } from "@/lib/agenda/json";
import { partesLocais, somarDias } from "@/lib/agenda/tempo";
import { SEMANA_CURTA } from "../../_componentes/rotulos";
import type { TotalDia } from "@/lib/trabalho/blocos";
import { HorasDoDia } from "./Trabalho";
import { classesItem } from "./VisaoSemana";

interface Props {
  inicio: string;
  fim: string;
  mes: string;
  itens: ItemJson[];
  agora: Date;
  aoAbrir(i: ItemJson): void;
  aoDia(dia: string): void;
  horas?: Record<string, TotalDia>;
}

/** Mês em grade de semanas; até 3 compromissos por dia e "+n" para o resto. */
export function VisaoMes({ inicio, fim, mes, itens, agora, aoAbrir, aoDia, horas = {} }: Props) {
  const dias: string[] = [];
  for (let d = inicio; d <= fim; d = somarDias(d, 1)) dias.push(d);
  const hoje = partesLocais(agora).dia;
  return (
    <div className="ag-mes" role="grid" aria-label="Mês">
      {[1, 2, 3, 4, 5, 6, 0].map((i) => (
        <div key={i} className="ag-cab">
          {SEMANA_CURTA[i]}
        </div>
      ))}
      {dias.map((d) => {
        const doDia = itens.filter((i) => i.dia === d);
        return (
          <div key={d} className={`ag-mes-dia ${d.slice(0, 7) !== mes ? "ag-fora" : ""}`} aria-current={d === hoje ? "date" : undefined}>
            <button type="button" className="ag-mes-num" onClick={() => aoDia(d)} aria-label={`Ver o dia ${d.split("-").reverse().join("/")}`}>
              {Number(d.slice(8))}
            </button>
            <HorasDoDia dia={d} ms={horas[d]?.total ?? 0} />
            {doDia.slice(0, 3).map((i) => (
              <button key={i.chave} type="button" className={classesItem(i, agora)} onClick={() => aoAbrir(i)}>
                {i.titulo}
              </button>
            ))}
            {doDia.length > 3 ? (
              <button type="button" className="ag-mais caption" onClick={() => aoDia(d)}>
                +{doDia.length - 3}
              </button>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

"use client";

import { Button } from "@/design-system";
import type { ItemJson } from "@/lib/agenda/json";
import { hora } from "../../_componentes/rotulos";
import { classesItem } from "./VisaoSemana";

/** Dia em lista, na ordem dos horários. */
export function VisaoDia({ dia, itens, agora, aoAbrir, aoCriar }: { dia: string; itens: ItemJson[]; agora: Date; aoAbrir(i: ItemJson): void; aoCriar(dia: string, hora: string): void }) {
  const doDia = itens.filter((i) => i.dia === dia);
  return (
    <div className="ag-dia">
      {doDia.length === 0 ? <p className="body-sm" style={{ color: "var(--muted)" }}>Nada marcado neste dia.</p> : null}
      {doDia.map((i) => (
        <button key={i.chave} type="button" className={`${classesItem(i, agora)} ag-dia-item`} onClick={() => aoAbrir(i)}>
          <span className="ag-bloco-hora">{i.inicio && !i.diaInteiro ? `${hora(i.inicio)}–${hora(i.fim)}` : "dia todo"}</span>
          <span>{i.titulo}</span>
          <span className="caption">{i.status ?? ""}</span>
        </button>
      ))}
      <Button size="auto" variant="ghost" icon="plus" onClick={() => aoCriar(dia, "09:00")}>
        Adicionar neste dia
      </Button>
    </div>
  );
}

"use client";

import type { ItemJson } from "@/lib/agenda/json";
import { partesLocais, somarDias } from "@/lib/agenda/tempo";
import type { TotalDia } from "@/lib/trabalho/blocos";
import { classeTipo, hora, SEMANA_CURTA } from "../../_componentes/rotulos";
import { HorasDoDia } from "./Trabalho";

export const HORA_INICIO = 6;
export const HORA_FIM = 24;
export const PX_HORA = 48;

const minutos = (iso: string) => {
  const [h, m] = partesLocais(new Date(iso)).hora.split(":").map(Number);
  return h * 60 + m;
};

export function posicao(i: ItemJson): { top: string; height: string } {
  const ini = Math.max(minutos(i.inicio!), HORA_INICIO * 60);
  const fimDia = partesLocais(new Date(i.fim!)).dia !== i.dia ? HORA_FIM * 60 : minutos(i.fim!);
  const fim = Math.max(fimDia, ini + 20);
  return { top: `calc(${((ini / 60 - HORA_INICIO) * PX_HORA)}px)`, height: `calc(${((fim - ini) / 60) * PX_HORA}px)` };
}

export const classesItem = (i: ItemJson, agora: Date) => {
  const agoraNele = !!i.inicio && !!i.fim && new Date(i.inicio) <= agora && agora < new Date(i.fim) && !i.status;
  return ["ag-bloco", agoraNele ? "ag-agora" : classeTipo(i.tipo), i.status === "cancelado" || (i.status === "adiado" && !i.movida) ? "ag-riscado" : ""].join(" ");
};

interface Props {
  segunda: string;
  itens: ItemJson[];
  agora: Date;
  aoAbrir(i: ItemJson): void;
  aoCriar(dia: string, hora: string): void;
  horas?: Record<string, TotalDia>;
}

/** Semana em colunas por dia, com horas de 6h à meia-noite (estilo Google Agenda). */
export function VisaoSemana({ segunda, itens, agora, aoAbrir, aoCriar, horas: trabalhado = {} }: Props) {
  const dias = Array.from({ length: 7 }, (_, i) => somarDias(segunda, i));
  const hoje = partesLocais(agora).dia;
  const horas = Array.from({ length: HORA_FIM - HORA_INICIO }, (_, i) => HORA_INICIO + i);
  return (
    <div className="ag-semana" role="grid" aria-label="Semana">
      <div className="ag-cab" />
      {dias.map((d) => (
        <div key={d} className="ag-cab" aria-current={d === hoje ? "date" : undefined}>
          {SEMANA_CURTA[(dias.indexOf(d) + 1) % 7]} <b>{Number(d.slice(8))}</b>
          <HorasDoDia dia={d} ms={trabalhado[d]?.total ?? 0} />
        </div>
      ))}
      <div className="ag-todo-dia-rotulo caption">dia todo</div>
      {dias.map((d) => (
        <div key={d} className="ag-todo-dia">
          {itens
            .filter((i) => i.dia === d && (!i.inicio || i.diaInteiro))
            .map((i) => (
              <button key={i.chave} type="button" className={classesItem(i, agora)} onClick={() => aoAbrir(i)}>
                {i.titulo}
              </button>
            ))}
        </div>
      ))}
      <div className="ag-horas" style={{ height: (HORA_FIM - HORA_INICIO) * PX_HORA }}>
        {horas.map((h) => (
          <span key={h} style={{ height: PX_HORA }}>
            {h}h
          </span>
        ))}
      </div>
      {dias.map((d) => (
        <div
          key={d}
          data-dia={d}
          className="ag-coluna"
          style={{ height: (HORA_FIM - HORA_INICIO) * PX_HORA }}
          onClick={(e) => {
            if (e.target !== e.currentTarget) return;
            const y = e.nativeEvent.offsetY;
            const h = Math.min(HORA_FIM - 1, HORA_INICIO + Math.floor(y / PX_HORA));
            aoCriar(d, `${String(h).padStart(2, "0")}:00`);
          }}
        >
          {itens
            .filter((i) => i.dia === d && i.inicio && !i.diaInteiro)
            .map((i) => (
              <button key={i.chave} type="button" className={classesItem(i, agora)} style={posicao(i)} onClick={() => aoAbrir(i)}>
                <span className="ag-bloco-hora">{hora(i.inicio)}</span> {i.titulo}
              </button>
            ))}
        </div>
      ))}
    </div>
  );
}

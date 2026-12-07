"use client";

import { Button } from "@/design-system";
import type { ItemJson } from "@/lib/agenda/json";
import { duracao, juntarBlocos, porDia, ROTULO_ETAPA_TRABALHO, type Bloco } from "@/lib/trabalho/blocos";
import { hora } from "../../_componentes/rotulos";
import { classesItem } from "./VisaoSemana";

const iso = (ms: number) => new Date(ms).toISOString();
const maiuscula = (t: string) => t[0].toUpperCase() + t.slice(1);

/** Dia em lista, na ordem dos horários: compromissos e (23) o que ela fez. */
export function VisaoDia({ dia, itens, agora, aoAbrir, aoCriar, blocos = [], nomes = {} }: { dia: string; itens: ItemJson[]; agora: Date; aoAbrir(i: ItemJson): void; aoCriar(dia: string, hora: string): void; blocos?: Bloco[]; nomes?: Record<string, string> }) {
  const doDia = itens.filter((i) => i.dia === dia);
  const blocosDoDia = blocos.filter((b) => porDia([b], dia, dia)[dia].total > 0);
  // compromisso de gravação ligado a uma sessão mostra o tempo gravado; esses blocos de gravação não repetem
  const ligadas = new Set(doDia.map((i) => i.sessaoId).filter((x): x is string => !!x));
  const daGravacao = (b: Bloco) => b.etapa === "gravacao" && ligadas.has(b.sessaoId);
  const feito = (sessaoId: string) => porDia(blocosDoDia.filter((b) => daGravacao(b) && b.sessaoId === sessaoId), dia, dia)[dia].total;
  const soltos = juntarBlocos(blocosDoDia.filter((b) => !daGravacao(b)));
  const linhas = [
    ...doDia.map((i) => ({ chave: i.chave, quando: i.inicio && !i.diaInteiro ? Date.parse(i.inicio) : 0, item: i, bloco: null as Bloco | null })),
    ...soltos.map((b, n) => ({ chave: `t${n}`, quando: b.inicio, item: null as ItemJson | null, bloco: b })),
  ].sort((a, b) => a.quando - b.quando);
  return (
    <div className="ag-dia">
      {linhas.length === 0 ? <p className="body-sm" style={{ color: "var(--muted)" }}>Nada marcado neste dia.</p> : null}
      {linhas.map(({ chave, item: i, bloco: b }) =>
        i ? (
          <button key={chave} type="button" className={`${classesItem(i, agora)} ag-dia-item`} onClick={() => aoAbrir(i)}>
            <span className="ag-bloco-hora">{i.inicio && !i.diaInteiro ? `${hora(i.inicio)}–${hora(i.fim)}` : "dia todo"}</span>
            <span>{i.titulo}</span>
            <span className="caption">{[i.status, i.sessaoId && feito(i.sessaoId) >= 60_000 ? `feito · ${duracao(feito(i.sessaoId))}` : null].filter(Boolean).join(" · ")}</span>
          </button>
        ) : b ? (
          <div key={chave} className="ag-bloco ag-feito ag-dia-item">
            <span className="ag-bloco-hora">{`${hora(iso(b.inicio))}–${hora(iso(b.fim))}`}</span>
            <span>{`${maiuscula(ROTULO_ETAPA_TRABALHO[b.etapa])} · ${(b.produtoId && nomes[b.produtoId]) || "Vídeo avulso"}`}</span>
            <span className="caption">{b.aproximado ? "feito · aproximado" : "feito"}</span>
          </div>
        ) : null,
      )}
      <Button size="auto" variant="ghost" icon="plus" onClick={() => aoCriar(dia, "09:00")}>
        Adicionar neste dia
      </Button>
    </div>
  );
}

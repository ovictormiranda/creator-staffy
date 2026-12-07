"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, IconButton, SegmentedControl } from "@/design-system";
import type { ItemJson } from "@/lib/agenda/json";
import { FichaCompromisso, type NovoCompromisso } from "../../_componentes/FichaCompromisso";
import { MESES } from "../../_componentes/rotulos";
import { useAgora } from "../../_componentes/useAgora";
import { porDia, somar, type Bloco } from "@/lib/trabalho/blocos";
import { ResumoTrabalho } from "./Trabalho";
import { VisaoDia } from "./VisaoDia";
import { VisaoMes } from "./VisaoMes";
import { VisaoSemana } from "./VisaoSemana";

export type Visao = "dia" | "semana" | "mes";
interface Props {
  visao: Visao;
  /** o endereço já pediu uma visão (?visao=…) */
  visaoNoEndereco: boolean;
  dia: string;
  inicio: string;
  fim: string;
  anterior: string;
  proximo: string;
  hoje: string;
  agoraIso: string;
  itens: ItemJson[];
  produtos: { id: string; nome: string }[];
  podeEditar: boolean;
  /** 23: horas trabalhadas do período e o nome de cada produto. */
  trabalho?: { blocos: Bloco[]; nomes: Record<string, string> };
}

export function AgendaVista(p: Props) {
  const router = useRouter();
  const agora = useAgora(p.agoraIso);
  const [ficha, setFicha] = useState<{ item?: ItemJson; novo?: NovoCompromisso } | null>(null);
  const ir = (visao: Visao, dia: string) => router.push(`/app/agenda?visao=${visao}&dia=${dia}`);
  const { visaoNoEndereco, dia: diaAtual } = p;
  useEffect(() => {
    // no celular a Semana espreme 3 dias: sem visão pedida no endereço, abre no Dia
    if (!visaoNoEndereco && window.matchMedia?.("(max-width: 719px)").matches) router.replace(`/app/agenda?visao=dia&dia=${diaAtual}`);
  }, [visaoNoEndereco, diaAtual, router]);
  const [a, m, d] = p.dia.split("-").map(Number);
  const titulo = p.visao === "dia" ? `${d} de ${MESES[m - 1]}` : `${MESES[m - 1][0].toUpperCase()}${MESES[m - 1].slice(1)} de ${a}`;
  const trabalho = p.trabalho ?? { blocos: [], nomes: {} };
  const horas = porDia(trabalho.blocos, p.inicio, p.fim);
  const diasDoPeriodo = p.visao === "dia" ? [p.dia] : p.visao === "mes" ? Object.keys(horas).filter((d) => d.startsWith(p.dia.slice(0, 7))) : Object.keys(horas);
  const totalPeriodo = somar(diasDoPeriodo.map((d) => horas[d] ?? porDia(trabalho.blocos, d, d)[d]));
  const abrir = (i: ItemJson) => (i.origem === "compromisso" ? setFicha({ item: i }) : undefined);
  const criar = (dia: string, hora: string) => (p.podeEditar ? setFicha({ novo: { tipo: "treino", dia, hora } }) : undefined);
  return (
    <>
      <div className="ag-topo">
        <h1 className="h1">{titulo}</h1>
        <div className="ag-controles">
          <SegmentedControl
            label="Visão"
            value={p.visao}
            onChange={(v) => ir(v as Visao, p.dia)}
            options={[
              { value: "dia", label: "Dia" },
              { value: "semana", label: "Semana" },
              { value: "mes", label: "Mês" },
            ]}
          />
          <div className="ag-navegar">
            <IconButton icon="chevronLeft" label="Anterior" size="auto" onClick={() => ir(p.visao, p.anterior)} />
            <Button size="auto" onClick={() => ir(p.visao, p.hoje)}>
              Hoje
            </Button>
            <IconButton icon="chevronRight" label="Próximo" size="auto" onClick={() => ir(p.visao, p.proximo)} />
          </div>
          {p.podeEditar ? (
            <Button size="auto" variant="accent" icon="plus" onClick={() => criar(p.dia, "09:00")}>
              Compromisso
            </Button>
          ) : null}
        </div>
      </div>
      <div className="ag-legenda caption">
        <span><i className="ag-gravacao" />gravação</span>
        <span><i className="ag-live" />live</span>
        <span><i className="ag-rotina" />rotina</span>
        <span><i className="ag-agora" />agora</span>
        <span><s>adiado ou cancelado</s></span>
      </div>
      <ResumoTrabalho total={totalPeriodo} periodo={p.visao === "dia" ? "no dia" : p.visao === "semana" ? "na semana" : "no mês"} />
      {p.visao === "semana" ? (
        <div className="ag-rolagem">
          <VisaoSemana segunda={p.inicio} itens={p.itens} agora={agora} aoAbrir={abrir} aoCriar={criar} horas={horas} />
        </div>
      ) : p.visao === "mes" ? (
        <VisaoMes inicio={p.inicio} fim={p.fim} mes={p.dia.slice(0, 7)} itens={p.itens} agora={agora} aoAbrir={abrir} aoDia={(dia) => ir("dia", dia)} horas={horas} />
      ) : (
        <VisaoDia dia={p.dia} itens={p.itens} agora={agora} aoAbrir={abrir} aoCriar={criar} blocos={trabalho.blocos} nomes={trabalho.nomes} />
      )}
      {ficha ? <FichaCompromisso key={ficha.item?.chave ?? "novo"} aberto item={ficha.item} novo={ficha.novo} produtos={p.produtos} agora={agora} aoFechar={() => setFicha(null)} podeEditar={p.podeEditar} /> : null}
    </>
  );
}

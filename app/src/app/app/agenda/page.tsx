import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { carregarItens } from "@/lib/agenda/consultas";
import { ehDia, periodoDaVisao } from "@/lib/agenda/visao";
import { hojeLocal } from "@/lib/agenda/tempo";
import { consultasHoje } from "@/lib/estudio/consultas";
import { montarProdutos } from "@/lib/estudio/hoje";
import { creatorAtual } from "@/lib/estudio/servidor";
import { trabalhoDoPeriodo } from "@/lib/trabalho/consultas";
import { AgendaVista, type Visao } from "./_componentes/AgendaVista";

export const metadata: Metadata = { title: "Agenda", robots: { index: false, follow: false } };

async function Conteudo({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const sp = await searchParams;
  const creator = await creatorAtual();
  if (!creator) return null;
  const agora = new Date();
  const hoje = hojeLocal(agora);
  const visao: Visao = sp.visao === "dia" || sp.visao === "mes" ? sp.visao : "semana";
  const dia = ehDia(sp.dia) ? sp.dia : hoje;
  const p = periodoDaVisao(visao, dia);
  const [itens, dados, blocos] = await Promise.all([carregarItens(creator.id, p.inicio, p.fim), consultasHoje(creator.id), trabalhoDoPeriodo(creator.id, p.inicio, p.fim)]);
  const nomes = Object.fromEntries(dados.produtos.map((x) => [x.id, x.nome]));
  const produtos = montarProdutos(dados.produtos, dados.amostras, dados.sessoes, dados.videos).map((x) => ({ id: x.id, nome: x.nome }));
  return (
    <main className="app-pagina ag-pagina">
      <AgendaVista visao={visao} visaoNoEndereco={sp.visao === "dia" || sp.visao === "semana" || sp.visao === "mes"} dia={dia} {...p} hoje={hoje} agoraIso={agora.toISOString()} itens={itens} produtos={produtos} podeEditar={creator.papel !== "mentora"} trabalho={{ blocos, nomes }} />
    </main>
  );
}

export default function AgendaPage(props: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense>
      <Conteudo {...props} />
    </Suspense>
  );
}

import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { carregarItens } from "@/lib/agenda/consultas";
import { resumoSemana } from "@/lib/agenda/periodo";
import { diaDaSemana, hojeLocal, somarDias } from "@/lib/agenda/tempo";
import { consultasHoje } from "@/lib/estudio/consultas";
import { espacoUsado, limiteEspacoBytes } from "@/lib/espaco/deps";
import { LIMIAR_AVISO } from "@/lib/espaco/medir";
import { contadoresDoEstudio, montarProdutos } from "@/lib/estudio/hoje";
import { creatorAtual } from "@/lib/estudio/servidor";
import { fraseDoDia } from "@/lib/frase/servidor";
import { planejamentoDaCreator } from "@/lib/planejamento/servidor";
import { resumosDaCreator } from "@/lib/produtos/consultas";
import { porDia } from "@/lib/trabalho/blocos";
import { trabalhoDoPeriodo } from "@/lib/trabalho/consultas";
import { FraseDoDia } from "./_componentes/FraseDoDia";
import { HojeCliente } from "./_componentes/HojeCliente";
import { Planejamento } from "./_componentes/Planejamento";
import { diaPorExtenso } from "./_componentes/rotulos";

export const metadata: Metadata = { title: "Estúdio", robots: { index: false, follow: false } };

async function Conteudo() {
  await connection();
  const creator = await creatorAtual();
  if (!creator) {
    return (
      <main className="app-pagina">
        <h1 className="h1">Quase lá</h1>
        <p className="body">
          Sua conta ainda não está ligada a nenhuma creator. Fale com <a href="mailto:suporte@creatorstaffy.com.br">suporte@creatorstaffy.com.br</a>.
        </p>
      </main>
    );
  }
  const agora = new Date();
  const hoje = hojeLocal(agora);
  const segunda = somarDias(hoje, -((diaDaSemana(hoje) + 6) % 7));
  const [dados, itens, frase, usado, resumos, blocos] = await Promise.all([
    consultasHoje(creator.id),
    carregarItens(creator.id, segunda, somarDias(segunda, 6)),
    fraseDoDia(creator.id, hoje),
    creator.papel === "mentora" ? Promise.resolve(0) : espacoUsado(),
    resumosDaCreator(creator.id),
    trabalhoDoPeriodo(creator.id, segunda, somarDias(segunda, 6)),
  ]);
  const horasSemana = Object.fromEntries(Object.entries(porDia(blocos, segunda, somarDias(segunda, 6))).map(([d, t]) => [d, t.total]));
  const podeEditar = creator.papel !== "mentora";
  const plano = await planejamentoDaCreator(creator.id, resumos, podeEditar);
  const produtos = montarProdutos(dados.produtos, dados.amostras, dados.sessoes, dados.videos);
  const { semana, resto } = diaPorExtenso(hoje);
  return (
    <main className="app-pagina">
      <header className="hoje-cabecalho">
        <h1 className="h1">
          <b>{semana},</b> {resto}
        </h1>
        {frase ? <FraseDoDia frase={frase} /> : null}
      </header>
      <HojeCliente
        hoje={hoje}
        agoraIso={agora.toISOString()}
        itensHoje={itens.filter((i) => i.dia === hoje)}
        semana={resumoSemana(itens, segunda)}
        contadores={contadoresDoEstudio(dados.sessoes, dados.videos, dados.andando)}
        espacoCheio={usado > limiteEspacoBytes() * LIMIAR_AVISO}
        produtos={produtos}
        podeEditar={podeEditar}
        horasSemana={horasSemana}
      />
      <Planejamento itens={plano.itens} produtos={plano.produtos} podeEditar={podeEditar} />
    </main>
  );
}

export default function AppPage() {
  return (
    <Suspense>
      <Conteudo />
    </Suspense>
  );
}

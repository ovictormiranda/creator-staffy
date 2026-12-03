import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { carregarItens } from "@/lib/agenda/consultas";
import { resumoSemana } from "@/lib/agenda/periodo";
import { diaDaSemana, hojeLocal, somarDias } from "@/lib/agenda/tempo";
import { consultasHoje } from "@/lib/estudio/consultas";
import { espacoUsado, limiteEspacoBytes } from "@/lib/espaco/deps";
import { LIMIAR_AVISO } from "@/lib/espaco/medir";
import { emEdicao, emPreparo, enviosPendentes, faltaPostar, montarProdutos, paraRevisar, sessaoParaRevisar } from "@/lib/estudio/hoje";
import { creatorAtual } from "@/lib/estudio/servidor";
import { fraseDoDia } from "@/lib/frase/servidor";
import { FraseDoDia } from "./_componentes/FraseDoDia";
import { Historico } from "./_componentes/Historico";
import { HojeCliente } from "./_componentes/HojeCliente";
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
  const [dados, itens, frase, usado] = await Promise.all([
    consultasHoje(creator.id),
    carregarItens(creator.id, segunda, somarDias(segunda, 6)),
    fraseDoDia(creator.id, hoje),
    creator.papel === "mentora" ? Promise.resolve(0) : espacoUsado(),
  ]);
  const produtos = montarProdutos(dados.produtos, dados.amostras, dados.sessoes, dados.videos);
  const sessaoProduto = new Map(dados.sessoes.map((s) => [s.id, s.produtoId]));
  const capasPorProduto: Record<string, string[]> = {};
  for (const v of [...dados.videos].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm))) {
    const p = sessaoProduto.get(v.sessaoId);
    if (!p || !v.temCapa || v.naLixeira) continue;
    const lista = (capasPorProduto[p] ??= []);
    if (lista.length < 24) lista.push(v.id);
  }
  const nomes = Object.fromEntries(produtos.map((p) => [p.id, p.nome]).concat(dados.produtos.map((p) => [p.id, p.nome])).reverse());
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
        revisar={paraRevisar(dados.videos)}
        revisarSessao={sessaoParaRevisar(dados.videos, dados.sessoes)}
        faltaPostar={faltaPostar(dados.videos)}
        espacoCheio={usado > limiteEspacoBytes() * LIMIAR_AVISO}
        produtos={produtos}
        capasPorProduto={capasPorProduto}
        podeEditar={creator.papel !== "mentora"}
        emPreparo={emPreparo(dados.sessoes)}
        pendentes={enviosPendentes(dados.sessoes, new Map(Object.entries(nomes)))}
        editando={emEdicao(dados.sessoes, dados.videos, new Map(Object.entries(nomes)))}
      />
      <Historico sessoes={dados.sessoes} videos={dados.videos} nomes={nomes} />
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

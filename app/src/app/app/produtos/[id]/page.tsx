import type { Metadata } from "next";
import { limparCores } from "@/lib/curadoria/formatos";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { acervoDaCreator } from "@/lib/acervo/consultas";
import { creatorAtual } from "@/lib/estudio/servidor";
import { roteiroAtual } from "@/lib/preparacao/consultas";
import { hojeLocal } from "@/lib/agenda/tempo";
import { situacoesDoProduto } from "@/lib/produtos/amostras";
import { consultasAmostras, consultasProdutos } from "@/lib/produtos/consultas";
import { paginaDoProduto } from "@/lib/produtos/pagina";
import { PaginaProduto } from "./_componentes/PaginaProduto";

export const metadata: Metadata = {
  title: "Produto",
  robots: { index: false, follow: false },
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function Conteudo({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ fotos_falharam?: string | string[] }> }) {
  await connection();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const creator = await creatorAtual();
  if (!creator) notFound();
  const [d, rot, acervo, am] = await Promise.all([
    consultasProdutos(creator.id),
    roteiroAtual(id),
    acervoDaCreator(creator.id),
    consultasAmostras(creator.id),
  ]);
  const produto = d.produtos.find((p) => p.id === id);
  if (!produto) notFound();
  const resumos = d.resumos.filter((r) => r.produtoId === id);
  const ids = new Set(resumos.map((r) => r.id));
  const pagina = paginaDoProduto({
    produto,
    tenho: d.amostras.some((a) => a.produtoId === id && a.status === "tenho"),
    roteiro: rot?.conteudo ?? null,
    resumos,
    acervo: {
      brutos: acervo.brutos.filter((b) => ids.has(b.sessaoId)),
      jobs: acervo.jobs.filter((j) => ids.has(j.sessaoId)),
      videos: acervo.videos.filter((v) => ids.has(v.sessaoId)),
    },
    capaVideoId: d.capas[id] ?? null,
    agora: new Date(),
  });
  const hoje = hojeLocal();
  // 24: todas as amostras do produto, cada uma com o seu prazo (antigo não é amostra)
  const amostra = { produtoId: id, hoje, amostras: situacoesDoProduto(am.amostras.filter((a) => a.produtoId === id && a.controle !== "antigo"), am.entregas[id] ?? [], hoje) };
  return (
    <main className="app-pagina">
      <PaginaProduto
        produto={{ id, nome: produto.nome, nicho: produto.nicho ?? "", cores: limparCores((produto.dados as { cores?: unknown } | null)?.cores) }}
        pagina={pagina}
        podeEditar={creator.papel !== "mentora"}
        amostra={amostra}
        fotosFalharam={Math.min(3, Math.max(0, Number((await searchParams).fotos_falharam) || 0))}
      />
    </main>
  );
}

export default function ProdutoPage(props: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ fotos_falharam?: string | string[] }>;
}) {
  return (
    <Suspense>
      <Conteudo {...props} />
    </Suspense>
  );
}

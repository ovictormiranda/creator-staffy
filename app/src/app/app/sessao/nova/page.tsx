import type { Metadata } from "next";
import { anterioresSemCopias } from "@/lib/preparacao/roteiro";
import { limparCores } from "@/lib/curadoria/formatos";
import { temTamanhos } from "@/lib/preparacao/produtos";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { hojeLocal } from "@/lib/agenda/tempo";
import { creatorAtual } from "@/lib/estudio/servidor";
import { criarClienteServidor } from "@/lib/supabase/server";
import { Preparando } from "../_componentes/Preparando";
import "../preparacao.css";

export const metadata: Metadata = { title: "Curadoria", robots: { index: false, follow: false } };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const um = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

async function Conteudo({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const sp = await searchParams;
  const produtoId = um(sp.produto);
  const compromissoId = um(sp.compromisso);
  const inicio = um(sp.inicio);
  if (!produtoId || !UUID.test(produtoId) || (compromissoId && !UUID.test(compromissoId)) || (inicio && Number.isNaN(Date.parse(inicio)))) notFound();
  const creator = await creatorAtual();
  if (!creator) notFound();
  if (creator.papel === "mentora") {
    return (
      <main className="app-pagina">
        <p className="body">A curadoria é feita por quem grava. Quando ela começar, você vê tudo por aqui.</p>
      </main>
    );
  }
  const supabase = await criarClienteServidor();
  const { data: produto } = await supabase.from("produtos").select("nome, nicho, dados").eq("id", produtoId).is("deleted_at", null).maybeSingle();
  if (!produto) notFound();
  // 24: ciclo novo de um produto que já tem curadoria: ela escolhe entre ganchos novos e uma curadoria anterior
  const anteriores =
    sp.ciclo === "novo"
      ? anterioresSemCopias(
          ((await supabase.from("roteiros").select("id, created_at, copia:conteudo->>copia_de").eq("produto_id", produtoId).is("deleted_at", null).order("created_at", { ascending: false }).limit(20)).data ?? []).map((r) => ({ id: r.id, dia: hojeLocal(new Date(r.created_at)), copia: (r as { copia?: string | null }).copia ?? null })),
        ).slice(0, 5)
      : [];
  return (
    <main className="app-pagina prep-pagina">
      <Preparando compromissoId={compromissoId ?? null} inicio={inicio ?? null} produtoId={produtoId} produtoNome={produto.nome} anteriores={anteriores} nicho={produto.nicho ?? "Outro"} cores={temTamanhos(produto.nicho ?? "") ? limparCores((produto.dados as { cores?: unknown } | null)?.cores) : []} />
    </main>
  );
}

export default function NovaSessaoPage(props: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense>
      <Conteudo {...props} />
    </Suspense>
  );
}

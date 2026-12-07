import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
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
  const { data: produto } = await supabase.from("produtos").select("nome").eq("id", produtoId).is("deleted_at", null).maybeSingle();
  if (!produto) notFound();
  return (
    <main className="app-pagina prep-pagina">
      <Preparando compromissoId={compromissoId ?? null} inicio={inicio ?? null} produtoId={produtoId} produtoNome={produto.nome} />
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

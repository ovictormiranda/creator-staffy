import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { acervoDaCreator } from "@/lib/acervo/consultas";
import { lerPeriodo } from "@/lib/acervo/regras";
import { creatorAtual } from "@/lib/estudio/servidor";
import { diaDoPost } from "@/lib/revisao/regras";
import { criarClienteServidor } from "@/lib/supabase/server";
import { Acervo, type Parte } from "./_componentes/Acervo";

export const metadata: Metadata = { title: "Acervo", robots: { index: false, follow: false } };

type Busca = Record<string, string | string[] | undefined>;
const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

async function Conteudo({ searchParams }: { searchParams: Promise<Busca> }) {
  await connection();
  const creator = await creatorAtual();
  if (!creator) notFound();
  const sp = await searchParams;
  const hoje = diaDoPost(new Date().toISOString());
  const q = new URLSearchParams(Object.entries(sp).map(([k, v]) => [k, um(v)]));
  const parte = (["painel", "brutos", "editados"].includes(um(sp.parte)) ? um(sp.parte) : "painel") as Parte;
  const sessao = um(sp.sessao);
  const [acervo, sinal] = await Promise.all([acervoDaCreator(creator.id), criarClienteServidor().then((sb) => sb.rpc("worker_vivo")).then((r) => r.data ?? null)]);
  return (
    <Acervo
      acervo={acervo}
      papel={creator.papel}
      hoje={hoje}
      sinalEm={sinal}
      agoraIso={new Date().toISOString()}
      inicial={{ parte, busca: um(sp.busca).slice(0, 80), filtro: um(sp.filtro), sessao: /^[0-9a-f-]{36}$/i.test(sessao) ? sessao : null, periodo: lerPeriodo(q, hoje), recorte: (["brutos", "editados", "postados"] as const).find((r) => r === um(sp.recorte)) ?? null }}
    />
  );
}

export default function AcervoPage(props: { searchParams: Promise<Busca> }) {
  return (
    <Suspense>
      <Conteudo {...props} />
    </Suspense>
  );
}

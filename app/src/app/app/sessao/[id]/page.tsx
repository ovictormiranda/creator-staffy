import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { creatorAtual } from "@/lib/estudio/servidor";
import { curadoria, roteiroAtual } from "@/lib/preparacao/consultas";
import { juntar } from "@/lib/preparacao/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { Preparacao } from "../_componentes/Preparacao";
import "../preparacao.css";

export const metadata: Metadata = { title: "Preparação", robots: { index: false, follow: false } };

function Aviso({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <main className="app-pagina">
      <h1 className="h2">{titulo}</h1>
      <p className="body">{texto}</p>
      <Link href="/app" className="body">
        Voltar para o Estúdio
      </Link>
    </main>
  );
}

async function Conteudo({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const creator = await creatorAtual();
  if (!creator || !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await criarClienteServidor();
  const { data: linha } = await supabase
    .from("sessoes")
    .select("id, creator_id, tipo, status, produto_id, config, roteiro, tempos, updated_at")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (!linha || linha.creator_id !== creator.id) notFound();
  const sessao = juntar(linha);
  if (sessao.tipo === "unico") return <Aviso titulo="Vídeo único programado" texto="Ajustar as cenas e gravar chegam na próxima versão." />;
  if (!linha.produto_id) return <Aviso titulo="Sessão sem produto" texto="Esta sessão não tem um produto ligado, então não tem roteiro para preparar." />;
  const [rot, { data: produto }] = await Promise.all([
    roteiroAtual(linha.produto_id),
    supabase.from("produtos").select("nome, dados, curadoria_profunda").eq("id", linha.produto_id).maybeSingle(),
  ]);
  if (!rot) return <Aviso titulo="Produto sem roteiro" texto="Este produto ainda não tem roteiro. Prepare a gravação pela agenda para montar um." />;
  const cur = await curadoria(creator.id, rot.conteudo.nicho);
  const foto = (produto?.dados as { foto_video_id?: unknown } | null)?.foto_video_id;
  return (
    <Preparacao
      inicial={{ sessao, updatedAt: linha.updated_at }}
      ctx={{ roteiro: rot.conteudo, curadoria: cur }}
      produto={{ nome: String(sessao.produto_nome || produto?.nome || rot.conteudo.nome), fotoUrl: typeof foto === "string" ? `/api/media/capa/${foto}` : null, curadoria: !!produto?.curadoria_profunda }}
      podeEditar={creator.papel !== "mentora"}
    />
  );
}

export default function SessaoPage(props: { params: Promise<{ id: string }> }) {
  return (
    <Suspense>
      <Conteudo {...props} />
    </Suspense>
  );
}

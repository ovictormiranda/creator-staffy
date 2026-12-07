import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { creatorAtual } from "@/lib/estudio/servidor";
import { curadoria, roteiroAtual } from "@/lib/preparacao/consultas";
import { curadoriaParaCliente } from "@/lib/preparacao/cliente";
import { juntar } from "@/lib/preparacao/sessao";
import { detalhesDaSessao } from "@/lib/acervo/consultas";
import { jobDaSessao } from "@/lib/jobs/consultas";
import { videosDaSessao } from "@/lib/revisao/consultas";
import { criarClienteServidor } from "@/lib/supabase/server";
import { ExcluirGravacao } from "../_componentes/ExcluirGravacao";
import { Preparacao } from "../_componentes/Preparacao";
import "../preparacao.css";

export const metadata: Metadata = { title: "Curadoria", robots: { index: false, follow: false } };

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

async function Conteudo({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ edicao?: string | string[] }> }) {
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
  const [rot, { data: produto }] = await Promise.all([
    linha.produto_id ? roteiroAtual(linha.produto_id) : Promise.resolve(null),
    linha.produto_id ? supabase.from("produtos").select("nome, dados, curadoria_profunda").eq("id", linha.produto_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  // avulso não precisa de roteiro: só envia o vídeo
  if (!rot && sessao.tipo !== "avulso") {
    return <Aviso titulo="Produto sem roteiro" texto="Este produto ainda não tem roteiro. Inicie a curadoria pela página do produto ou pela agenda." />;
  }
  const roteiro = rot?.conteudo ?? { nome: String(sessao.produto_nome ?? "Vídeo avulso"), nicho: "Moda", contexto: [], ganchos: [], ganchos_alt: [], modulos: [], ctas: [], ctas_alt: [] };
  const cur = rot ? await curadoria(creator.id, roteiro.nicho) : { exemplos: [], exemplosDeTodos: [], modulosBase: [], templates: [], ctax: [], formatos: {} };
  const pedida = (await searchParams).edicao;
  const rev = ["gravado", "validando", "validado"].includes(sessao.status)
    ? await videosDaSessao(linha.id, (Array.isArray(pedida) ? pedida[0] : pedida) ?? null)
    : { videos: [], edicoes: [], atual: null, paradas: [] };
  const job = sessao.status === "gravado" ? await jobDaSessao(linha.id) : null;
  const detalhes = creator.papel === "operador" && sessao.status === "gravado" ? await detalhesDaSessao(linha.id) : null;
  const foto = (produto?.dados as { foto_video_id?: unknown } | null)?.foto_video_id;
  return (
    <Preparacao
      inicial={{ sessao, updatedAt: linha.updated_at }}
      ctx={{ roteiro, curadoria: curadoriaParaCliente(cur) }}
      produto={{ nome: String(sessao.produto_nome || produto?.nome || roteiro.nome), fotoUrl: typeof foto === "string" ? `/api/media/capa/${foto}` : null, curadoria: !!produto?.curadoria_profunda }}
      podeEditar={creator.papel !== "mentora"}
      videos={rev.videos}
      edicoes={rev.edicoes}
      paradas={rev.paradas}
      edicaoAtual={rev.atual}
      job={job}
      detalhes={detalhes}
      rodape={
        creator.papel !== "mentora" ? (
          <ExcluirGravacao id={linha.id} nome={String(sessao.produto_nome || produto?.nome || roteiro.nome)} andando={!!job && (job.status === "na_fila" || job.status === "processando")} />
        ) : null
      }
    />
  );
}

export default function SessaoPage(props: { params: Promise<{ id: string }>; searchParams: Promise<{ edicao?: string | string[] }> }) {
  return (
    <Suspense>
      <Conteudo {...props} />
    </Suspense>
  );
}

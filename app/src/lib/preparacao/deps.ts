import { estadoIa } from "@/lib/produtos/pagina";
import { limparCores } from "@/lib/curadoria/formatos";
import "server-only";
import { childLogger } from "@/lib/logger";
import { creatorAtual } from "@/lib/estudio/servidor";
import type { Json } from "@/lib/supabase/database.types";
import { criarClienteServidor } from "@/lib/supabase/server";
import { curadoria, roteiroAtual } from "./consultas";
import { normalizarRoteiro } from "./roteiro";
import type { DepsMontagem } from "./montagem";
import type { MarcaTake } from "@/lib/gravacao/tentativas";
import { ERROS_REEDITAR, type DepsSessao, type LinhaConflito } from "./rotas";

/** Tudo com o cliente de quem está logado: o RLS e as funções do banco decidem o acesso. */
export function depsSessaoReais(): DepsSessao {
  return {
    async usuario() {
      const supabase = await criarClienteServidor();
      const user = (await supabase.auth.getUser()).data.user;
      return user ? { id: user.id } : null;
    },
    async creatorAtual() {
      const c = await creatorAtual();
      return c ? { id: c.id, papel: c.papel } : null;
    },
    async produtoDoCompromisso(id) {
      const supabase = await criarClienteServidor();
      const { data } = await supabase.from("compromissos").select("produto_id").eq("id", id).eq("tipo", "gravacao").is("deleted_at", null).maybeSingle();
      return data?.produto_id ?? null;
    },
    async roteiroAtual(produtoId) {
      return (await roteiroAtual(produtoId))?.conteudo ?? null;
    },
    curadoria,
    async preparar(p) {
      const supabase = await criarClienteServidor();
      const { data, error } = await supabase.rpc("preparar_sessao", {
        p_compromisso: p.compromissoId,
        p_inicio_original: p.inicioOriginal,
        p_produto: p.produtoId,
        p_tipo: p.tipo,
        p_config: p.config as Json,
        p_roteiro: p.roteiro as Json,
        p_tempos: p.tempos as Json,
      });
      if (error || !data) throw new Error("não deu para preparar a sessão");
      return data;
    },
    async salvar(p) {
      const supabase = await criarClienteServidor();
      const { data, error } = await supabase.rpc("salvar_sessao", {
        p_id: p.id,
        p_base: p.base,
        p_status: p.status,
        p_config: p.config as Json,
        p_roteiro: p.roteiro as Json,
        p_tempos: p.tempos as Json,
        p_eventos: p.eventos as Json,
      });
      if (error || !data) throw new Error("não deu para salvar a sessão");
      const r = data as unknown as { ok: boolean; updated_at?: string; sessao?: LinhaConflito };
      return r.ok ? { ok: true, updatedAt: String(r.updated_at) } : { ok: false, sessao: r.sessao as LinhaConflito };
    },
    async mandar(sessaoId, nivel) {
      const supabase = await criarClienteServidor();
      const { data, error } = await supabase.rpc("mandar_para_edicao", { p_sessao: sessaoId, p_nivel: nivel });
      if (error) {
        if (error.code === "23514") return null;
        throw new Error("não deu para mandar para edição");
      }
      return data;
    },
    async reeditar(sessaoId, motivo, nivel) {
      const supabase = await criarClienteServidor();
      const { data, error } = await supabase.rpc("reeditar_sessao", { p_sessao: sessaoId, p_motivo: motivo, p_nivel: nivel });
      if (error) {
        const codigo = ERROS_REEDITAR.find((e) => e === error.message);
        if (error.code === "23514" && codigo) return { erro: codigo };
        throw new Error("não deu para editar de novo");
      }
      return { jobId: data };
    },
    async editado(jobId) {
      const supabase = await criarClienteServidor();
      const { error } = await supabase.rpc("marcar_editado", { p_job: jobId });
      if (error) throw new Error("não deu para marcar como editado");
    },
    async nomeDoProduto(id) {
      const supabase = await criarClienteServidor();
      const { data } = await supabase.from("produtos").select("nome").eq("id", id).is("deleted_at", null).maybeSingle();
      return data?.nome ?? null;
    },
    async criarAvulso(creatorId, a) {
      const supabase = await criarClienteServidor();
      const { data, error } = await supabase
        .from("sessoes")
        .insert({
          creator_id: creatorId,
          produto_id: a.produtoId,
          tipo: "avulso",
          status: "bruto",
          config: { produto_nome: a.produtoNome, pedido: a.pedido, cen_req: false, cen: 1, modo: "mesmo" } as unknown as Json,
          roteiro: { ganchos: [], ctas: [], modulos: [], mod_sel: [], feitos: {} } as unknown as Json,
          tempos: {},
        })
        .select("id")
        .single();
      if (error || !data) throw new Error("não deu para criar o avulso");
      return data.id;
    },
    async ler(id) {
      const supabase = await criarClienteServidor();
      const { data } = await supabase.from("sessoes").select("id, status, config, roteiro, tempos, updated_at").eq("id", id).is("deleted_at", null).maybeSingle();
      return data ?? null;
    },
    async brutos(sessaoId) {
      const supabase = await criarClienteServidor();
      const { data } = await supabase
        .from("brutos")
        .select("id, nome, tamanho_bytes, duracao_s, status, ordem, meta")
        .eq("sessao_id", sessaoId)
        .is("deleted_at", null)
        .is("na_lixeira_em", null)
        .order("ordem");
      return (data ?? []).map((b) => {
        const take = (b.meta as { take?: MarcaTake } | null)?.take;
        return { id: b.id, nome: b.nome ?? "bruto", tamanho: Number(b.tamanho_bytes ?? 0), status: b.status as "enviando" | "enviado" | "falhou", ordem: b.ordem, duracaoS: b.duracao_s ?? null, ...(take ? { take } : {}) };
      });
    },
    async marcarBoa(brutoId, boa) {
      // leitura e escrita com o cliente de quem está logado: o RLS só deixa quem grava na creator
      const supabase = await criarClienteServidor();
      const { data: alvo } = await supabase.from("brutos").select("id, sessao_id, meta").eq("id", brutoId).is("deleted_at", null).maybeSingle();
      const take = (alvo?.meta as { take?: MarcaTake } | null)?.take;
      if (!alvo || !take) return false;
      const { data: irmaos } = await supabase.from("brutos").select("id, meta").eq("sessao_id", alvo.sessao_id).is("deleted_at", null);
      for (const b of irmaos ?? []) {
        const t = (b.meta as { take?: MarcaTake } | null)?.take;
        if (!t || t.k !== take.k) continue;
        const nova = b.id === brutoId ? boa : false;
        if (t.boa === nova) continue;
        const { error } = await supabase.from("brutos").update({ meta: { ...(b.meta as object), take: { ...t, boa: nova } } as Json }).eq("id", b.id);
        if (error) throw error;
      }
      return true;
    },
    async paraLixeira(brutoId) {
      const supabase = await criarClienteServidor();
      const { data, error } = await supabase
        .from("brutos")
        .update({ na_lixeira_em: new Date().toISOString() })
        .eq("id", brutoId)
        .eq("status", "enviado")
        .is("deleted_at", null)
        .is("na_lixeira_em", null)
        .select("id");
      if (error) throw error;
      return (data?.length ?? 0) > 0;
    },
    log: childLogger({ rota: "api/sessao" }),
  };
}

/** Montar roteiro e criar produto, com o cliente de quem está logado. */
export function depsMontagemReais(): DepsMontagem {
  const base = depsSessaoReais();
  return {
    usuario: base.usuario,
    creatorAtual: base.creatorAtual,
    async produto(id) {
      const supabase = await criarClienteServidor();
      const { data } = await supabase.from("produtos").select("id, nome, nicho, dados").eq("id", id).is("deleted_at", null).maybeSingle();
      if (!data) return null;
      const dados = (data.dados ?? {}) as { parecido_id?: unknown };
      const montandoIa = estadoIa(data.dados as Record<string, unknown>, new Date()) === "montando";
      return { id: data.id, nome: data.nome, nicho: data.nicho ?? "Moda", parecidoId: typeof dados.parecido_id === "string" ? dados.parecido_id : null, montandoIa, cores: limparCores((dados as { cores?: unknown }).cores) };
    },
    roteiroAtual: base.roteiroAtual,
    curadoria,
    async gravarRoteiro(creatorId, produtoId, origem, conteudo) {
      const supabase = await criarClienteServidor();
      const { error } = await supabase.from("roteiros").insert({ creator_id: creatorId, produto_id: produtoId, origem, conteudo: conteudo as unknown as Json });
      if (error) throw new Error("não deu para gravar o roteiro");
    },
    async roteiroAnterior(produtoId, roteiroId) {
      const supabase = await criarClienteServidor();
      const [{ data }, { data: p }] = await Promise.all([
        supabase.from("roteiros").select("conteudo").eq("id", roteiroId).eq("produto_id", produtoId).is("deleted_at", null).maybeSingle(),
        supabase.from("produtos").select("nome, nicho").eq("id", produtoId).maybeSingle(),
      ]);
      return data && p ? normalizarRoteiro(data.conteudo, { nome: p.nome, nicho: p.nicho ?? "Moda" }) : null;
    },
    async slugs(creatorId) {
      const supabase = await criarClienteServidor();
      const { data } = await supabase.from("produtos").select("slug").eq("creator_id", creatorId);
      return new Set((data ?? []).map((p) => p.slug));
    },
    async criarProduto(creatorId, p) {
      const supabase = await criarClienteServidor();
      const { data, error } = await supabase
        .from("produtos")
        .insert({ creator_id: creatorId, slug: p.slug, nome: p.nome, nicho: p.nicho, dados: { ...(p.parecidoId ? { parecido_id: p.parecidoId } : {}), ...(p.descricao ? { descricao: p.descricao } : {}), ...(p.cores?.length ? { cores: p.cores } : {}), ...(p.formatoInicial ? { formato_inicial: p.formatoInicial } : {}) } as Json })
        .select("id")
        .single();
      if (error || !data) throw new Error("não deu para criar o produto");
      // 24: produto antigo não tem amostra; pedi = aguardando recebimento; recebi = já conta o prazo
      const { controle, recebidoEm } = p.amostra;
      if (controle !== "antigo") {
        const { error: e2 } = await supabase.from("amostras").insert({ creator_id: creatorId, produto_id: data.id, status: controle === "aguardando" ? "pedi" : "tenho", controle, recebido_em: recebidoEm });
        if (e2) throw new Error("não deu para marcar o produto");
      }
      return data.id;
    },
    async editarProduto(creatorId, produtoId, p) {
      const supabase = await criarClienteServidor();
      let dados: Json | undefined;
      if (p.cores) {
        // 28: só a chave cores muda; o resto dos dados (fotos, descrição, curadoria) fica como está
        const { data: atual } = await supabase.from("produtos").select("dados").eq("creator_id", creatorId).eq("id", produtoId).maybeSingle();
        const resto = { ...((atual?.dados ?? {}) as Record<string, unknown>) };
        delete resto.cores;
        dados = (p.cores.length ? { ...resto, cores: p.cores } : resto) as Json;
      }
      const { error } = await supabase.from("produtos").update({ nome: p.nome, nicho: p.nicho, ...(dados ? { dados } : {}) }).eq("creator_id", creatorId).eq("id", produtoId);
      if (error) throw new Error("não deu para editar o produto");
    },
    log: childLogger({ rota: "api/roteiro" }),
  };
}

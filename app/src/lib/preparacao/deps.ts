import "server-only";
import { childLogger } from "@/lib/logger";
import { creatorAtual } from "@/lib/estudio/servidor";
import type { Json } from "@/lib/supabase/database.types";
import { criarClienteServidor } from "@/lib/supabase/server";
import { curadoria, roteiroAtual } from "./consultas";
import type { DepsSessao, LinhaConflito } from "./rotas";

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
    log: childLogger({ rota: "api/sessao" }),
  };
}

import "server-only";
import { childLogger } from "@/lib/logger";
import { creatorAtual } from "@/lib/estudio/servidor";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { DadosCompromisso, DepsAgenda } from "./rotas";

const colunas = (d: Partial<DadosCompromisso>) => {
  const c: Record<string, unknown> = {};
  if (d.tipo !== undefined) c.tipo = d.tipo;
  if (d.titulo !== undefined) c.titulo = d.titulo;
  if (d.produtoId !== undefined) c.produto_id = d.produtoId;
  if (d.diaInteiro !== undefined) c.dia_inteiro = d.diaInteiro;
  if (d.inicio !== undefined) c.inicio = d.inicio;
  if (d.fim !== undefined) c.fim = d.fim;
  if (d.rrule !== undefined) c.rrule = d.rrule;
  if (d.visibilidade !== undefined) c.visibilidade = d.visibilidade;
  if (d.avisoMin !== undefined) c.aviso_min = d.avisoMin;
  if (d.observacao !== undefined) c.observacao = d.observacao;
  return c;
};

/** Tudo com o cliente de quem está logado: o RLS decide o que ela vê e pode mudar. */
export function depsAgendaReais(): DepsAgenda {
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
    repo: {
      async criar(creatorId, d) {
        const supabase = await criarClienteServidor();
        const { data, error } = await supabase
          .from("compromissos")
          .insert({ creator_id: creatorId, ...colunas(d) } as never)
          .select("id")
          .single();
        if (error || !data) throw new Error("não deu para criar o compromisso");
        return { id: data.id };
      },
      async ler(id) {
        const supabase = await criarClienteServidor();
        const { data } = await supabase
          .from("compromissos")
          .select("id, creator_id, rrule, inicio")
          .eq("id", id)
          .is("deleted_at", null)
          .maybeSingle();
        return data
          ? {
              id: data.id,
              creatorId: data.creator_id,
              rrule: data.rrule,
              inicio: data.inicio,
            }
          : null;
      },
      async atualizar(id, d) {
        const supabase = await criarClienteServidor();
        const { data, error } = await supabase
          .from("compromissos")
          .update(colunas(d) as never)
          .eq("id", id)
          .select("id");
        if (error) throw new Error("não deu para alterar o compromisso");
        return (data ?? []).length > 0;
      },
      async apagarLogico(id) {
        const supabase = await criarClienteServidor();
        const { data, error } = await supabase
          .from("compromissos")
          .update({ deleted_at: new Date().toISOString() })
          .eq("id", id)
          .select("id");
        if (error) throw new Error("não deu para apagar o compromisso");
        return (data ?? []).length > 0;
      },
      async deslocarExcecoes(id, segundos) {
        const supabase = await criarClienteServidor();
        const { error } = await supabase.rpc("deslocar_ocorrencias", {
          p_compromisso: id,
          p_segundos: segundos,
        });
        if (error) throw new Error("não deu para mover as ocorrências");
      },
      async gravarExcecao(id, creatorId, inicioOriginal, e) {
        const supabase = await criarClienteServidor();
        const linha: Record<string, unknown> = {
          creator_id: creatorId,
          compromisso_id: id,
          inicio_original: inicioOriginal,
          updated_at: new Date().toISOString(),
        };
        if (e.novoInicio !== undefined) linha.novo_inicio = e.novoInicio;
        if (e.novoFim !== undefined) linha.novo_fim = e.novoFim;
        if (e.status !== undefined) {
          linha.status = e.status;
          linha.marcado_em = e.status ? new Date().toISOString() : null;
        }
        const { error } = await supabase
          .from("compromisso_ocorrencias")
          .upsert(linha as never, {
            onConflict: "compromisso_id,inicio_original",
          });
        if (error) throw new Error("não deu para gravar a ocorrência");
      },
    },
    log: childLogger({ rota: "api/agenda" }),
  };
}

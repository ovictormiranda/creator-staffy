import "server-only";
import { randomUUID } from "node:crypto";
import { childLogger } from "@/lib/logger";
import { r2DoAmbiente } from "@/lib/r2/servidor";
import type { Json } from "@/lib/supabase/database.types";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { DepsUpload } from "./rotas";

/** Papel de quem está logado na creator, lido com o RLS (membros só mostra as linhas da própria pessoa). */
export async function papelNaCreator(
  creatorId: string,
): Promise<string | null> {
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("membros")
    .select("papel")
    .eq("creator_id", creatorId)
    .maybeSingle();
  return data?.papel ?? null;
}

export function depsUploadReais(): DepsUpload {
  return {
    async usuario() {
      const supabase = await criarClienteServidor();
      const user = (await supabase.auth.getUser()).data.user;
      return user ? { id: user.id } : null;
    },
    async sessaoComEscrita(sessaoId) {
      const supabase = await criarClienteServidor();
      const { data } = await supabase
        .from("sessoes")
        .select("creator_id, status")
        .eq("id", sessaoId)
        .is("deleted_at", null)
        .is("na_lixeira_em", null)
        .maybeSingle();
      if (!data) return null;
      const papel = await papelNaCreator(data.creator_id);
      if (papel !== "dona" && papel !== "operador") return null;
      const { count } = await supabase
        .from("jobs")
        .select("id", { count: "exact", head: true })
        .eq("sessao_id", sessaoId)
        .eq("status", "na_fila")
        .is("deleted_at", null);
      return {
        creatorId: data.creator_id,
        status: data.status,
        pedidoNaFila: (count ?? 0) > 0,
      };
    },
    brutos: {
      async criar(b) {
        const { error } = await criarClienteAdmin()
          .from("brutos")
          .insert({
            id: b.id,
            creator_id: b.creatorId,
            sessao_id: b.sessaoId,
            nome: b.nome,
            tamanho_bytes: b.tamanho,
            r2_key: b.chave,
            upload_id: b.uploadId,
            ordem: b.ordem,
            meta: b.meta as Json,
            status: "enviando",
          });
        if (error) throw new Error("não deu para registrar o bruto");
      },
      async ler(id) {
        const { data, error } = await criarClienteAdmin()
          .from("brutos")
          .select(
            "id, creator_id, sessao_id, r2_key, upload_id, tamanho_bytes, status",
          )
          .eq("id", id)
          .is("deleted_at", null)
          .maybeSingle();
        if (error) throw new Error("não deu para ler o bruto");
        if (
          !data ||
          !data.r2_key ||
          !data.upload_id ||
          data.tamanho_bytes == null
        )
          return null;
        return {
          id: data.id,
          creatorId: data.creator_id,
          sessaoId: data.sessao_id,
          chave: data.r2_key,
          uploadId: data.upload_id,
          tamanho: Number(data.tamanho_bytes),
          status: data.status,
        };
      },
      async marcar(id, status) {
        const { error } = await criarClienteAdmin()
          .from("brutos")
          .update({ status })
          .eq("id", id);
        if (error) throw new Error("não deu para atualizar o bruto");
      },
    },
    get r2() {
      return r2DoAmbiente();
    },
    novoId: randomUUID,
    log: childLogger({ rota: "api/upload" }),
  };
}

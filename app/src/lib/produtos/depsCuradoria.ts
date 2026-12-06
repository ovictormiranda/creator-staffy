import "server-only";
import { after } from "next/server";
import { pushReal } from "@/lib/avisos/deps";
import { serverEnvParcial } from "@/lib/env.server";
import { chamarClaude } from "@/lib/ia/claude";
import { depsIaReais } from "@/lib/ia/deps";
import { childLogger } from "@/lib/logger";
import { curadoria } from "@/lib/preparacao/consultas";
import { depsMontagemReais } from "@/lib/preparacao/deps";
import { r2DoAmbiente } from "@/lib/r2/servidor";
import { edicoesDaDona, historicoDaCreator } from "@/lib/curadoria/servidor";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import type { Json } from "@/lib/supabase/database.types";
import { criarClienteServidor } from "@/lib/supabase/server";
import { LIMITE_FOTO_MS, type DepsCuradoriaIa } from "./curadoriaIa";
import { estadoIa } from "./pagina";

export function depsCuradoriaReais(): DepsCuradoriaIa {
  const ia = depsIaReais();
  const montagem = depsMontagemReais();
  const admin = criarClienteAdmin();
  const { ANTHROPIC_MODEL_ROTEIRO } = serverEnvParcial([
    "ANTHROPIC_MODEL_ROTEIRO",
  ]);
  return {
    usuario: ia.usuario,
    creatorAtual: ia.creatorAtual,
    async produto(creatorId, id) {
      const { data } = await (
        await criarClienteServidor()
      )
        .from("produtos")
        .select("id, nome, nicho, dados")
        .eq("creator_id", creatorId)
        .eq("id", id)
        .is("deleted_at", null)
        .maybeSingle();
      return data
        ? {
            id: data.id,
            nome: data.nome,
            nicho: data.nicho ?? "Moda",
            dados: (data.dados as Record<string, unknown>) ?? null,
          }
        : null;
    },
    async temRoteiro(produtoId) {
      const { count, error } = await admin
        .from("roteiros")
        .select("id", { count: "exact", head: true })
        .eq("produto_id", produtoId)
        .is("deleted_at", null);
      if (error) throw new Error("não deu para ler o roteiro");
      return (count ?? 0) > 0;
    },
    temIa: ia.temIa,
    registrar: (creatorId) => ia.registrar(creatorId, "roteiro"),
    async marcar(produtoId, estado, exigirLivre) {
      const { data, error } = await admin
        .from("produtos")
        .select("dados, updated_at")
        .eq("id", produtoId)
        .single();
      if (error || !data) throw new Error("não deu para ler o produto");
      const dados = (data.dados as Record<string, unknown>) ?? {};
      if (exigirLivre && estadoIa(dados, new Date()) === "montando")
        return false;
      let q = admin
        .from("produtos")
        .update({
          dados: { ...dados, curadoria_ia: estado } as unknown as Json,
        })
        .eq("id", produtoId);
      if (exigirLivre) q = q.eq("updated_at", data.updated_at);
      const { data: linhas, error: e2 } = await q.select("id");
      if (e2) throw new Error("não deu para marcar a curadoria");
      return (linhas ?? []).length > 0;
    },
    curadoria,
    async lerFoto(chave) {
      const resp = await fetch(await r2DoAmbiente().assinarLeitura(chave), {
        signal: AbortSignal.timeout(LIMITE_FOTO_MS),
      });
      if (!resp.ok) throw new Error("foto");
      return {
        tipo: "image/jpeg" as const,
        base64: Buffer.from(await resp.arrayBuffer()).toString("base64"),
      };
    },
    chamar: chamarClaude,
    async gravarRoteiro(creatorId, produtoId, origem, conteudo) {
      if (origem === "banco")
        return montagem.gravarRoteiro(creatorId, produtoId, origem, conteudo);
      const { error } = await admin.from("roteiros").insert({
        creator_id: creatorId,
        produto_id: produtoId,
        origem,
        conteudo: conteudo as unknown as Json,
      });
      if (error) throw new Error("não deu para gravar o roteiro");
    },
    // depois da resposta não há mais a sessão de quem pediu: lê com a chave do servidor, filtrando pela creator
    historico: (creatorId, exceto) => historicoDaCreator(admin, creatorId, exceto),
    edicoesDaDona: (creatorId) => edicoesDaDona(admin, creatorId),
    async membros(creatorId) {
      const { data } = await admin.from("membros").select("user_id, papel").eq("creator_id", creatorId);
      return data ?? [];
    },
    ...pushReal({ ttl: 3600, urgency: "normal" }),
    depois: (tarefa) => after(tarefa),
    agora: () => new Date(),
    modelo: ANTHROPIC_MODEL_ROTEIRO,
    log: childLogger({ rota: "api/produtos/curadoria" }),
  };
}

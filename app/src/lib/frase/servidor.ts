import "server-only";
import { serverEnvParcial } from "@/lib/env.server";
import { childLogger } from "@/lib/logger";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { criarClienteServidor } from "@/lib/supabase/server";
import { obterFrase, type DepsFrase, type Frase, type TipoFrase } from "./frase";

const TEMPO_LIMITE_MS = 8000;

function depsReais(): DepsFrase {
  return {
    async ler(creatorId, dia) {
      const supabase = await criarClienteServidor();
      const { data } = await supabase.from("frases_do_dia").select("dia, tipo, texto, referencia, aplicacao").eq("creator_id", creatorId).eq("dia", dia).maybeSingle();
      return data ? { dia: data.dia, tipo: data.tipo as TipoFrase, texto: data.texto, referencia: data.referencia, aplicacao: data.aplicacao } : null;
    },
    async gravar(creatorId, f) {
      const { error } = await criarClienteAdmin()
        .from("frases_do_dia")
        .upsert({ creator_id: creatorId, dia: f.dia, tipo: f.tipo, texto: f.texto, referencia: f.referencia, aplicacao: f.aplicacao }, { onConflict: "creator_id,dia", ignoreDuplicates: true });
      if (error) throw new Error("não deu para guardar a frase");
    },
    async ia(pedido) {
      const { ANTHROPIC_API_KEY, ANTHROPIC_MODEL } = serverEnvParcial(["ANTHROPIC_API_KEY", "ANTHROPIC_MODEL"]);
      const resp = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
        body: JSON.stringify({ model: ANTHROPIC_MODEL, max_tokens: 400, messages: [{ role: "user", content: pedido }] }),
        signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
      });
      if (!resp.ok) throw new Error(`IA ${resp.status}`);
      const corpo = (await resp.json()) as { content?: { type: string; text?: string }[] };
      return corpo.content?.find((c) => c.type === "text")?.text ?? "";
    },
    log: childLogger({ rota: "frase" }),
  };
}

/** Frase do dia da creator; nunca lança (sem banco, devolve null e a tela segue sem a frase). */
export async function fraseDoDia(creatorId: string, dia: string): Promise<Frase | null> {
  try {
    return await obterFrase(creatorId, dia, depsReais());
  } catch {
    childLogger({ rota: "frase" }).error({ evento: "frase_falha" });
    return null;
  }
}

import "server-only";
import { pushReal } from "@/lib/avisos/deps";
import { serverEnvParcial } from "@/lib/env.server";
import { childLogger } from "@/lib/logger";
import { depsSessaoReais } from "@/lib/preparacao/deps";
import type { R2 } from "@/lib/r2/cliente";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { DepsEspacoRotina } from "./medir";
import type { DepsEspaco } from "./rotas";

const GB = 1024 ** 3;
export const limiteEspacoBytes = () =>
  serverEnvParcial(["LIMITE_ESPACO_GB"]).LIMITE_ESPACO_GB * GB;

const falhou = (error: { code?: string; message?: string } | null) => {
  if (error)
    throw Object.assign(new Error(error.message ?? "erro"), {
      code: error.code,
    });
};

/** Última medição do bucket inteiro, lida com o cliente de quem está logado (a RLS libera a linha do total). */
export async function espacoUsado(): Promise<number> {
  const sb = await criarClienteServidor();
  const { data } = await sb
    .from("espaco_uso")
    .select("bytes")
    .is("creator_id", null)
    .order("medido_em", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data?.bytes ?? 0;
}

export function depsEspacoReais(): DepsEspaco {
  const sessao = depsSessaoReais();
  return {
    usuario: sessao.usuario,
    creatorAtual: sessao.creatorAtual,
    usado: espacoUsado,
    limiteBytes: limiteEspacoBytes(),
    async liberaveis(creatorId) {
      const sb = await criarClienteServidor();
      const { data, error } = await sb.rpc("brutos_liberaveis", {
        p_creator: creatorId,
      });
      falhou(error);
      return (data ?? []).map((b) => ({
        id: b.id,
        sessaoId: b.sessao_id,
        produto: b.produto,
        nome: b.nome,
        tamanho: b.tamanho ?? 0,
        criadoEm: b.criado_em,
      }));
    },
    async liberar(ids) {
      const sb = await criarClienteServidor();
      const { data, error } = await sb.rpc("liberar_brutos", { p_ids: ids });
      falhou(error);
      return data ?? 0;
    },
    log: childLogger({ rota: "api/espaco" }),
  };
}

/** Para a rotina diária (service_role). */
export function depsEspacoRotina(
  r2: R2,
  log: DepsEspacoRotina["log"],
): DepsEspacoRotina {
  const admin = criarClienteAdmin();
  // push só quando for avisar: sem as chaves VAPID a medição continua
  let push: ReturnType<typeof pushReal> | null = null;
  const p = () => (push ??= pushReal({ ttl: 86_400, urgency: "normal" }));
  return {
    inscricoes: (u) => p().inscricoes(u),
    enviar: (i, m) => p().enviar(i, m),
    desativar: (e) => p().desativar(e),
    listar: (prefixo) => r2.listarTamanhos(prefixo),
    async gravar(linhas, em) {
      // só creators que existem (uma pasta perdida no bucket não derruba a medição do dia)
      const ids = linhas
        .map((l) => l.creatorId)
        .filter((x): x is string => !!x);
      const { data: existem } = ids.length
        ? await admin.from("creators").select("id").in("id", ids)
        : { data: [] };
      const ok = new Set((existem ?? []).map((c) => c.id));
      const validas = linhas.filter(
        (l) => l.creatorId === null || ok.has(l.creatorId),
      );
      const { error } = await admin
        .from("espaco_uso")
        .insert(
          validas.map((l) => ({
            creator_id: l.creatorId,
            bytes: l.bytes,
            medido_em: em.toISOString(),
          })),
        );
      if (error) throw new Error("não deu para gravar a medição");
    },
    async donas() {
      const { data, error } = await admin.rpc("donas_com_liberaveis");
      if (error) throw new Error("não deu para listar as donas");
      return (data ?? []).map((d) => ({
        creatorId: d.creator_id,
        userId: d.user_id,
        avisoEm: d.aviso_espaco_em ? new Date(d.aviso_espaco_em) : null,
        bytes: d.bytes,
      }));
    },
    async marcarAviso(creatorId, em) {
      const { error } = await admin
        .from("creators")
        .update({ aviso_espaco_em: em.toISOString() })
        .eq("id", creatorId);
      if (error) throw new Error("não deu para marcar o aviso");
    },
    limiteBytes: limiteEspacoBytes(),
    log,
  };
}

import "server-only";
import { semProdutoNaLixeira } from "@/lib/agenda/lixeira";
import webpush from "web-push";
import { serverEnvParcial } from "@/lib/env.server";
import { childLogger } from "@/lib/logger";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { criarClienteServidor } from "@/lib/supabase/server";
import { disparar, type DepsDisparo } from "./disparo";
import { dispararAmostras } from "./amostras";
import { dispararJobs } from "./jobs";
import type { DepsAvisos } from "./rotas";

/** Envio de push pelo service_role: inscrições ativas de alguém, enviar e desativar as vencidas. */
export function pushReal(opcoes: { ttl: number; urgency: "high" | "normal" } = { ttl: 600, urgency: "high" }): Pick<DepsDisparo, "inscricoes" | "enviar" | "desativar"> {
  const admin = criarClienteAdmin();
  const env = serverEnvParcial(["VAPID_PRIVATE_KEY", "NEXT_PUBLIC_VAPID_PUBLIC_KEY"]);
  webpush.setVapidDetails("mailto:suporte@creatorstaffy.com.br", env.NEXT_PUBLIC_VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY);
  return {
    async inscricoes(userId) {
      const { data } = await admin.from("avisos_push").select("endpoint, p256dh, auth").eq("user_id", userId).eq("ativo", true);
      return data ?? [];
    },
    async enviar(i, m) {
      try {
        const r = await webpush.sendNotification({ endpoint: i.endpoint, keys: { p256dh: i.p256dh, auth: i.auth } }, JSON.stringify(m), { TTL: opcoes.ttl, urgency: opcoes.urgency });
        return r.statusCode;
      } catch (e) {
        return (e as { statusCode?: number }).statusCode ?? 500;
      }
    },
    async desativar(endpoint) {
      await admin.from("avisos_push").update({ ativo: false, ultima_falha: new Date().toISOString() }).eq("endpoint", endpoint);
    },
  };
}

function depsDisparo(): DepsDisparo {
  const admin = criarClienteAdmin();
  return {
    ...pushReal(),
    async series() {
      const limite = new Date(Date.now() - 2 * 86_400_000).toISOString();
      const colunas = "id, criado_por, produto_id, titulo, inicio, fim, dia_inteiro, rrule, aviso_min";
      const [base, movidas] = await Promise.all([
        admin.from("compromissos").select(colunas).not("aviso_min", "is", null).is("deleted_at", null).or(`rrule.not.is.null,inicio.gt.${limite}`),
        // Compromissos únicos adiados para perto de agora (a data original pode ser antiga).
        admin.from("compromisso_ocorrencias").select("compromisso_id").gt("novo_inicio", limite),
      ]);
      if (base.error || movidas.error) throw new Error("não deu para ler os compromissos");
      const data = [...(base.data ?? [])];
      const faltando = [...new Set((movidas.data ?? []).map((x) => x.compromisso_id))].filter((id) => !data.some((l) => l.id === id));
      if (faltando.length) {
        const extra = await admin.from("compromissos").select(colunas).in("id", faltando).not("aviso_min", "is", null).is("deleted_at", null);
        if (extra.error) throw new Error("não deu para ler os compromissos");
        data.push(...(extra.data ?? []));
      }
      // 20: produto na lixeira não avisa
      const produtos = [...new Set(data.map((x) => x.produto_id).filter((x): x is string => !!x))];
      let naLixeira = new Set<string>();
      if (produtos.length) {
        const lixo = await admin.from("produtos").select("id").in("id", produtos).not("deleted_at", "is", null);
        if (lixo.error) throw new Error("não deu para ler os produtos");
        naLixeira = new Set((lixo.data ?? []).map((x) => x.id));
      }
      return semProdutoNaLixeira(data, naLixeira).map((x) => ({ id: x.id, criadoPor: x.criado_por, titulo: x.titulo, inicio: new Date(x.inicio), fim: new Date(x.fim), diaInteiro: x.dia_inteiro, rrule: x.rrule, avisoMin: x.aviso_min! }));
    },
    async excecoes(ids) {
      const { data, error } = await admin.from("compromisso_ocorrencias").select("compromisso_id, inicio_original, novo_inicio, novo_fim, status").in("compromisso_id", ids);
      if (error) throw new Error("não deu para ler as ocorrências");
      return (data ?? []).map((x) => ({
        serieId: x.compromisso_id,
        inicioOriginal: new Date(x.inicio_original),
        novoInicio: x.novo_inicio ? new Date(x.novo_inicio) : undefined,
        novoFim: x.novo_fim ? new Date(x.novo_fim) : undefined,
        status: (x.status as "aconteceu" | "adiado" | "cancelado" | null) ?? undefined,
      }));
    },
    async registrar(id, inicio) {
      const { data, error } = await admin.rpc("registrar_aviso", { p_compromisso: id, p_inicio: inicio.toISOString() });
      if (error) throw new Error("não deu para registrar o aviso");
      return data === true;
    },
    log: childLogger({ rota: "api/avisos" }),
  };
}

export function depsAvisosReais(): DepsAvisos {
  return {
    async usuario() {
      const user = (await (await criarClienteServidor()).auth.getUser()).data.user;
      return user ? { id: user.id } : null;
    },
    async inscrever(i) {
      const supabase = await criarClienteServidor();
      const { error } = await supabase.rpc("inscrever_push", { p_endpoint: i.endpoint, p_p256dh: i.p256dh, p_auth: i.auth, p_aparelho: i.aparelho });
      if (error) throw new Error("não deu para guardar a inscrição");
    },
    async cancelar(endpoint) {
      const supabase = await criarClienteServidor();
      await supabase.from("avisos_push").update({ ativo: false }).eq("endpoint", endpoint);
    },
    async disparar() {
      const a = await disparar(depsDisparo(), new Date());
      const admin = criarClienteAdmin();
      const j = await dispararJobs({
        ...pushReal(),
        async pendentes() {
          const { data, error } = await admin.rpc("avisos_job_pendentes");
          if (error) throw new Error("não deu para ler os avisos de job");
          return data ?? [];
        },
        async marcar(jobId) {
          const { data } = await admin.rpc("marcar_aviso_job", { p_job: jobId });
          return data === true;
        },
        log: childLogger({ rota: "api/avisos" }),
      });
      // 16: falha nos avisos de amostra não derruba os da agenda e da edição (que já saíram acima)
      const m = await dispararAmostras({
        ...pushReal(),
        async pendentes() {
          const { data, error } = await admin.rpc("avisos_amostra_pendentes", {});
          if (error) throw new Error("não deu para ler os avisos de amostra");
          return data ?? [];
        },
        async marcar(amostraId, marco) {
          const { data } = await admin.rpc("marcar_aviso_amostra", { p_amostra: amostraId, p_marco: marco });
          return data === true;
        },
        log: childLogger({ rota: "api/avisos" }),
      }).catch((e: unknown) => {
        childLogger({ rota: "api/avisos" }).error({ evento: "avisos_amostra_erro", erro: e instanceof Error ? e.message : String(e) });
        return { avisos: 0, enviados: 0 };
      });
      return { avisos: a.avisos + j.avisos + m.avisos, enviados: a.enviados + j.enviados + m.enviados };
    },
    segredo() {
      try {
        return serverEnvParcial(["AVISOS_SECRET"]).AVISOS_SECRET;
      } catch {
        return "";
      }
    },
  };
}

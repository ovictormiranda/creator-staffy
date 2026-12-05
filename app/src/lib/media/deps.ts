import "server-only";
import { childLogger } from "@/lib/logger";
import { r2DoAmbiente } from "@/lib/r2/servidor";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { criarClienteServidor } from "@/lib/supabase/server";
import { papelNaCreator } from "@/lib/upload/deps";
import { fotosDoProduto } from "@/lib/produtos/lista";
import { visivelNaMidia, type DepsMedia, type ItemMedia } from "./rota";

const comExtensao = (nome: string, ext: string) =>
  nome.toLowerCase().endsWith(`.${ext}`) ? nome : `${nome}.${ext}`;
const papelValido = (p: string | null): ItemMedia["papel"] | null =>
  p === "dona" || p === "mentora" || p === "operador" ? p : null;

export function depsMediaReais(): DepsMedia {
  return {
    async usuario() {
      const supabase = await criarClienteServidor();
      const user = (await supabase.auth.getUser()).data.user;
      return user ? { id: user.id } : null;
    },
    async ler(tipo, id) {
      // Leitura com o RLS de quem está logado: de outra creator a linha simplesmente não vem.
      const supabase = await criarClienteServidor();
      if (tipo === "foto") {
        // 09: foto do produto, achada pelo id dentro de produtos.dados.fotos (o RLS limita à creator de quem pede)
        const { data } = await supabase
          .from("produtos")
          .select("creator_id, nome, dados")
          .contains("dados", { fotos: [{ id }] })
          .is("deleted_at", null)
          .limit(1)
          .maybeSingle();
        const foto = data
          ? fotosDoProduto(data.dados as Record<string, unknown>).find(
              (f) => f.id === id,
            )
          : undefined;
        if (!data || !foto) return null;
        const papel = papelValido(await papelNaCreator(data.creator_id));
        if (!papel) return null;
        return {
          chave: foto.chave,
          nome: comExtensao(data.nome || "foto", "jpg"),
          papel,
          baixadoEm: null,
        };
      }
      if (tipo === "bruto") {
        const { data } = await supabase
          .from("brutos")
          .select(
            "creator_id, r2_key, nome, status, arquivo_apagado_em, deleted_at, na_lixeira_em",
          )
          .eq("id", id)
          .maybeSingle();
        if (!data || !visivelNaMidia(data)) return null;
        const papel = papelValido(await papelNaCreator(data.creator_id));
        if (!papel) return null;
        const chave =
          data.status === "enviado" && !data.arquivo_apagado_em
            ? data.r2_key
            : null;
        return {
          chave,
          nome: data.nome || "bruto.mov",
          papel,
          baixadoEm: null,
        };
      }
      const { data } = await supabase
        .from("videos")
        .select(
          "creator_id, n, nome, r2_key, capa_r2_key, baixado_em, arquivo_apagado_em, deleted_at, na_lixeira_em",
        )
        .eq("id", id)
        .maybeSingle();
      if (!data || !visivelNaMidia(data)) return null;
      const papel = papelValido(await papelNaCreator(data.creator_id));
      if (!papel) return null;
      const base = data.nome?.trim() || `video-${data.n ?? 1}`;
      const apagado = Boolean(data.arquivo_apagado_em);
      return tipo === "video"
        ? {
            chave: apagado ? null : data.r2_key,
            nome: comExtensao(base, "mp4"),
            papel,
            baixadoEm: data.baixado_em,
          }
        : {
            chave: apagado ? null : data.capa_r2_key,
            nome: comExtensao(base.replace(/\.mp4$/i, ""), "jpg"),
            papel,
            baixadoEm: null,
          };
    },
    async marcarBaixado(videoId) {
      const { error } = await criarClienteAdmin()
        .from("videos")
        .update({ baixado_em: new Date().toISOString() })
        .eq("id", videoId)
        .is("baixado_em", null);
      if (error) throw new Error("não deu para marcar baixado");
    },
    get r2() {
      return r2DoAmbiente();
    },
    log: childLogger({ rota: "api/media" }),
  };
}

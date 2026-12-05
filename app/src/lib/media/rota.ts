import type { Logger } from "pino";
import { json } from "@/lib/http/pedido";
import type { R2 } from "@/lib/r2/cliente";
import { nomeDeDownload } from "@/lib/r2/chaves";

export type TipoMedia = "video" | "capa" | "bruto" | "foto";
const TIPOS = new Set<string>(["video", "capa", "bruto", "foto"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export interface ItemMedia {
  /** null quando o arquivo já saiu do R2 (lixeira vencida) ou nunca chegou. */
  chave: string | null;
  /** Nome para o download, com extensão. */
  nome: string;
  papel: "dona" | "mentora" | "operador";
  baixadoEm: string | null;
}

export interface DepsMedia {
  usuario(): Promise<{ id: string } | null>;
  /** Lido com o RLS: de outra creator volta null. */
  ler(tipo: TipoMedia, id: string): Promise<ItemMedia | null>;
  marcarBaixado(videoId: string): Promise<void>;
  r2: R2;
  log: Pick<Logger, "info" | "warn" | "error">;
}

const naoEncontrado = () => json(404, { erro: "nao_encontrado" });

/**
 * GET /api/media/<tipo>/<id>[?baixar=1]: confere quem pede e responde 302 para um link do R2 que vale 1 hora.
 * Quem não pode ver recebe 404 (não revela se o arquivo existe). "Baixado" só conta quando a dona baixa o vídeo.
 */
export async function tratarMedia(
  req: Request,
  tipo: string,
  id: string,
  deps: DepsMedia,
): Promise<Response> {
  if (!TIPOS.has(tipo) || !UUID.test(id)) return naoEncontrado();
  try {
    if (!(await deps.usuario())) return naoEncontrado();
    const item = await deps.ler(tipo as TipoMedia, id);
    if (!item) return naoEncontrado();
    if (!item.chave) return json(410, { erro: "apagado" });

    const baixar = new URL(req.url).searchParams.get("baixar") === "1";
    const url = await deps.r2.assinarLeitura(
      item.chave,
      baixar ? { baixarComo: nomeDeDownload(item.nome) } : undefined,
    );
    if (
      baixar &&
      tipo === "video" &&
      item.papel === "dona" &&
      !item.baixadoEm
    ) {
      await deps
        .marcarBaixado(id)
        .catch((e: unknown) =>
          deps.log.error({
            evento: "media_baixado_falha",
            tipo: e instanceof Error ? e.name : typeof e,
          }),
        );
    }
    return new Response(null, {
      status: 302,
      headers: { location: url, "cache-control": "private, no-store" },
    });
  } catch (e) {
    deps.log.error({
      evento: "media_falha",
      tipo: e instanceof Error ? e.name : typeof e,
    });
    return json(500, { erro: "interno" });
  }
}

/**
 * Ativo ou na lixeira (a lixeira grava deleted_at junto com na_lixeira_em e deixa ver antes de restaurar).
 * Só deleted_at, sem lixeira, é linha que sumiu na reimportação: não aparece.
 */
export function visivelNaMidia(linha: {
  deleted_at: string | null;
  na_lixeira_em: string | null;
}): boolean {
  return linha.deleted_at === null || linha.na_lixeira_em !== null;
}

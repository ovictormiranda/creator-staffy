// 09: POST /api/produtos/fotos — até 3 fotos do produto (o app já reduz para JPEG de 1600 px).
import type { Logger } from "pino";
import { json } from "@/lib/http/pedido";
import type { R2 } from "@/lib/r2/cliente";
import { chaveFotoProduto } from "@/lib/r2/chaves";
import { fotosDoProduto, type FotoProduto } from "./lista";

export const MAX_FOTOS = 3;
export const MAX_BYTES_FOTO = 2 * 1024 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface DepsFotos {
  usuario(): Promise<{ id: string } | null>;
  creatorAtual(): Promise<{
    id: string;
    papel: "dona" | "mentora" | "operador";
  } | null>;
  /** Lido com o RLS. */
  /** Só da creator em uso. */
  produto(
    creatorId: string,
    id: string,
  ): Promise<{ id: string; dados: Record<string, unknown> | null } | null>;
  /** Grava os dados já lidos com a lista nova de fotos (não relê: um erro de leitura não apaga o resto). */
  salvarFotos(
    creatorId: string,
    produtoId: string,
    dados: Record<string, unknown> & { fotos: FotoProduto[] },
  ): Promise<void>;
  novoId(): string;
  r2: Pick<R2, "guardar">;
  log: Pick<Logger, "info" | "warn" | "error">;
}

export async function tratarFotoProduto(
  req: Request,
  deps: DepsFotos,
): Promise<Response> {
  const origem = req.headers.get("origin");
  if (!origem || origem !== new URL(req.url).origin)
    return json(403, { erro: "origem" });
  let produtoId: unknown;
  let foto: unknown;
  try {
    const fd = await req.formData();
    produtoId = fd.get("produtoId");
    foto = fd.get("foto");
  } catch {
    return json(400, { erro: "dados_invalidos" });
  }
  if (
    typeof produtoId !== "string" ||
    !UUID.test(produtoId) ||
    !(foto instanceof Blob) ||
    foto.type !== "image/jpeg" ||
    foto.size === 0 ||
    foto.size > MAX_BYTES_FOTO
  ) {
    return json(400, { erro: "dados_invalidos" });
  }
  try {
    if (!(await deps.usuario())) return json(401, { erro: "sem_login" });
    const creator = await deps.creatorAtual();
    if (!creator) return json(404, { erro: "nao_encontrado" });
    if (creator.papel === "mentora")
      return json(403, { erro: "sem_permissao" });
    const produto = await deps.produto(creator.id, produtoId);
    if (!produto) return json(404, { erro: "nao_encontrado" });
    const fotos = fotosDoProduto(produto.dados);
    if (fotos.length >= MAX_FOTOS) return json(409, { erro: "limite" });
    const id = deps.novoId();
    const chave = chaveFotoProduto(creator.id, produto.id, id);
    await deps.r2.guardar(
      chave,
      new Uint8Array(await foto.arrayBuffer()),
      "image/jpeg",
    );
    await deps.salvarFotos(creator.id, produto.id, { ...(produto.dados ?? {}), fotos: [...fotos, { id, chave }] });
    deps.log.info({ evento: "foto_produto", n: fotos.length + 1 });
    return json(200, { id });
  } catch (e) {
    deps.log.error({
      evento: "foto_produto_erro",
      erro: e instanceof Error ? e.message : String(e),
    });
    return json(500, { erro: "interno" });
  }
}

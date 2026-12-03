import { z } from "zod";
import { json, lerPedidoJson } from "@/lib/http/pedido";
import { rotuloDoAparelho } from "./capacidades";
import type { Resultado } from "./tipos";

export const LIMITE_CORPO = 16 * 1024;

export interface DepsAparelho {
  usuario(): Promise<{ id: string } | null>;
  creatorAtual(): Promise<{ id: string; papel: string } | null>;
  salvar(t: { creatorId: string; aparelhoId: string; aparelho: string; resultado: Resultado }): Promise<string>;
  log: { info(o: object): void; error(o: object): void };
}

export type AcaoAparelho = "salvar";
export const ACOES_APARELHO: readonly AcaoAparelho[] = ["salvar"];

const n = z.number().finite().min(0).max(1e12);
const erro = z.string().max(200);
const estado = z.enum(["ok", "nao_suportado", "negado", "erro"]);
const resultado = z.strictObject({
  versao: z.literal(1),
  camera: z.strictObject({ estado, largura: n.optional(), altura: n.optional(), qps: n.optional(), maxLargura: n.optional(), maxAltura: n.optional(), maxQps: n.optional(), erro: erro.optional() }),
  gravacao: z.strictObject({ estado, formato: z.string().max(60).optional(), largura: n.optional(), altura: n.optional(), duracaoS: n.optional(), bytes: n.optional(), mbps: n.optional(), erro: erro.optional() }),
  janela: z.strictObject({
    estado,
    abriu: z.boolean(),
    abertaAoVoltar: z.boolean().nullable(),
    foraS: n.nullable(),
    botoes: z.array(z.string().max(20)).max(10),
    resposta: z.enum(["ficou", "sumiu", "nem_apareceu"]).nullable(),
    numero: z.enum(["sim", "parou", "nao_reparei"]).nullable(),
    erro: erro.optional(),
  }),
  ambiente: z.strictObject({ ua: z.string().max(300), standalone: z.boolean(), telaL: n, telaA: n, livreMB: n.nullable(), wakeLock: z.boolean() }),
});
const esquemas = {
  salvar: z.strictObject({ aparelhoId: z.string().min(1).max(64), resultado }),
};

/** POST /api/aparelho/salvar: guarda o teste do aparelho de quem está logado, na creator em uso (qualquer papel). */
export async function tratarAparelho(acao: AcaoAparelho, req: Request, deps: DepsAparelho): Promise<Response> {
  if (Number(req.headers.get("content-length") ?? 0) > LIMITE_CORPO) return json(413, { erro: "grande_demais" });
  const lido = await lerPedidoJson(req, esquemas[acao]);
  if (!lido.ok) return lido.resposta;
  try {
    if (!(await deps.usuario())) return json(401, { erro: "sem_login" });
    const creator = await deps.creatorAtual();
    if (!creator) return json(404, { erro: "nao_encontrado" });
    const { aparelhoId, resultado: r } = lido.dados;
    const id = await deps.salvar({ creatorId: creator.id, aparelhoId, aparelho: rotuloDoAparelho(r.ambiente.ua, r.ambiente.standalone), resultado: r as Resultado });
    deps.log.info({ evento: "aparelho_testado" });
    return json(200, { id });
  } catch (e) {
    deps.log.error({ evento: "aparelho_erro", erro: (e as { code?: string }).code ?? "desconhecido" });
    return json(500, { erro: "interno" });
  }
}

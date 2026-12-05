import { z } from "zod";

const n = z.number().finite().min(0).max(1e12);
const erro = z.string().max(200);
const estado = z.enum(["ok", "nao_suportado", "negado", "erro"]);
/** Formato do resultado: a rota recusa o que fugir dele e a lista do operador pula linhas fora dele. */
export const esquemaResultado = z.strictObject({
  versao: z.literal(1),
  camera: z.strictObject({
    estado,
    largura: n.optional(),
    altura: n.optional(),
    qps: n.optional(),
    maxLargura: n.optional(),
    maxAltura: n.optional(),
    maxQps: n.optional(),
    microfone: estado.optional(),
    erro: erro.optional(),
  }),
  gravacao: z.strictObject({
    estado,
    formato: z.string().max(60).optional(),
    largura: n.optional(),
    altura: n.optional(),
    duracaoS: n.optional(),
    bytes: n.optional(),
    mbps: n.optional(),
    erro: erro.optional(),
  }),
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
  ambiente: z.strictObject({
    ua: z.string().max(300),
    standalone: z.boolean(),
    telaL: n,
    telaA: n,
    livreMB: n.nullable(),
    wakeLock: z.boolean(),
  }),
});

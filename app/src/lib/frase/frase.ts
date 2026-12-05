// Frase do dia: uma por creator e por dia, guardada no banco. Alterna motivacional, inspiracional e versículo.
// O texto do versículo vem sempre da lista conferida; a IA só escreve a aplicação (e as frases sem autor).
import type { Logger } from "pino";
import { z } from "zod";
import { APLICACOES_VERSICULO, RESERVA } from "./reserva";
import { VERSICULOS } from "./versiculos";

export type TipoFrase = "motivacional" | "inspiracional" | "versiculo";
export interface Frase {
  dia: string;
  tipo: TipoFrase;
  texto: string;
  referencia: string | null;
  aplicacao: string;
}
export interface DepsFrase {
  ler(creatorId: string, dia: string): Promise<Frase | null>;
  /** Insere sem sobrescrever (ON CONFLICT DO NOTHING): se outra abertura gravou antes, vale a dela. */
  gravar(creatorId: string, f: Frase): Promise<void>;
  /** Manda o pedido fixo para a IA e devolve o texto da resposta. */
  ia(pedido: string): Promise<string>;
  log: Pick<Logger, "info" | "warn" | "error">;
}

const TIPOS: TipoFrase[] = ["motivacional", "inspiracional", "versiculo"];
const diasDesde = (dia: string) => {
  const [a, m, d] = dia.split("-").map(Number);
  return Math.floor(Date.UTC(a, m - 1, d) / 86_400_000);
};
export const tipoDoDia = (dia: string): TipoFrase => TIPOS[diasDesde(dia) % 3];
export const versiculoDoDia = (dia: string) =>
  VERSICULOS[Math.floor(diasDesde(dia) / 3) % VERSICULOS.length];

const resposta = z.object({
  texto: z.string().trim().min(8).max(220).optional(),
  aplicacao: z.string().trim().min(20).max(400),
});
const TEM_AUTOR = /[—–]\s*\p{Lu}|^\s*[“"]/u;

function pedido(
  tipo: TipoFrase,
  versiculo?: { ref: string; texto: string },
): string {
  const comum =
    "Você escreve para uma creator brasileira de TikTok Shop (moda), que grava vídeos de produtos, edita, posta e cuida da própria rotina. " +
    'Tom: acolhedor, direto, português do Brasil, frases curtas, fale com ela como "você", sem emoji, sem exclamação.';
  if (tipo === "versiculo" && versiculo) {
    return `${comum}\nVersículo do dia (${versiculo.ref}): "${versiculo.texto}"\nEscreva só a aplicação: 2 ou 3 frases (até 400 caracteres) sobre como ela pode viver isso hoje, na rotina de creator. Não cite outros versículos nem pessoas.\nResponda só com JSON: {"aplicacao":"…"}`;
  }
  const estilo =
    tipo === "motivacional"
      ? "motivacional, sobre ação, constância e coragem"
      : "inspiracional, sobre propósito, gratidão e autenticidade";
  return `${comum}\nEscreva uma frase ${estilo}, original, de até 160 caracteres, sem atribuir a ninguém (sem autor, sem aspas). E a aplicação: 2 ou 3 frases (até 400 caracteres) sobre como ela usa isso hoje, na rotina de creator.\nResponda só com JSON: {"texto":"…","aplicacao":"…"}`;
}

async function gerar(
  dia: string,
  tipo: TipoFrase,
  deps: DepsFrase,
): Promise<Frase> {
  const v = tipo === "versiculo" ? versiculoDoDia(dia) : undefined;
  const indice = diasDesde(dia);
  try {
    const bruto = await deps.ia(pedido(tipo, v));
    const json = /\{[\s\S]*\}/.exec(bruto)?.[0];
    const lido = resposta.parse(JSON.parse(json ?? ""));
    if (v)
      return {
        dia,
        tipo,
        texto: v.texto,
        referencia: v.ref,
        aplicacao: lido.aplicacao,
      };
    if (!lido.texto || TEM_AUTOR.test(lido.texto))
      throw new Error("frase fora das regras");
    return {
      dia,
      tipo,
      texto: lido.texto,
      referencia: null,
      aplicacao: lido.aplicacao,
    };
  } catch (e) {
    deps.log.warn({
      evento: "frase_reserva",
      tipo,
      motivo: e instanceof Error ? e.name : typeof e,
    });
    if (v)
      return {
        dia,
        tipo,
        texto: v.texto,
        referencia: v.ref,
        aplicacao: APLICACOES_VERSICULO[indice % APLICACOES_VERSICULO.length],
      };
    const opcoes = RESERVA.filter((r) => r.tipo === tipo);
    const r = opcoes[indice % opcoes.length];
    return {
      dia,
      tipo,
      texto: r.texto,
      referencia: null,
      aplicacao: r.aplicacao,
    };
  }
}

export async function obterFrase(
  creatorId: string,
  dia: string,
  deps: DepsFrase,
): Promise<Frase> {
  const guardada = await deps.ler(creatorId, dia);
  if (guardada) return guardada;
  const nova = await gerar(dia, tipoDoDia(dia), deps);
  await deps.gravar(creatorId, nova);
  return (await deps.ler(creatorId, dia)) ?? nova;
}

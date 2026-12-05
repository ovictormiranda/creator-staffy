// Tentativas de cada take na gravação pelo app (07c2): a marca que vai no bruto (meta.take), o nome do
// arquivo e a regra de uma tentativa boa por take.
import { z } from "zod";
import type { Parte } from "./navegacao";

export interface MarcaTake {
  jeito: 1;
  cenario: number;
  parte: Parte;
  k: string;
  n: string;
  tentativa: number;
  boa: boolean;
  incompleta?: boolean;
  largura?: number;
  altura?: number;
  qps?: number;
  mbps?: number;
  duracaoS?: number;
}

const num = z.number().finite().min(0).max(1e6);
export const esquemaMarcaTake: z.ZodType<MarcaTake> = z.strictObject({
  jeito: z.literal(1),
  cenario: z.number().int().min(1).max(20),
  parte: z.enum(["gancho", "corpo", "final", "cena"]),
  k: z.string().min(1).max(40),
  n: z.string().min(1).max(40),
  tentativa: z.number().int().min(1).max(99),
  boa: z.boolean(),
  incompleta: z.boolean().optional(),
  largura: num.optional(),
  altura: num.optional(),
  qps: num.optional(),
  mbps: num.optional(),
  duracaoS: num.optional(),
});

const limpo = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export function nomeDoArquivo(
  m: Pick<MarcaTake, "cenario" | "parte" | "n" | "tentativa">,
  formato: string,
): string {
  const ext = formato.includes("webm") ? "webm" : "mp4";
  // G3 fica G3 (é o nome que o editor conhece); texto livre vira minúsculo sem acento
  const n = /^[A-Za-z]\d+$/.test(m.n) ? m.n : limpo(m.n);
  return `c${m.cenario}-${m.parte}-${n}-t${m.tentativa}.${ext}`;
}

export function proximaTentativa(
  existentes: Pick<MarcaTake, "k" | "tentativa">[],
  k: string,
): number {
  return (
    existentes
      .filter((e) => e.k === k)
      .reduce((max, e) => Math.max(max, e.tentativa), 0) + 1
  );
}

/** Marca a tentativa como a boa e desmarca as outras do mesmo take. */
export function marcarBoa<T extends { id: string; marca: MarcaTake }>(
  lista: T[],
  id: string,
): T[] {
  const k = lista.find((x) => x.id === id)?.marca.k;
  return lista.map((x) =>
    x.marca.k !== k ? x : { ...x, marca: { ...x.marca, boa: x.id === id } },
  );
}

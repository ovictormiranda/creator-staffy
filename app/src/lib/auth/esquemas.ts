import { z } from "zod";

/** E-mail do login: sem espaços nas pontas, minúsculo, formato válido, no máximo 254 caracteres. */
export const esquemaEmail = z.string().trim().toLowerCase().pipe(z.email().max(254));

/** Código de 6 dígitos; aceita colado com espaço ou traço ("123 456"). */
export const esquemaCodigo = z
  .string()
  .transform((v) => v.replace(/\D/g, ""))
  .pipe(z.string().regex(/^\d{6}$/));

export function normalizarEmail(v: string): string {
  return v.trim().toLowerCase();
}

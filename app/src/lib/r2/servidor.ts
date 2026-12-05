import "server-only";
import { serverEnvParcial } from "@/lib/env.server";
import { criarR2, type R2 } from "./cliente";

/** R2 do ambiente (bucket de staging nos previews, de prod em produção). */
export function r2DoAmbiente(): R2 {
  const e = serverEnvParcial([
    "R2_ACCOUNT_ID",
    "R2_ACCESS_KEY_ID",
    "R2_SECRET_ACCESS_KEY",
    "R2_BUCKET",
  ]);
  return criarR2({
    contaId: e.R2_ACCOUNT_ID,
    chaveId: e.R2_ACCESS_KEY_ID,
    segredo: e.R2_SECRET_ACCESS_KEY,
    bucket: e.R2_BUCKET,
  });
}

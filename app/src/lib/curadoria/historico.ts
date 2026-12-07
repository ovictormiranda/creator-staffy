// 18: o que ela já recebeu em outros produtos, para o Staffy não repetir.
import type { RoteiroProduto } from "@/lib/preparacao/tipos";
import { normalizarFrase } from "./texto";

/** Ganchos de todos os roteiros (mais recente primeiro), depois módulos e CTAs, sem repetir, até `max` frases. */
export function historicoDeRoteiros(conteudos: Pick<RoteiroProduto, "ganchos" | "modulos" | "ctas">[], max = 60): string[] {
  const vistos = new Set<string>();
  const out: string[] = [];
  // ganchos de todos os roteiros primeiro (é o que mais repete), depois módulos e CTAs
  const frases = [
    ...conteudos.flatMap((r) => (r.ganchos ?? []).map((g) => g.texto)),
    ...conteudos.flatMap((r) => (r.modulos ?? []).map((m) => m.texto)),
    ...conteudos.flatMap((r) => r.ctas ?? []),
  ];
  for (const f of frases) {
    if (typeof f !== "string" || !f.trim()) continue;
    const k = normalizarFrase(f);
    if (vistos.has(k)) continue;
    vistos.add(k);
    out.push(f.trim());
    if (out.length >= max) break;
  }
  return out;
}

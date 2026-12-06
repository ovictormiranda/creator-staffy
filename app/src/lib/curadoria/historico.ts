// 18: o que ela já recebeu em outros produtos, para o Staffy não repetir.
import type { RoteiroProduto } from "@/lib/preparacao/tipos";
import { normalizarFrase } from "./texto";

/** Ganchos, módulos e CTAs dos roteiros (mais recente primeiro), sem repetir, até `max` frases. */
export function historicoDeRoteiros(conteudos: Pick<RoteiroProduto, "ganchos" | "modulos" | "ctas">[], max = 60): string[] {
  const vistos = new Set<string>();
  const out: string[] = [];
  for (const r of conteudos) {
    const frases = [
      ...(r.ganchos ?? []).map((g) => g.texto),
      ...(r.modulos ?? []).map((m) => m.texto),
      ...(r.ctas ?? []),
    ];
    for (const f of frases) {
      if (typeof f !== "string" || !f.trim()) continue;
      const k = normalizarFrase(f);
      if (vistos.has(k)) continue;
      vistos.add(k);
      out.push(f.trim());
      if (out.length >= max) return out;
    }
  }
  return out;
}

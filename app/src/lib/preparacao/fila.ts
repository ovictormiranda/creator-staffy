import "server-only";

export function linhasDoLog(log: unknown): string[] {
  if (!Array.isArray(log)) return [];
  return log.slice(-5).map((l) => {
    const o = (l ?? {}) as Record<string, unknown>;
    const resto = Object.entries(o)
      .filter(
        ([k, v]) =>
          k !== "etapa" &&
          k !== "em" &&
          (typeof v === "string" || typeof v === "number"),
      )
      .map(([k, v]) => `${k} ${v}`)
      .join(", ");
    return `${String(o.etapa ?? "?")}${resto ? ` · ${resto}` : ""}`;
  });
}

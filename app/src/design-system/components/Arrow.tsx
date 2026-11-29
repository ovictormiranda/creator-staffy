/** Seta interna (botão "ir para", variação de StatCard). Não é exportada pelo índice. */
export function Arrow({ dir }: { dir?: "up" | "down" | "right" }) {
  const d =
    dir === "down"
      ? "M6 2v8M2.5 6.5 6 10l3.5-3.5"
      : dir === "right"
        ? "M2 8h12M9 3.5 13.5 8 9 12.5"
        : "M6 10V2M2.5 5.5 6 2l3.5 3.5";
  return (
    <svg
      viewBox={dir === "right" ? "0 0 16 16" : "0 0 12 12"}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={d} />
    </svg>
  );
}

/** Formatos usados pelos componentes (iguais aos do design system original). */

const dois = (n: number) => (n < 10 ? "0" : "") + n;

/** Relógio: 1:05 ou 1:02:05. */
export function fmtClock(segundos?: number): string {
  const s = Math.max(0, Math.floor(segundos || 0));
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  return hh > 0 ? `${hh}:${dois(mm)}:${dois(ss)}` : `${mm}:${dois(ss)}`;
}

/** Duração curta: 42s, 10min, 1h 05min. */
export function fmtDur(segundos?: number): string {
  const s = Math.max(0, Math.round(segundos || 0));
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  if (hh) return `${hh}h ${dois(mm)}min`;
  if (mm) return `${mm}min`;
  return `${s}s`;
}

/** Tamanho em pt-BR: 900 B, 2 KB, 5,5 MB, 3,0 GB. */
export function fmtBytes(bytes?: number | null): string {
  if (bytes == null) return "";
  const unidades = ["B", "KB", "MB", "GB"];
  let b = bytes;
  let i = 0;
  while (b >= 1024 && i < unidades.length - 1) {
    b /= 1024;
    i++;
  }
  return `${(i >= 2 ? b.toFixed(1) : Math.round(b)).toString().replace(".", ",")} ${unidades[i]}`;
}

/** Tempo restante de envio. */
export function fmtEta(segundos?: number | null): string {
  if (segundos == null) return "";
  if (segundos < 60) return "menos de 1 min restante";
  const m = Math.round(segundos / 60);
  return m >= 60 ? `${fmtDur(segundos)} restantes` : `${m} min restantes`;
}

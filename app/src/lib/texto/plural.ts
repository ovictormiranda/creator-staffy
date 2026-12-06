/** "1 sessão", "0 sessões", "1.234 vídeos" (pt-BR). */
export function plural(n: number, um: string, varios: string): string {
  return `${n.toLocaleString("pt-BR")} ${n === 1 ? um : varios}`;
}

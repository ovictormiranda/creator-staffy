/** Roteiro de exemplo da janelinha: cenário, parte, texto e um contador (para ver se continua andando fora do app). */
export function desenharExemplo(ctx: CanvasRenderingContext2D, t: number): void {
  const { width: l, height: a } = ctx.canvas;
  ctx.fillStyle = "#0e0e10";
  ctx.fillRect(0, 0, l, a);
  ctx.fillStyle = "#d8ff3d";
  ctx.font = "600 34px system-ui, sans-serif";
  ctx.fillText("Cenário 1 · Gancho 1", 40, 70);
  ctx.fillStyle = "#ffffff";
  ctx.font = "600 58px system-ui, sans-serif";
  ["Gente, olha o balanço", "dessa saia quando eu ando!"].forEach((linha, i) => ctx.fillText(linha, 40, 200 + i * 76));
  ctx.fillStyle = "#9a9aa2";
  ctx.font = "500 30px system-ui, sans-serif";
  ctx.fillText("⏮  ⏭  troque de parte", 40, a - 50);
  ctx.textAlign = "right";
  ctx.fillStyle = "#d8ff3d";
  ctx.font = "700 64px system-ui, sans-serif";
  ctx.fillText(String(t), l - 40, a - 40);
  ctx.textAlign = "left";
}

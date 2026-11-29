export class EnvError extends Error {
  constructor(public readonly missing: string[]) {
    super(`Variáveis de ambiente ausentes ou inválidas: ${missing.join(", ")}`);
    this.name = "EnvError";
  }
}

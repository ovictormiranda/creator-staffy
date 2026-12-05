import "server-only";
import pino, { type DestinationStream, type Logger } from "pino";

// Qualquer campo cujo nome lembre credencial vira [redacted], em até 4 níveis.
// Pega também os nomes das variáveis do projeto (ANTHROPIC_API_KEY, ...),
// cabeçalhos (authorization, cookie, x-api-key) e o SDK S3 (secretAccessKey).
const NOME_SENSIVEL = /key|secret|token|authorization|password|cookie/i;
const PROFUNDIDADE = 4;
const CENSURA = "[redacted]";

export function redigir(valor: unknown, nivel = 0): unknown {
  if (nivel >= PROFUNDIDADE || valor === null || typeof valor !== "object")
    return valor;
  if (Array.isArray(valor))
    return valor.map((item) => redigir(item, nivel + 1));
  return Object.fromEntries(
    Object.entries(valor).map(([chave, v]) => [
      chave,
      NOME_SENSIVEL.test(chave) ? CENSURA : redigir(v, nivel + 1),
    ]),
  );
}

export function createLogger(destino?: DestinationStream): Logger {
  return pino(
    {
      level: process.env.NODE_ENV === "production" ? "info" : "debug",
      formatters: {
        log: (objeto) => redigir(objeto) as Record<string, unknown>,
      },
    },
    destino,
  );
}

export const logger = createLogger();

/** Use sempre este em vez de logger.child: o Pino não passa os campos fixos pelo formatter. */
export function childOf(
  pai: Logger,
  bindings: Record<string, unknown>,
): Logger {
  return pai.child(redigir(bindings) as Record<string, unknown>);
}

export function childLogger(bindings: Record<string, unknown>): Logger {
  return childOf(logger, bindings);
}

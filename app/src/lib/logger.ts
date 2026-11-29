import "server-only";
import pino, { type DestinationStream, type Logger } from "pino";

// O Pino não aceita padrões de nome (ex.: "*Key"); listamos os nomes sensíveis
// no nível de cima e um nível abaixo.
const NOMES_SENSIVEIS = [
  "apiKey",
  "key",
  "secret",
  "token",
  "accessToken",
  "refreshToken",
  "authorization",
  "password",
  "serviceRoleKey",
  "cookie",
];
const CAMINHOS = NOMES_SENSIVEIS.flatMap((nome) => [nome, `*.${nome}`]);

export function createLogger(destino?: DestinationStream): Logger {
  return pino(
    {
      level: process.env.NODE_ENV === "production" ? "info" : "debug",
      redact: { paths: CAMINHOS, censor: "[redacted]" },
    },
    destino,
  );
}

export const logger = createLogger();

export function childLogger(bindings: Record<string, unknown>): Logger {
  return logger.child(bindings);
}

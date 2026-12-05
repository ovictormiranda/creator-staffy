import { Writable } from "node:stream";
import { childOf, createLogger } from "@/lib/logger";

function capturar() {
  const linhas: string[] = [];
  const destino = new Writable({
    write(chunk, _enc, cb) {
      linhas.push(chunk.toString());
      cb();
    },
  });
  return { destino, saida: () => linhas.join("") };
}

it("esconde chaves, tokens e segredos, inclusive aninhados", () => {
  const { destino, saida } = capturar();
  const log = createLogger(destino);
  log.info(
    {
      apiKey: "valor-a",
      authorization: "valor-b",
      token: "valor-c",
      nested: { secret: "valor-d" },
    },
    "teste",
  );
  const texto = saida();
  for (const valor of ["valor-a", "valor-b", "valor-c", "valor-d"]) {
    expect(texto).not.toContain(valor);
  }
  expect(texto.match(/\[redacted\]/g)?.length).toBe(4);
});

it("esconde as variáveis do projeto, cabeçalhos e credenciais do S3 em até 3 níveis", () => {
  const { destino, saida } = capturar();
  const log = createLogger(destino);
  log.info({
    env: { ANTHROPIC_API_KEY: "valor-e", SUPABASE_SERVICE_ROLE_KEY: "valor-f" },
    req: {
      headers: {
        authorization: "valor-g",
        cookie: "valor-h",
        "x-api-key": "valor-i",
      },
    },
    credentials: { secretAccessKey: "valor-j", accessKeyId: "valor-k" },
    apikey: "valor-l",
    sessao: { id: "s1", status: "gravado" },
  });
  const texto = saida();
  for (const valor of [
    "valor-e",
    "valor-f",
    "valor-g",
    "valor-h",
    "valor-i",
    "valor-j",
    "valor-k",
    "valor-l",
  ]) {
    expect(texto).not.toContain(valor);
  }
  expect(texto).toContain('"status":"gravado"');
});

it("esconde segredos também nos campos fixos de um logger filho", () => {
  const { destino, saida } = capturar();
  childOf(createLogger(destino), { apiKey: "valor-m", job: "j1" }).info("oi");
  expect(saida()).not.toContain("valor-m");
  expect(saida()).toContain('"job":"j1"');
});

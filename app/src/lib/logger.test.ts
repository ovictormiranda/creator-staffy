import { Writable } from "node:stream";
import { createLogger } from "@/lib/logger";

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
    { apiKey: "valor-a", authorization: "valor-b", token: "valor-c", nested: { secret: "valor-d" } },
    "teste",
  );
  const texto = saida();
  for (const valor of ["valor-a", "valor-b", "valor-c", "valor-d"]) {
    expect(texto).not.toContain(valor);
  }
  expect(texto.match(/\[redacted\]/g)?.length).toBe(4);
});

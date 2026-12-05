import { readFileSync } from "node:fs";
import { join } from "node:path";

it("as funções do Vercel rodam em São Paulo, ao lado do Supabase", () => {
  const config = JSON.parse(
    readFileSync(join(__dirname, "..", "..", "vercel.json"), "utf8"),
  );
  expect(config.regions).toEqual(["gru1"]);
});

it("a limpeza da lixeira roda uma vez por dia (o plano Hobby só permite diária)", () => {
  const config = JSON.parse(
    readFileSync(join(__dirname, "..", "..", "vercel.json"), "utf8"),
  );
  expect(config.crons).toEqual([
    { path: "/api/cron/limpeza", schedule: "17 13 * * *" },
  ]);
});

import { readFileSync } from "node:fs";
import { join } from "node:path";

it("as funções do Vercel rodam em São Paulo, ao lado do Supabase", () => {
  const config = JSON.parse(readFileSync(join(__dirname, "..", "..", "vercel.json"), "utf8"));
  expect(config.regions).toEqual(["gru1"]);
});

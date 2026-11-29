// Faz o build com valores-sentinela nas variáveis do servidor e falha se algum
// deles aparecer nos arquivos enviados ao navegador (.next/static).
import { execSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const CHAVES = [
  "SUPABASE_SERVICE_ROLE_KEY",
  "ANTHROPIC_API_KEY",
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET",
  "RESEND_API_KEY",
  ...(process.env.CHECK_BUNDLE_EXTRA_KEYS?.split(",").filter(Boolean) ?? []),
];
const sentinelas = Object.fromEntries(CHAVES.map((k) => [k, `sentinela-nao-vazar-${k}`]));

execSync("npx next build", { stdio: "inherit", env: { ...process.env, ...sentinelas } });

function arquivos(dir) {
  return readdirSync(dir).flatMap((nome) => {
    const caminho = join(dir, nome);
    return statSync(caminho).isDirectory() ? arquivos(caminho) : [caminho];
  });
}

const vazamentos = [];
for (const arquivo of arquivos(".next/static")) {
  const conteudo = readFileSync(arquivo, "utf8");
  for (const [chave, valor] of Object.entries(sentinelas)) {
    if (conteudo.includes(valor)) vazamentos.push(`${chave} em ${arquivo}`);
  }
}

if (vazamentos.length) {
  console.error(`Segredo no bundle do cliente:\n${vazamentos.join("\n")}`);
  process.exit(1);
}
console.log(`check:bundle ok (${CHAVES.length} chaves conferidas)`);

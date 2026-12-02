// Faz o build com valores-sentinela nas variáveis do servidor e falha se algum
// deles aparecer no que vai para o navegador: o JS/CSS (.next/static) e as páginas
// pré-renderadas (HTML e payload RSC em .next/server/app e .next/server/pages).
import { execSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const CHAVES = [
  "SUPABASE_SECRET_KEY",
  "ANTHROPIC_API_KEY",
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET",
  "RESEND_API_KEY",
  "TURNSTILE_SECRET_KEY",
  "CRON_SECRET",
  "VAPID_PRIVATE_KEY",
  "AVISOS_SECRET",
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

const PRE_RENDERADOS = /\.(html|rsc|body|meta)$/;
const alvos = [
  ...arquivos(".next/static"),
  ...[".next/server/app", ".next/server/pages"]
    .filter((dir) => existsSync(dir))
    .flatMap(arquivos)
    .filter((arquivo) => PRE_RENDERADOS.test(arquivo)),
];

const vazamentos = [];
for (const arquivo of alvos) {
  const conteudo = readFileSync(arquivo, "utf8");
  for (const [chave, valor] of Object.entries(sentinelas)) {
    if (conteudo.includes(valor)) vazamentos.push(`${chave} em ${arquivo}`);
  }
}

if (vazamentos.length) {
  console.error(`Segredo no bundle do cliente:\n${vazamentos.join("\n")}`);
  process.exit(1);
}
console.log(`check:bundle ok (${CHAVES.length} chaves em ${alvos.length} arquivos)`);

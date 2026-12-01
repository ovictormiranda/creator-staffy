import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fazerBackup, type Manifesto } from "./backup.ts";

const sha = (p: string) => createHash("sha256").update(readFileSync(p)).digest("hex");

function montarOrigem() {
  const raiz = mkdtempSync(join(tmpdir(), "mig-origem-"));
  const creatoros = join(raiz, "creatoros");
  mkdirSync(join(creatoros, "dados"), { recursive: true });
  mkdirSync(join(creatoros, "perfis", "creator-principal", "desempenho"), { recursive: true });
  writeFileSync(join(creatoros, "CreatorOS Estúdio.html"), "<html>proto</html>");
  writeFileSync(join(creatoros, "dados", "creatoros.db"), Buffer.from([1, 2, 3]));
  writeFileSync(join(creatoros, "perfis", "creator-principal", "perfil.md"), "# perfil");
  writeFileSync(join(creatoros, "perfis", "creator-principal", "desempenho", "gmv.tsv"), "a\tb");
  const nuvem = join(raiz, "nuvem.json");
  writeFileSync(nuvem, JSON.stringify({ colecoes: {} }));
  const destino = join(raiz, "dados-destino");
  return { creatoros, nuvem, destino };
}

const agora = new Date("2026-12-01T13:05:09-03:00");

it("copia as quatro fontes e escreve o manifesto com tamanho e sha256", async () => {
  const o = montarOrigem();
  const { pasta, manifesto } = await fazerBackup({ creatoros: o.creatoros, backupNuvem: o.nuvem }, o.destino, agora);
  expect(pasta).toBe(join(o.destino, "backup-20261201-130509"));
  const esperados = ["nuvem.json", "prototipo.html", "creatoros.db", "perfis/perfil.md", "perfis/desempenho/gmv.tsv"];
  expect(manifesto.itens.map((i) => i.destino).sort()).toEqual([...esperados].sort());
  for (const item of manifesto.itens) {
    const caminho = join(pasta, item.destino);
    expect(sha(caminho)).toBe(item.sha256);
    expect(statSync(caminho).size).toBe(item.bytes);
    expect(sha(item.origem)).toBe(item.sha256);
  }
  const gravado = JSON.parse(readFileSync(join(pasta, "manifesto.json"), "utf8")) as Manifesto;
  expect(gravado).toEqual(manifesto);
});

it("pasta de destino que já existe: recusa e não mexe em nada", async () => {
  const o = montarOrigem();
  const pasta = join(o.destino, "backup-20261201-130509");
  mkdirSync(pasta, { recursive: true });
  writeFileSync(join(pasta, "x.txt"), "antigo");
  await expect(fazerBackup({ creatoros: o.creatoros, backupNuvem: o.nuvem }, o.destino, agora)).rejects.toThrow(/já existe/);
  expect(readdirSync(pasta)).toEqual(["x.txt"]);
  expect(readFileSync(join(pasta, "x.txt"), "utf8")).toBe("antigo");
});

it("não altera a origem", async () => {
  const o = montarOrigem();
  const html = join(o.creatoros, "CreatorOS Estúdio.html");
  const antes = { mtime: statSync(html).mtimeMs, sha: sha(html) };
  await fazerBackup({ creatoros: o.creatoros, backupNuvem: o.nuvem }, o.destino, agora);
  expect({ mtime: statSync(html).mtimeMs, sha: sha(html) }).toEqual(antes);
  expect(existsSync(html)).toBe(true);
});

it("fonte faltando: erro claro e nenhuma pasta criada", async () => {
  const o = montarOrigem();
  await expect(fazerBackup({ creatoros: o.creatoros, backupNuvem: join(o.creatoros, "nao-existe.json") }, o.destino, agora)).rejects.toThrow(/nao-existe\.json/);
  expect(existsSync(join(o.destino, "backup-20261201-130509"))).toBe(false);
});

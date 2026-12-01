import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";

export interface ItemManifesto {
  origem: string;
  destino: string;
  bytes: number;
  sha256: string;
}
export interface Manifesto {
  criado_em: string;
  itens: ItemManifesto[];
}

/** "AAAAMMDD-HHMMSS" no horário de São Paulo (o mesmo em qualquer máquina). */
export function carimbo(agora: Date): string {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(agora)
      .map((p) => [p.type, p.value]),
  );
  return `${partes.year}${partes.month}${partes.day}-${partes.hour}${partes.minute}${partes.second}`;
}

const sha256 = (caminho: string) => createHash("sha256").update(readFileSync(caminho)).digest("hex");

function arquivosDe(pasta: string): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const c = join(pasta, nome);
    return statSync(c).isDirectory() ? arquivosDe(c) : [c];
  });
}

/**
 * Copia as fontes do protótipo para destinoRaiz/backup-<carimbo>/ e escreve o manifesto.
 * Nunca sobrescreve: se a pasta já existir, recusa. Só lê a origem.
 */
export async function fazerBackup(
  fontes: { creatoros: string; backupNuvem: string },
  destinoRaiz: string,
  agora: Date,
): Promise<{ pasta: string; manifesto: Manifesto }> {
  const perfis = join(fontes.creatoros, "perfis", "creator-principal");
  const pares: [string, string][] = [
    [fontes.backupNuvem, "nuvem.json"],
    [join(fontes.creatoros, "CreatorOS Estúdio.html"), "prototipo.html"],
    [join(fontes.creatoros, "dados", "creatoros.db"), "creatoros.db"],
  ];
  for (const [origem] of pares) if (!existsSync(origem)) throw new Error(`fonte não encontrada: ${origem}`);
  if (!existsSync(perfis)) throw new Error(`fonte não encontrada: ${perfis}`);
  for (const arquivo of arquivosDe(perfis)) pares.push([arquivo, join("perfis", relative(perfis, arquivo))]);

  const pasta = join(destinoRaiz, `backup-${carimbo(agora)}`);
  if (existsSync(pasta)) throw new Error(`a pasta de backup já existe: ${pasta}`);
  mkdirSync(pasta, { recursive: true });

  const itens: ItemManifesto[] = pares.map(([origem, destino]) => {
    const alvo = join(pasta, destino);
    mkdirSync(dirname(alvo), { recursive: true });
    copyFileSync(origem, alvo);
    const hash = sha256(alvo);
    if (hash !== sha256(origem)) throw new Error(`cópia diferente da origem: ${origem}`);
    return { origem, destino: destino.split("\\").join("/"), bytes: statSync(alvo).size, sha256: hash };
  });
  const manifesto: Manifesto = { criado_em: agora.toISOString(), itens };
  writeFileSync(join(pasta, "manifesto.json"), JSON.stringify(manifesto, null, 2));
  return { pasta, manifesto };
}

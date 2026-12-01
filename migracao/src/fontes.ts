import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { Manifesto } from "./backup.ts";

export type Registro = Record<string, unknown>;
export const COLECOES = ["sessoes", "posts", "producao", "roteiros", "agenda", "amostras"] as const;
export const TABELAS_SQLITE = ["produtos", "videos", "gmv", "comentarios", "respostas_roteiro", "agenda"] as const;
export type Colecao = (typeof COLECOES)[number];
export type TabelaSqlite = (typeof TABELAS_SQLITE)[number];

export interface Documento {
  caminho: string;
  conteudo: string;
  sha256: string;
}
export interface Fontes {
  nuvem: Record<Colecao, Registro[]>;
  curadoria: Record<string, unknown>;
  sqlite: Record<TabelaSqlite, Registro[]>;
  documentos: Documento[];
}

const sha256 = (b: Buffer) => createHash("sha256").update(b).digest("hex");

/** Lê a cópia do backup, conferindo cada arquivo contra o manifesto antes. */
export function lerFontes(pasta: string): Fontes {
  const manifesto = JSON.parse(readFileSync(join(pasta, "manifesto.json"), "utf8")) as Manifesto;
  for (const item of manifesto.itens) {
    if (sha256(readFileSync(join(pasta, item.destino))) !== item.sha256) {
      throw new Error(`arquivo alterado depois do backup: ${item.destino}`);
    }
  }

  const bruto = JSON.parse(readFileSync(join(pasta, "nuvem.json"), "utf8")) as { colecoes: Record<string, Registro[]> };
  const nuvem = Object.fromEntries(
    COLECOES.map((c) => [c, (bruto.colecoes[c] ?? []).map((d) => ("data" in d && d.data ? (d.data as Registro) : d))]),
  ) as Record<Colecao, Registro[]>;

  const html = readFileSync(join(pasta, "prototipo.html"), "utf8");
  const bloco = html.match(/<script[^>]*id="cos-data"[^>]*>([\s\S]*?)<\/script>/);
  if (!bloco) throw new Error("curadoria (cos-data) não encontrada no prototipo.html");
  const curadoria = JSON.parse(bloco[1]) as Record<string, unknown>;

  const db = new DatabaseSync(join(pasta, "creatoros.db"), { readOnly: true });
  const sqlite = Object.fromEntries(
    TABELAS_SQLITE.map((t) => [t, db.prepare(`SELECT * FROM "${t}"`).all() as Registro[]]),
  ) as Record<TabelaSqlite, Registro[]>;
  db.close();

  const documentos = manifesto.itens
    .filter((i) => i.destino.startsWith("perfis/"))
    .map((i) => ({ caminho: i.destino.slice("perfis/".length), conteudo: readFileSync(join(pasta, i.destino), "utf8"), sha256: i.sha256 }));

  return { nuvem, curadoria, sqlite, documentos };
}

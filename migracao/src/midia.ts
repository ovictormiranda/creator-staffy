// Cópia dos vídeos finais e das capas do protótipo (creatoros/videos-edited) para o R2.
// Acha cada arquivo pela pasta do produto, envia o que falta (confere o tamanho no R2) e grava as chaves
// numa transação. Para tudo se algum vídeo não tiver exatamente um arquivo correspondente.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { AwsClient } from "aws4fetch";
import type pg from "pg";

export interface VideoAlvo {
  id: string;
  creatorId: string;
  sessaoId: string;
  sessaoLegado: string;
  legadoId: string;
  arquivo: string;
  produto: string | null;
}

export interface ItemCopia {
  videoId: string;
  creatorId: string;
  sessaoId: string;
  video: string;
  capa: string | null;
}

export interface DestinoMidia {
  tamanho(chave: string): Promise<number | null>;
  colocar(chave: string, arquivo: string, tipo: string): Promise<void>;
}

const NOME_SEGURO = /^[A-Za-z0-9._-]+$/;
const ehArquivo = (p: string) => existsSync(p) && statSync(p).isFile();

/** Pastas <data>/<produto> com esse nome exato (pastas -vN e de descarte têm outro nome e ficam de fora). */
function pastasDoProduto(raiz: string, produto: string): string[] {
  return readdirSync(raiz, { withFileTypes: true })
    .filter((d) => d.isDirectory() && /^\d{4}-\d{2}-\d{2}$/.test(d.name))
    .map((d) => join(raiz, d.name, produto))
    .filter((p) => existsSync(p) && statSync(p).isDirectory());
}

export function planejarCopia(videos: VideoAlvo[], pastaEditados: string, mapa: Record<string, string> = {}): { itens: ItemCopia[]; problemas: string[] } {
  const raiz = resolve(pastaEditados);
  const itens: ItemCopia[] = [];
  const problemas: string[] = [];
  for (const v of videos) {
    const erro = (m: string) => problemas.push(`${v.legadoId}: ${m}`);
    if (!v.arquivo || !NOME_SEGURO.test(v.arquivo) || v.arquivo.startsWith(".")) {
      erro(`nome de arquivo inválido ("${v.arquivo}")`);
      continue;
    }
    let pasta: string;
    if (mapa[v.sessaoLegado]) {
      pasta = resolve(raiz, mapa[v.sessaoLegado]);
      if (pasta !== raiz && !pasta.startsWith(raiz + sep)) {
        erro(`pasta do mapa fora de ${raiz}`);
        continue;
      }
    } else {
      if (!v.produto || !NOME_SEGURO.test(v.produto)) {
        erro("sessão sem produto; informe a pasta no mapa");
        continue;
      }
      const pastas = pastasDoProduto(raiz, v.produto);
      if (pastas.length !== 1) {
        erro(`produto "${v.produto}" em ${pastas.length} pastas (${pastas.map((p) => relative(raiz, p)).join(", ") || "nenhuma"}); informe no mapa`);
        continue;
      }
      pasta = pastas[0];
    }
    const video = [join(pasta, `${v.arquivo}.mp4`), join(pasta, "app", `${v.arquivo}.mp4`)].find(ehArquivo);
    if (!video) {
      erro(`não achei ${v.arquivo}.mp4 em ${relative(raiz, pasta) || "."}`);
      continue;
    }
    const capa = join(pasta, "capas", `${v.arquivo}.jpg`);
    itens.push({ videoId: v.id, creatorId: v.creatorId, sessaoId: v.sessaoId, video, capa: ehArquivo(capa) ? capa : null });
  }
  return { itens, problemas };
}

export async function lerVideosAlvo(db: pg.Client, handle: string): Promise<VideoAlvo[]> {
  const r = await db.query(
    `SELECT v.id, v.creator_id, v.sessao_id, s.legado_id AS sessao_legado, v.legado_id, coalesce(v.legado->>'arquivo', '') AS arquivo,
            p.legado_id AS produto
       FROM public.videos v
       JOIN public.creators c ON c.id = v.creator_id
       JOIN public.sessoes s ON s.id = v.sessao_id
       LEFT JOIN public.produtos p ON p.id = s.produto_id
      WHERE c.handle = $1 AND v.legado_id IS NOT NULL AND v.deleted_at IS NULL
      ORDER BY v.legado_id`,
    [handle],
  );
  return r.rows.map((l) => ({
    id: l.id,
    creatorId: l.creator_id,
    sessaoId: l.sessao_id,
    sessaoLegado: l.sessao_legado ?? "",
    legadoId: l.legado_id,
    arquivo: l.arquivo,
    produto: l.produto,
  }));
}

export async function copiarMidia(opcoes: {
  db: pg.Client;
  r2: DestinoMidia;
  pastaEditados: string;
  handle: string;
  mapa?: Record<string, string>;
  aoProgredir?: (feitos: number, total: number) => void;
}): Promise<{ enviados: number; jaExistiam: number; capas: number; problemas: string[] }> {
  const { itens, problemas } = planejarCopia(await lerVideosAlvo(opcoes.db, opcoes.handle), opcoes.pastaEditados, opcoes.mapa);
  if (problemas.length) return { enviados: 0, jaExistiam: 0, capas: 0, problemas };

  let enviados = 0;
  let jaExistiam = 0;
  let capas = 0;
  const chaves: { id: string; video: string; capa: string | null }[] = [];
  const garantir = async (chave: string, arquivo: string, tipo: string) => {
    if ((await opcoes.r2.tamanho(chave)) === statSync(arquivo).size) return false;
    await opcoes.r2.colocar(chave, arquivo, tipo);
    return true;
  };
  for (const [i, it] of itens.entries()) {
    const base = `c/${it.creatorId}`;
    const chaveVideo = `${base}/final/${it.sessaoId}/${it.videoId}.mp4`;
    const chaveCapa = it.capa ? `${base}/capas/${it.sessaoId}/${it.videoId}.jpg` : null;
    if (await garantir(chaveVideo, it.video, "video/mp4")) enviados++;
    else jaExistiam++;
    if (it.capa && chaveCapa && (await garantir(chaveCapa, it.capa, "image/jpeg"))) capas++;
    chaves.push({ id: it.videoId, video: chaveVideo, capa: chaveCapa });
    opcoes.aoProgredir?.(i + 1, itens.length);
  }

  await opcoes.db.query("BEGIN");
  try {
    for (const c of chaves) {
      await opcoes.db.query(
        `UPDATE public.videos SET r2_key = $2, capa_r2_key = $3
          WHERE id = $1 AND (r2_key IS DISTINCT FROM $2 OR capa_r2_key IS DISTINCT FROM $3)`,
        [c.id, c.video, c.capa],
      );
    }
    await opcoes.db.query("COMMIT");
  } catch (e) {
    await opcoes.db.query("ROLLBACK");
    throw e;
  }
  return { enviados, jaExistiam, capas, problemas: [] };
}

/** Destino real: bucket do R2 pelas variáveis R2_* do terminal (nunca impressas). */
export function destinoR2(env: Record<string, string | undefined> = process.env): DestinoMidia {
  const faltando = ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET"].filter((k) => !env[k]);
  if (faltando.length) throw new Error(`defina ${faltando.join(", ")} só neste terminal`);
  const aws = new AwsClient({ accessKeyId: env.R2_ACCESS_KEY_ID!, secretAccessKey: env.R2_SECRET_ACCESS_KEY!, service: "s3", region: "auto" });
  const url = (chave: string) => `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${env.R2_BUCKET}/${chave.split("/").map(encodeURIComponent).join("/")}`;
  return {
    async tamanho(chave) {
      const r = await aws.fetch(url(chave), { method: "HEAD" });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(`R2 HEAD ${r.status}`);
      return Number(r.headers.get("content-length"));
    },
    async colocar(chave, arquivo, tipo) {
      const r = await aws.fetch(url(chave), { method: "PUT", body: readFileSync(arquivo), headers: { "content-type": tipo } });
      if (!r.ok) throw new Error(`R2 PUT ${r.status}`);
    },
  };
}

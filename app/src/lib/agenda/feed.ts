// GET /api/agenda/feed/<token>.ics: a agenda de uma pessoa, com a mesma regra de visibilidade do banco.
import { gerarIcs, type ExcecaoIcs, type SerieIcs } from "./ics";

export interface SerieFeed extends SerieIcs {
  visibilidade: "equipe" | "so_eu";
  criadoPor: string | null;
}
export interface DepsFeed {
  dono(token: string): Promise<{ userId: string; creatorId: string } | null>;
  nomeCreator(creatorId: string): Promise<string>;
  series(creatorId: string): Promise<SerieFeed[]>;
  excecoes(ids: string[]): Promise<ExcecaoIcs[]>;
}

const TOKEN = /^[0-9a-f]{64}$/;

export async function tratarFeed(
  param: string,
  deps: DepsFeed,
  agora: Date,
): Promise<Response> {
  const token = param.replace(/\.ics$/, "");
  const nada = () =>
    new Response("Não encontrado", {
      status: 404,
      headers: { "cache-control": "no-store" },
    });
  if (!TOKEN.test(token)) return nada();
  const dono = await deps.dono(token);
  if (!dono) return nada();
  const series = (await deps.series(dono.creatorId)).filter(
    (s) => s.visibilidade === "equipe" || s.criadoPor === dono.userId,
  );
  const excecoes = series.length
    ? await deps.excecoes(series.map((s) => s.id))
    : [];
  const ics = gerarIcs(
    series,
    excecoes,
    `Creator Staffy · ${await deps.nomeCreator(dono.creatorId)}`,
    agora,
  );
  return new Response(ics, {
    status: 200,
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "cache-control": "private, max-age=300",
    },
  });
}

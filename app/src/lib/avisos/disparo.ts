// Avisos no celular: a cada minuto, acha as ocorrências cujo horário de aviso acabou de chegar e manda o push
// só para quem criou o compromisso. Cada aviso é registrado antes de sair, então sai uma vez só.
import type { Logger } from "pino";
import {
  expandir,
  type Excecao,
  type StatusOcorrencia,
} from "@/lib/agenda/recorrencia";
import { partesLocais, somarDias } from "@/lib/agenda/tempo";

export interface SerieAviso {
  id: string;
  criadoPor: string | null;
  titulo: string;
  inicio: Date;
  fim: Date;
  diaInteiro: boolean;
  rrule: string | null;
  avisoMin: number;
}
export interface Inscricao {
  endpoint: string;
  p256dh: string;
  auth: string;
}
export interface Mensagem {
  titulo: string;
  corpo: string;
  url: string;
}
export interface DepsDisparo {
  series(): Promise<SerieAviso[]>;
  excecoes(ids: string[]): Promise<(Excecao & { serieId: string })[]>;
  registrar(compromissoId: string, inicio: Date): Promise<boolean>;
  inscricoes(userId: string): Promise<Inscricao[]>;
  /** Devolve o status HTTP do serviço de push (201 = entregue). */
  enviar(i: Inscricao, m: Mensagem): Promise<number>;
  desativar(endpoint: string): Promise<void>;
  log: Pick<Logger, "info" | "warn" | "error">;
}

export const TOLERANCIA_MIN = 5;
const MIN = 60_000;

export function mensagem(
  o: { titulo: string; inicio: Date; diaInteiro: boolean; avisoMin: number },
  agora: Date,
): Mensagem {
  const dia = partesLocais(o.inicio).dia;
  const hoje = partesLocais(agora).dia;
  const quando =
    dia === hoje
      ? "Hoje"
      : dia === somarDias(hoje, 1)
        ? "Amanhã"
        : dia.split("-").reverse().slice(0, 2).join("/");
  const corpo = o.diaInteiro
    ? quando
    : dia === hoje
      ? `Começa às ${partesLocais(o.inicio).hora}`
      : `${quando} às ${partesLocais(o.inicio).hora}`;
  return { titulo: o.titulo, corpo, url: `/app/agenda?visao=dia&dia=${dia}` };
}

export async function disparar(
  deps: DepsDisparo,
  agora: Date,
): Promise<{ avisos: number; enviados: number }> {
  const series = (await deps.series()).filter((s) => s.criadoPor);
  if (!series.length) return { avisos: 0, enviados: 0 };
  const exc = await deps.excecoes(series.map((s) => s.id));
  const de = new Date(agora.getTime() - 2 * 24 * 60 * MIN);
  const ate = new Date(agora.getTime() + 2 * 24 * 60 * MIN);
  let avisos = 0;
  let enviados = 0;
  for (const s of series) {
    const ocorrencias = expandir(
      s,
      exc.filter((e) => e.serieId === s.id),
      de,
      ate,
    );
    for (const o of ocorrencias) {
      const status: StatusOcorrencia | null = o.status;
      if (status === "cancelado" || (status === "adiado" && !o.movida))
        continue;
      const hora = o.inicio.getTime() - s.avisoMin * MIN;
      if (
        hora > agora.getTime() ||
        hora <= agora.getTime() - TOLERANCIA_MIN * MIN
      )
        continue;
      if (!(await deps.registrar(s.id, o.inicio))) continue;
      avisos++;
      const m = mensagem(
        {
          titulo: s.titulo,
          inicio: o.inicio,
          diaInteiro: s.diaInteiro,
          avisoMin: s.avisoMin,
        },
        agora,
      );
      for (const i of await deps.inscricoes(s.criadoPor!)) {
        try {
          const r = await deps.enviar(i, m);
          if (r === 404 || r === 410) await deps.desativar(i.endpoint);
          else if (r >= 200 && r < 300) enviados++;
        } catch {
          deps.log.warn({ evento: "aviso_falhou" });
        }
      }
    }
  }
  deps.log.info({ evento: "avisos_disparados", avisos, enviados });
  return { avisos, enviados };
}

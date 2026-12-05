// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { paraUtc } from "@/lib/agenda/tempo";
import {
  disparar,
  mensagem,
  type DepsDisparo,
  type SerieAviso,
} from "./disparo";

const DONA = "dona";
const OPER = "oper";
const serie = (extra: Partial<SerieAviso> = {}): SerieAviso => ({
  id: "s1",
  criadoPor: DONA,
  titulo: "Treino",
  inicio: paraUtc("2026-12-02", "07:00"),
  fim: paraUtc("2026-12-02", "08:00"),
  diaInteiro: false,
  rrule: null,
  avisoMin: 15,
  ...extra,
});

function montar(
  series: SerieAviso[],
  excecoes: {
    serieId: string;
    inicioOriginal: Date;
    novoInicio?: Date;
    novoFim?: Date;
    status?: "aconteceu" | "adiado" | "cancelado";
  }[] = [],
  resposta = 201,
) {
  const registrados = new Set<string>();
  const enviados: { endpoint: string; titulo: string; corpo: string }[] = [];
  const deps: DepsDisparo = {
    series: async () => series,
    excecoes: async () => excecoes,
    registrar: vi.fn(async (id: string, inicio: Date) => {
      const k = `${id}|${inicio.toISOString()}`;
      if (registrados.has(k)) return false;
      registrados.add(k);
      return true;
    }),
    inscricoes: async (userId: string) =>
      (
        ({
          [DONA]: [{ endpoint: "https://push/dona", p256dh: "k", auth: "a" }],
          [OPER]: [{ endpoint: "https://push/oper", p256dh: "k", auth: "a" }],
        }) as Record<
          string,
          { endpoint: string; p256dh: string; auth: string }[]
        >
      )[userId] ?? [],
    enviar: vi.fn(async (i, m) => {
      enviados.push({ endpoint: i.endpoint, titulo: m.titulo, corpo: m.corpo });
      return resposta;
    }),
    desativar: vi.fn(async () => {}),
    log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  };
  return { deps, enviados };
}
const as = (h: string) => paraUtc("2026-12-02", h);

describe("disparar", () => {
  it("avisa uma vez, mesmo com dois disparos no mesmo minuto", async () => {
    const { deps, enviados } = montar([serie()]);
    await disparar(deps, as("06:45"));
    await disparar(deps, as("06:45"));
    expect(enviados).toEqual([
      {
        endpoint: "https://push/dona",
        titulo: "Treino",
        corpo: "Começa às 07:00",
      },
    ]);
  });
  it("atraso de 3 min ainda avisa; 6 min não; antes da hora não", async () => {
    expect(
      await (async () => {
        const m = montar([serie()]);
        await disparar(m.deps, as("06:48"));
        return m.enviados.length;
      })(),
    ).toBe(1);
    expect(
      await (async () => {
        const m = montar([serie()]);
        await disparar(m.deps, as("06:51"));
        return m.enviados.length;
      })(),
    ).toBe(0);
    expect(
      await (async () => {
        const m = montar([serie()]);
        await disparar(m.deps, as("06:40"));
        return m.enviados.length;
      })(),
    ).toBe(0);
  });
  it("o aviso vai só para quem criou o compromisso", async () => {
    const { deps, enviados } = montar([serie()]);
    await disparar(deps, as("06:45"));
    expect(enviados.map((e) => e.endpoint)).toEqual(["https://push/dona"]);
  });
  it("cancelada não avisa; adiada avisa no novo horário", async () => {
    const s = serie({ rrule: "FREQ=DAILY" });
    const c = montar(
      [s],
      [{ serieId: "s1", inicioOriginal: as("07:00"), status: "cancelado" }],
    );
    await disparar(c.deps, as("06:45"));
    expect(c.enviados).toHaveLength(0);
    const a = montar(
      [s],
      [
        {
          serieId: "s1",
          inicioOriginal: as("07:00"),
          status: "adiado",
          novoInicio: as("10:00"),
          novoFim: as("11:00"),
        },
      ],
    );
    await disparar(a.deps, as("06:45"));
    expect(a.enviados).toHaveLength(0);
    await disparar(a.deps, as("09:45"));
    expect(a.enviados).toHaveLength(1);
  });
  it("série que se repete avisa a ocorrência do dia", async () => {
    const { deps, enviados } = montar([
      serie({
        inicio: paraUtc("2026-11-20", "07:00"),
        fim: paraUtc("2026-11-20", "08:00"),
        rrule: "FREQ=DAILY",
      }),
    ]);
    await disparar(deps, as("06:45"));
    expect(enviados).toHaveLength(1);
  });
  it("compromisso único adiado por mais de 2 dias ainda avisa no novo horário", async () => {
    const s = serie({
      inicio: paraUtc("2026-11-25", "07:00"),
      fim: paraUtc("2026-11-25", "08:00"),
    });
    const { deps, enviados } = montar(
      [s],
      [
        {
          serieId: "s1",
          inicioOriginal: paraUtc("2026-11-25", "07:00"),
          status: "adiado",
          novoInicio: as("07:00"),
          novoFim: as("08:00"),
        },
      ],
    );
    await disparar(deps, as("06:45"));
    expect(enviados).toHaveLength(1);
  });
  it("inscrição recusada (410) é desativada", async () => {
    const { deps } = montar([serie()], [], 410);
    await disparar(deps, as("06:45"));
    expect(deps.desativar).toHaveBeenCalledWith("https://push/dona");
  });
});

describe("mensagem", () => {
  it("diz quando começa", () => {
    expect(
      mensagem(
        {
          titulo: "Live",
          inicio: as("20:00"),
          diaInteiro: false,
          avisoMin: 1440,
        },
        as("12:00"),
      ).corpo,
    ).toBe("Começa às 20:00");
    expect(
      mensagem(
        {
          titulo: "Live",
          inicio: paraUtc("2026-12-03", "20:00"),
          diaInteiro: false,
          avisoMin: 1440,
        },
        as("20:00"),
      ).corpo,
    ).toBe("Amanhã às 20:00");
    expect(
      mensagem(
        {
          titulo: "Mercado",
          inicio: as("00:00"),
          diaInteiro: true,
          avisoMin: 0,
        },
        as("00:00"),
      ).corpo,
    ).toBe("Hoje");
  });
});

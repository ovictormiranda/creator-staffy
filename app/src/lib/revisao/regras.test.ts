import { createRequire } from "node:module";
import {
  anterior,
  atual,
  comIA,
  contagens,
  copiarLegenda,
  dataDoPost,
  diaDoPost,
  editar,
  proximoPendente,
  trocar,
  type Slot,
  type VideoRev,
} from "./regras";

const prototipo = createRequire(import.meta.url)(
  "./__dourado__/prototipo.cjs",
) as (ctx: object) => {
  fTrocar(p: object, c: string): void;
  fAnterior(p: object, c: string): void;
  fSalvar(p: object, c: string, v: string): void;
  irProx(s: { post_atual?: string }, idx: number): void;
  toasts: string[];
};

const slot = (): Slot => ({ hist: ["a"], i: 0, alts: ["b", "c"] });

describe("dourado: textos iguais ao protótipo", () => {
  it("trocar, anterior, trocar de novo, editar no meio e esgotar as opções", () => {
    const p = { headline: structuredClone(slot()), edicoes: [] as object[] };
    const proto = prototipo({});
    let s = slot();
    const eventos: object[] = [];
    const passo = (fp: () => void, f: () => void) => {
      fp();
      f();
      expect({ hist: s.hist, i: s.i }).toEqual({
        hist: p.headline.hist,
        i: p.headline.i,
      });
    };
    passo(
      () => proto.fTrocar(p, "headline"),
      () => {
        const r = trocar(s);
        s = r.slot;
        if (r.evento) eventos.push(r.evento);
      },
    );
    passo(
      () => proto.fAnterior(p, "headline"),
      () => {
        s = anterior(s);
      },
    );
    passo(
      () => proto.fTrocar(p, "headline"),
      () => {
        s = trocar(s).slot;
      },
    );
    passo(
      () => proto.fSalvar(p, "headline", "x"),
      () => {
        const r = editar(s, "x");
        s = r.slot;
        if (r.evento) eventos.push(r.evento);
      },
    );
    let semOpcao = 0;
    for (let k = 0; k < 3; k++) {
      passo(
        () => proto.fTrocar(p, "headline"),
        () => {
          const r = trocar(s);
          s = r.slot;
          if (r.evento) eventos.push(r.evento);
          if (r.semOpcao) semOpcao++;
        },
      );
    }
    expect(semOpcao).toBeGreaterThan(0);
    expect(proto.toasts.length).toBe(semOpcao);
    expect(eventos).toEqual(
      p.edicoes.map((e) => {
        const { ts: _t, campo: _c, ...r } = e as { ts: number; campo: string };
        return r;
      }),
    );
  });

  it("editar com o mesmo texto ou vazio não muda nada", () => {
    expect(editar(slot(), "a").evento).toBeUndefined();
    expect(editar(slot(), "").slot.hist).toEqual(["a"]);
  });

  it("IA acrescenta uma versão e vai para ela", () => {
    const r = comIA({ hist: ["a", "b"], i: 0 }, "nova");
    expect(r.slot).toEqual({ hist: ["a", "b", "nova"], i: 2 });
    expect(r.evento).toEqual({ acao: "ia", antes: "b", depois: "nova" });
  });

  it("próximo pendente igual ao irProx do protótipo", () => {
    const vs: VideoRev[] = (
      ["aprovado", "pendente", "reprovado", "pendente"] as const
    ).map((status, i) => ({ id: "v" + i, status, textos: {} }));
    for (const idx of [0, 1, 2, 3]) {
      const s: { post_atual?: string } = {};
      prototipo({ POSTS: vs }).irProx(s, idx);
      const r = proximoPendente(vs, idx);
      expect(r === null ? undefined : vs[r].id).toBe(s.post_atual);
    }
  });
});

it("contagens, copiar legenda e texto atual", () => {
  const vs: VideoRev[] = [
    {
      id: "1",
      status: "aprovado",
      textos: {
        legenda: { hist: ["Leg"], i: 0 },
        hashtags: { hist: ["#a #b"], i: 0 },
      },
    },
    { id: "2", status: "reprovado", textos: {} },
    { id: "3", status: "pendente", textos: {} },
  ];
  expect(contagens(vs)).toEqual({ aprovados: 1, reprovados: 1, pendentes: 1 });
  expect(copiarLegenda(vs[0])).toBe("Leg\n\n#a #b");
  expect(atual(undefined)).toBe("");
});

it("data do post não vira o dia anterior por fuso", () => {
  expect(dataDoPost("2026-12-03")).toBe("2026-12-03T12:00:00-03:00");
  expect(diaDoPost(dataDoPost("2026-12-03"))).toBe("2026-12-03");
  expect(diaDoPost("2026-12-03T02:30:00Z")).toBe("2026-12-02");
});

describe("limite de versões", () => {
  it("guarda no máximo 50 versões (as mais antigas saem)", () => {
    const s = { hist: Array.from({ length: 50 }, (_, k) => `v${k}`), i: 49 };
    const r = comIA(s, "nova");
    expect(r.slot.hist).toHaveLength(50);
    expect(r.slot.hist[0]).toBe("v1");
    expect(r.slot.i).toBe(49);
    expect(atual(r.slot)).toBe("nova");
  });
});

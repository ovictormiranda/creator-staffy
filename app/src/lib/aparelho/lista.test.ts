import { maisRecentes } from "./lista";

const R = {
  versao: 1,
  camera: { estado: "ok", largura: 1920, altura: 1080, qps: 30 },
  gravacao: { estado: "ok", formato: "video/mp4" },
  janela: {
    estado: "ok",
    abriu: true,
    abertaAoVoltar: true,
    foraS: 9,
    botoes: [],
    resposta: "ficou",
    numero: "sim",
  },
  ambiente: {
    ua: "",
    standalone: false,
    telaL: 1,
    telaA: 1,
    livreMB: null,
    wakeLock: false,
  },
};

it("fica com o mais recente por pessoa e aparelho, mais novos primeiro", () => {
  const l = maisRecentes(
    [
      {
        user_id: "u1",
        aparelho_id: "a1",
        aparelho: "iPhone",
        criado_em: "2026-12-02T10:00:00Z",
        resultado: { ...R, janela: { ...R.janela, resposta: "sumiu" } },
      },
      {
        user_id: "u1",
        aparelho_id: "a1",
        aparelho: "iPhone",
        criado_em: "2026-12-02T12:00:00Z",
        resultado: R,
      },
      {
        user_id: "u1",
        aparelho_id: "a2",
        aparelho: "iPad",
        criado_em: "2026-12-02T11:00:00Z",
        resultado: R,
      },
      {
        user_id: "u2",
        aparelho_id: "a1",
        aparelho: "iPhone",
        criado_em: "2026-12-01T09:00:00Z",
        resultado: R,
      },
    ],
    (u) => (u === "u1" ? "Vanessa" : "Victor"),
  );
  expect(l.map((t) => [t.pessoa, t.aparelho, t.criadoEm])).toEqual([
    ["Vanessa", "iPhone", "2026-12-02T12:00:00Z"],
    ["Vanessa", "iPad", "2026-12-02T11:00:00Z"],
    ["Victor", "iPhone", "2026-12-01T09:00:00Z"],
  ]);
  expect(l[0].selos).toContain("janela ficou");
});

it("pula linhas que não têm o formato do teste (gravadas fora do app)", () => {
  const l = maisRecentes(
    [
      {
        user_id: "u1",
        aparelho_id: "a1",
        aparelho: "iPhone",
        criado_em: "2026-12-02T10:00:00Z",
        resultado: { versao: 1 },
      },
      {
        user_id: "u1",
        aparelho_id: "a2",
        aparelho: "iPad",
        criado_em: "2026-12-02T11:00:00Z",
        resultado: R,
      },
    ],
    () => "Vanessa",
  );
  expect(l.map((t) => t.aparelho)).toEqual(["iPad"]);
});

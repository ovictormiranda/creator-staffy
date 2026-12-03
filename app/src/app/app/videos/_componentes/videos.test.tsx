import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { GrupoVideos } from "@/lib/revisao/consultas";
import { Videos } from "./Videos";

const cliente = vi.hoisted(() => ({ postar: vi.fn(async (ids: string[]) => ({ mudaram: ids.length })) }));
vi.mock("@/lib/revisao/cliente", () => cliente);
const salvar = vi.hoisted(() => ({ salvarNoIphone: vi.fn(async () => "compartilhado") }));
vi.mock("@/lib/revisao/salvar", () => salvar);

const vid = (n: number, postadoEm: string | null = null) => ({
  id: `v${n}`,
  n,
  nome: `saia-${n}`,
  headline: `Headline ${n}`,
  legenda: "Vem ver",
  hashtags: "#saia",
  postadoEm,
  temArquivo: true,
  temCapa: false,
});
const grupos = (): GrupoVideos[] => [
  { sessaoId: "s1", produto: "Saia midi", data: "2026-11-30T15:00:00Z", videos: [vid(1), vid(2, "2026-11-30T15:00:00Z"), vid(3)] },
  { sessaoId: "s2", produto: "Blusa", data: "2026-11-28T15:00:00Z", videos: [vid(4, "2026-11-29T15:00:00Z")] },
];

beforeEach(() => vi.clearAllMocks());

describe("Videos", () => {
  it("abre em Não postados; os filtros trocam a lista", async () => {
    const u = userEvent.setup();
    render(<Videos grupos={grupos()} podeEditar hoje="2026-12-03" />);
    expect(screen.getByText("Headline 1")).toBeInTheDocument();
    expect(screen.queryByText("Headline 2")).not.toBeInTheDocument();
    expect(screen.queryByText("Blusa")).not.toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Postados" }));
    expect(screen.getByText("Headline 2")).toBeInTheDocument();
    expect(screen.getByText("Postado 30/11 ✎")).toBeInTheDocument();
    expect(screen.queryByText("Headline 1")).not.toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Todos" }));
    expect(screen.getAllByRole("article")).toHaveLength(4);
  });

  it("Postei com a data trocada marca o vídeo naquele dia", async () => {
    const u = userEvent.setup();
    render(<Videos grupos={grupos()} podeEditar hoje="2026-12-03" />);
    const card = screen.getByText("Headline 1").closest("article")!;
    await u.click(within(card).getByRole("button", { name: "Postei" }));
    const quadro = await screen.findByRole("dialog", { name: "Quando você postou?" });
    const data = within(quadro).getByLabelText("Data do post");
    expect(data).toHaveValue("2026-12-03");
    await u.clear(data);
    await u.type(data, "2026-12-01");
    await u.click(within(quadro).getByRole("button", { name: "Marcar como postado" }));
    expect(cliente.postar).toHaveBeenCalledWith(["v1"], "2026-12-01");
    expect(screen.queryByText("Headline 1")).not.toBeInTheDocument();
  });

  it("desmarcar volta para não postado", async () => {
    const u = userEvent.setup();
    render(<Videos grupos={grupos()} podeEditar hoje="2026-12-03" />);
    await u.click(screen.getByRole("button", { name: "Postados" }));
    await u.click(screen.getByRole("button", { name: "Postado 30/11 ✎" }));
    const quadro = await screen.findByRole("dialog", { name: "Quando você postou?" });
    await u.click(within(quadro).getByRole("button", { name: "Desmarcar" }));
    expect(cliente.postar).toHaveBeenCalledWith(["v2"], null);
  });

  it("marcar todos da gravação", async () => {
    const u = userEvent.setup();
    render(<Videos grupos={grupos()} podeEditar hoje="2026-12-03" />);
    await u.click(screen.getByRole("button", { name: "Marcar todos como postados" }));
    const quadro = await screen.findByRole("dialog", { name: "Quando você postou?" });
    await u.click(within(quadro).getByRole("button", { name: "Marcar como postado" }));
    expect(cliente.postar).toHaveBeenCalledWith(["v1", "v3"], "2026-12-03");
    expect(screen.getByText("Nenhum vídeo para postar")).toBeInTheDocument();
  });

  it("Salvar chama o menu do iPhone; mentora não marca postado", async () => {
    const u = userEvent.setup();
    render(<Videos grupos={grupos()} podeEditar={false} hoje="2026-12-03" />);
    const card = screen.getByText("Headline 1").closest("article")!;
    expect(within(card).queryByRole("button", { name: "Postei" })).not.toBeInTheDocument();
    await u.click(within(card).getByRole("button", { name: "Salvar" }));
    expect(salvar.salvarNoIphone).toHaveBeenCalledWith({ id: "v1", nome: "saia-1" }, "video");
  });

  it("tocar no vídeo abre os textos para copiar", async () => {
    const u = userEvent.setup();
    render(<Videos grupos={grupos()} podeEditar hoje="2026-12-03" />);
    await u.click(screen.getByRole("button", { name: "Headline 1" }));
    const quadro = await screen.findByRole("dialog", { name: "Vídeo 1 · Saia midi" });
    expect(within(quadro).getByText("Vem ver")).toBeInTheDocument();
    expect(within(quadro).getByRole("button", { name: "Copiar legenda + hashtags" })).toBeInTheDocument();
  });

  it("se salvar falhar, só aquele vídeo volta", async () => {
    const u = userEvent.setup();
    cliente.postar.mockRejectedValueOnce(new Error("rede"));
    render(<Videos grupos={grupos()} podeEditar hoje="2026-12-03" />);
    const card = screen.getByText("Headline 1").closest("article")!;
    await u.click(within(card).getByRole("button", { name: "Postei" }));
    await u.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Marcar como postado" }));
    expect(await screen.findByText(/Não consegui salvar/)).toBeInTheDocument();
    expect(screen.getByText("Headline 1")).toBeInTheDocument();
  });

  it("sem vídeos", () => {
    render(<Videos grupos={[]} podeEditar hoje="2026-12-03" />);
    expect(screen.getByText("Nenhum vídeo para postar")).toBeInTheDocument();
  });
});

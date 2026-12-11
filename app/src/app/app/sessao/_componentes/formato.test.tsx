import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { roteiroExemplo } from "@/lib/preparacao/__dourado__/fixtures";
import { novaSessao } from "@/lib/preparacao/sessao";
import type { Sessao } from "@/lib/preparacao/tipos";
import { MudarPlano } from "./MudarPlano";
import { PainelPlano } from "./PainelPlano";

const sessao = (extra = {}) => ({ ...novaSessao({ ...roteiroExemplo(), ...extra }, 1), id: "s1" }) as Sessao;

describe("formato no plano (28)", () => {
  it("o plano mostra o formato; Livre não mostra nada", () => {
    const { unmount } = render(<PainelPlano sessao={sessao({ formato_roteiro: "tres_formas" })} podeEditar aoComecar={vi.fn()} aoMudar={vi.fn()} />);
    expect(screen.getByText("1 peça 3 formas de usar")).toBeInTheDocument();
    unmount();
    render(<PainelPlano sessao={sessao()} podeEditar aoComecar={vi.fn()} aoMudar={vi.fn()} />);
    expect(screen.queryByText(/^formato$/i)).toBeNull();
  });
  it("Mudar o plano num formato de looks não deixa trocar o tamanho e explica", () => {
    render(<MudarPlano aberto sessao={sessao({ formato_roteiro: "tres_ocasioes" })} despachar={vi.fn()} aoFechar={vi.fn()} />);
    expect(screen.getByText("Esse formato mostra 3 looks: o vídeo precisa de 3 a 4 módulos.")).toBeInTheDocument();
    expect(screen.queryByRole("radiogroup", { name: "Tamanho" })).toBeNull();
    expect(screen.getByText(/3 a 4 módulos · 35–50 s/)).toBeInTheDocument();
  });
  it("formato livre continua com o controle de tamanho", () => {
    render(<MudarPlano aberto sessao={sessao()} despachar={vi.fn()} aoFechar={vi.fn()} />);
    expect(screen.queryByText(/Esse formato mostra 3 looks/)).toBeNull();
  });
});

// 20b: "Excluir gravação" fica na página da própria gravação (saiu do Estúdio).
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ExcluirGravacao } from "./ExcluirGravacao";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh: vi.fn() }) }));
let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  push.mockReset();
});

describe("ExcluirGravacao", () => {
  it("confirma digitando excluir, manda para a lixeira e volta para o Estúdio", async () => {
    render(<ExcluirGravacao id="s1" nome="Regata" andando={false} />);
    await userEvent.click(screen.getByRole("button", { name: "Excluir gravação" }));
    await userEvent.type(screen.getByRole("textbox"), "excluir");
    await userEvent.click(screen.getByRole("button", { name: "Excluir" }));
    expect(JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string)).toEqual({ acao: "excluir", tipo: "sessao", id: "s1" });
    expect(push).toHaveBeenCalledWith("/app");
  });
  it("com edição andando fica desabilitado e diz por quê", () => {
    render(<ExcluirGravacao id="s1" nome="Regata" andando />);
    expect(screen.getByRole("button", { name: "Excluir gravação" })).toBeDisabled();
    expect(screen.getByText("Espere a edição terminar para excluir.")).toBeInTheDocument();
  });
});

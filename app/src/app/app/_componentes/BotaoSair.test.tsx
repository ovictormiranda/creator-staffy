import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BotaoSair } from "./BotaoSair";

const assign = vi.fn();
beforeEach(() => {
  assign.mockReset();
  vi.stubGlobal("location", { ...window.location, assign });
});
afterEach(() => vi.unstubAllGlobals());

it("encerra a sessão deste aparelho e vai para /entrar", async () => {
  const signOut = vi.fn(async () => ({ error: null }));
  render(<BotaoSair cliente={{ auth: { signOut } }} />);
  const botao = screen.getByRole("button", { name: "Sair" });
  expect(botao.className).toContain("cs-btn-auto");
  await userEvent.click(botao);
  expect(signOut).toHaveBeenCalledWith({ scope: "local" });
  await waitFor(() => expect(assign).toHaveBeenCalledWith("/entrar"));
});

it("mesmo se o Supabase falhar, vai para /entrar", async () => {
  const signOut = vi.fn(async () => {
    throw new Error("rede");
  });
  render(<BotaoSair cliente={{ auth: { signOut } }} />);
  await userEvent.click(screen.getByRole("button", { name: "Sair" }));
  await waitFor(() => expect(assign).toHaveBeenCalledWith("/entrar"));
});

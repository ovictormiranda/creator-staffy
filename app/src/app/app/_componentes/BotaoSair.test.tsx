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

it.each([
  ["devolve erro", async () => ({ error: { status: 0 } })],
  [
    "lança",
    async () => {
      throw new Error("rede");
    },
  ],
])("se o Supabase %s, avisa que não saiu e continua na página", async (_n, impl) => {
  const signOut = vi.fn(impl);
  render(<BotaoSair cliente={{ auth: { signOut } }} />);
  await userEvent.click(screen.getByRole("button", { name: "Sair" }));
  expect(await screen.findByText("Não deu para sair. Confira a internet e tente de novo.")).toBeTruthy();
  expect(assign).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Sair" })).toBeEnabled();
});

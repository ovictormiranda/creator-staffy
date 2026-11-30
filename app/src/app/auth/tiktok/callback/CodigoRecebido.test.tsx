import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CodigoRecebido } from "./CodigoRecebido";

const CAMINHO = "/auth/tiktok/callback";

function irPara(query: string) {
  window.history.pushState(null, "", `${CAMINHO}${query}`);
}

afterEach(() => vi.restoreAllMocks());

it("mostra o código e o botão de copiar", async () => {
  irPara("?code=abc123&state=x");
  render(<CodigoRecebido />);
  expect(await screen.findByText("abc123")).toBeTruthy();
  expect(screen.getByText("Código de autorização:")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Copiar código" })).toBeTruthy();
});

it("copia o código e troca o rótulo para Copiado", async () => {
  irPara("?code=abc123&state=x");
  const usuario = userEvent.setup();
  const escrever = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);
  render(<CodigoRecebido />);
  await usuario.click(await screen.findByRole("button", { name: "Copiar código" }));
  expect(escrever).toHaveBeenCalledWith("abc123");
  expect(await screen.findByRole("button", { name: "Copiado" })).toBeTruthy();
});

it("mostra o erro como texto puro, sem criar elementos", async () => {
  irPara(`?error=${encodeURIComponent("<img src=x onerror=alert(1)>")}`);
  const { container } = render(<CodigoRecebido />);
  expect(await screen.findByText("Nenhum código recebido.")).toBeTruthy();
  expect(screen.getByText("Erro: <img src=x onerror=alert(1)>")).toBeTruthy();
  expect(container.querySelector("img")).toBeNull();
});

it("sem parâmetros, avisa que não há código", async () => {
  irPara("");
  render(<CodigoRecebido />);
  expect(await screen.findByText("Nenhum código recebido.")).toBeTruthy();
  expect(screen.queryByText(/^Erro:/)).toBeNull();
});

it("limpa a query da barra de endereço", async () => {
  irPara("?code=abc123&state=x");
  const trocar = vi.spyOn(window.history, "replaceState");
  render(<CodigoRecebido />);
  await waitFor(() => expect(trocar).toHaveBeenCalledWith(null, "", CAMINHO));
  expect(window.location.search).toBe("");
});

it("tem o aviso fixo de desenvolvimento", () => {
  irPara("");
  render(<CodigoRecebido />);
  expect(screen.getByText(/Página de desenvolvimento\. O código expira em poucos minutos/)).toBeTruthy();
});

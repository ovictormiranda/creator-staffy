import { render, screen } from "@testing-library/react";
import { AreaMinima } from "./AreaMinima";

vi.mock("./BotaoSair", () => ({ BotaoSair: () => <button className="cs-btn cs-btn-secondary cs-btn-auto">Sair</button> }));

it("mostra a creator como contexto, quem entrou e o botão de sair (sem chamar a pessoa pelo nome da creator)", () => {
  render(<AreaMinima email="victor@x.com" creators={[{ id: "c1", nome: "Vanessa", handle: "vanessalopess009", papel: "operador" }]} />);
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Estúdio");
  expect(screen.getByText("Creator: Vanessa (@vanessalopess009)")).toBeTruthy();
  expect(screen.getByText("Você entrou como victor@x.com")).toBeTruthy();
  expect(document.body.textContent).not.toContain("Olá");
  expect(screen.getByText("As telas do Estúdio chegam em breve.")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Sair" }).className).toContain("cs-btn-auto");
});

it("sem creator ligada pede para falar com o suporte", () => {
  render(<AreaMinima email="victor@x.com" creators={[]} />);
  expect(screen.getByText(/Sua conta ainda não está ligada a nenhuma creator/)).toBeTruthy();
  expect(document.querySelector('a[href="mailto:suporte@creatorstaffy.com.br"]')).toBeTruthy();
  expect(screen.getByRole("button", { name: "Sair" })).toBeTruthy();
});

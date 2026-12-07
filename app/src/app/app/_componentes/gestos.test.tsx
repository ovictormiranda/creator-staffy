// 20/21: arrastar para excluir/remover, confirmar digitando "excluir" e lista que reordena (com teclado).
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmarExclusao } from "./ConfirmarExclusao";
import { LinhaArrastavel } from "./LinhaArrastavel";
import { ListaOrdenavel } from "./ListaOrdenavel";

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ width: 300, height: 60, top: 0, left: 0, right: 300, bottom: 60, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
});
afterEach(() => vi.restoreAllMocks());

const arrastar = (el: Element, dx: number, dy = 0) => {
  fireEvent.pointerDown(el, { pointerId: 1, clientX: 250, clientY: 30, button: 0 });
  fireEvent.pointerMove(el, { pointerId: 1, clientX: 250 + dx / 2, clientY: 30 + dy / 2 });
  fireEvent.pointerMove(el, { pointerId: 1, clientX: 250 + dx, clientY: 30 + dy });
  fireEvent.pointerUp(el, { pointerId: 1, clientX: 250 + dx, clientY: 30 + dy });
};

describe("LinhaArrastavel", () => {
  const montar = (extra = {}) => {
    const aoAcionar = vi.fn();
    const aoAbrir = vi.fn();
    render(
      <LinhaArrastavel acao={{ rotulo: "Excluir", icone: "trash", aoAcionar }} {...extra}>
        <button type="button" onClick={aoAbrir}>Regata</button>
      </LinhaArrastavel>,
    );
    return { aoAcionar, aoAbrir, frente: screen.getByText("Regata").closest(".lin-arr-frente")! };
  };
  it("arrastar 60% para a esquerda aciona; 20% volta", () => {
    const { aoAcionar, frente } = montar();
    arrastar(frente, -60);
    expect(aoAcionar).not.toHaveBeenCalled();
    arrastar(frente, -180);
    expect(aoAcionar).toHaveBeenCalledTimes(1);
  });
  it("arrastar na vertical não aciona (é rolagem)", () => {
    const { aoAcionar, frente } = montar();
    arrastar(frente, -180, 200);
    expect(aoAcionar).not.toHaveBeenCalled();
  });
  it("tocar abre o item; depois de arrastar o toque não abre", async () => {
    const { aoAbrir, frente } = montar();
    await userEvent.click(screen.getByText("Regata"));
    expect(aoAbrir).toHaveBeenCalledTimes(1);
    arrastar(frente, -60);
    fireEvent.click(screen.getByText("Regata"));
    expect(aoAbrir).toHaveBeenCalledTimes(1);
  });
  it("arrastar até a metade mostra a ação, que aciona ao tocar", async () => {
    const { aoAcionar, frente } = montar();
    arrastar(frente, -100);
    await userEvent.click(screen.getByRole("button", { name: "Excluir" }));
    expect(aoAcionar).toHaveBeenCalledTimes(1);
  });
  it("desabilitada: mostra o motivo e não aciona", () => {
    const { aoAcionar, frente } = montar({ desabilitada: "Espere a edição terminar" });
    arrastar(frente, -200);
    expect(aoAcionar).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Espere a edição terminar" })).toBeDisabled();
  });
});

describe("ConfirmarExclusao", () => {
  it("confirmação só libera com \"excluir\" (com maiúscula e espaço também)", async () => {
    const u = userEvent.setup();
    const aoConfirmar = vi.fn();
    render(<ConfirmarExclusao aberto titulo="Excluir “Regata”?" texto="Vai para a lixeira." aoConfirmar={aoConfirmar} aoFechar={vi.fn()} />);
    const d = screen.getByRole("dialog");
    const botao = within(d).getByRole("button", { name: "Excluir" });
    expect(botao).toBeDisabled();
    const campo = within(d).getByLabelText("Digite excluir para confirmar");
    await u.type(campo, "exclui");
    expect(botao).toBeDisabled();
    await u.clear(campo);
    await u.type(campo, "  EXCLUIR ");
    expect(botao).toBeEnabled();
    await u.click(botao);
    expect(aoConfirmar).toHaveBeenCalled();
  });
});

describe("ListaOrdenavel", () => {
  const itens = [{ id: "a", nome: "A" }, { id: "b", nome: "B" }, { id: "c", nome: "C" }];
  it("reordenar pelo teclado chama aoReordenar com a nova ordem e anuncia", async () => {
    const aoReordenar = vi.fn();
    render(<ListaOrdenavel itens={itens} chave={(t) => t.id} nome={(t) => t.nome} render={(t) => <span>{t.nome}</span>} aoReordenar={aoReordenar} />);
    const alca = screen.getByRole("button", { name: "Mover A" });
    alca.focus();
    await userEvent.keyboard("{ArrowDown}");
    expect(aoReordenar).toHaveBeenLastCalledWith(["b", "a", "c"]);
    expect(screen.getByText("A agora é o 2º")).toBeInTheDocument();
  });
  it("arrastar pela alça para baixo reordena", () => {
    const aoReordenar = vi.fn();
    render(<ListaOrdenavel itens={itens} chave={(t) => t.id} nome={(t) => t.nome} render={(t) => <span>{t.nome}</span>} aoReordenar={aoReordenar} />);
    const alca = screen.getByRole("button", { name: "Mover A" });
    fireEvent.pointerDown(alca, { pointerId: 1, clientX: 10, clientY: 30, button: 0 });
    fireEvent.pointerMove(alca, { pointerId: 1, clientX: 10, clientY: 100 });
    fireEvent.pointerUp(alca, { pointerId: 1, clientX: 10, clientY: 100 });
    expect(aoReordenar).toHaveBeenLastCalledWith(["b", "a", "c"]);
  });
});

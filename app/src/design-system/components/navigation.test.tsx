import { fireEvent } from "@testing-library/react";
import { expectSameDom, expectSameMarkup, renderBoth } from "../../../test/ds-oracle";
import { previewCases } from "../../../test/ds-previews";
import { Menu } from "./Menu";
import { NavSidebar } from "./NavSidebar";
import { SearchField } from "./SearchField";
import { SegmentedControl } from "./SegmentedControl";
import { TabBar } from "./TabBar";

const PORTADOS = { NavSidebar, TabBar, SegmentedControl, SearchField, Menu };

describe.each(Object.entries(PORTADOS))("%s", (nome, Componente) => {
  it("tem o mesmo HTML do original em todos os casos dos previews", () => {
    const casos = previewCases(nome);
    // O Menu não tem preview próprio no original; é coberto pelos testes de interação abaixo.
    if (nome !== "Menu") expect(casos.length).toBeGreaterThan(0);
    for (const props of casos) expectSameMarkup(nome, Componente as never, props as never);
  });
});

describe("interações iguais ao original", () => {
  it("TabBar troca a aba ativa e avisa onChange", () => {
    const mudou = vi.fn();
    const props = {
      items: [
        { value: "hoje", label: "Hoje", icon: "home" },
        { value: "agenda", label: "Agenda", icon: "calendar" },
      ],
      onChange: mudou,
    };
    const { original, nosso } = renderBoth("TabBar", TabBar as never, props as never);
    fireEvent.click(original.getByText("Agenda"));
    fireEvent.click(nosso.getByText("Agenda"));
    expectSameDom(original.container, nosso.container);
    expect(mudou).toHaveBeenNthCalledWith(2, "agenda");
  });

  it("SegmentedControl com opções em texto e em objeto", () => {
    for (const options of [["1–2", "2–3", "3–4"], [{ value: "a", label: "Mesmo" }, { value: "b", label: "Troca" }]]) {
      const { original, nosso } = renderBoth("SegmentedControl", SegmentedControl as never, { options, label: "Corpo" } as never);
      const alvo = typeof options[1] === "string" ? (options[1] as string) : "Troca";
      fireEvent.click(original.getByText(alvo));
      fireEvent.click(nosso.getByText(alvo));
      expectSameDom(original.container, nosso.container);
    }
  });

  it("Menu abre, fecha com Esc e fecha ao escolher", () => {
    const escolheu = vi.fn();
    const props = { items: [{ label: "Duplicar", icon: "copy", onClick: escolheu }, { label: "Apagar", icon: "trash", note: "vai para a lixeira", disabled: true }] };
    const { original, nosso } = renderBoth("Menu", Menu as never, props as never);
    for (const r of [original, nosso]) fireEvent.click(r.getByLabelText("Mais ações"));
    expectSameDom(original.container, nosso.container);
    fireEvent.keyDown(document, { key: "Escape" });
    expectSameDom(original.container, nosso.container);
    expect(nosso.queryByRole("menu")).toBeNull();
    for (const r of [original, nosso]) {
      fireEvent.click(r.getByLabelText("Mais ações"));
      fireEvent.click(r.getByText("Duplicar"));
    }
    expect(escolheu).toHaveBeenCalledTimes(2);
    expectSameDom(original.container, nosso.container);
  });

  it("Menu fecha ao tocar fora", () => {
    const { original, nosso } = renderBoth("Menu", Menu as never, { items: [{ label: "A" }], defaultOpen: true } as never);
    expect(nosso.getByRole("menu")).toBeTruthy();
    fireEvent.pointerDown(document.body);
    expectSameDom(original.container, nosso.container);
    expect(nosso.queryByRole("menu")).toBeNull();
  });
});

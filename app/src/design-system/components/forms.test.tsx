import { fireEvent } from "@testing-library/react";
import { expectSameDom, expectSameMarkup, renderBoth } from "../../../test/ds-oracle";
import { previewCases } from "../../../test/ds-previews";
import { Checkbox } from "./Checkbox";
import { DatePicker } from "./DatePicker";
import { RadioGroup } from "./RadioGroup";
import { Select } from "./Select";
import { Stepper } from "./Stepper";
import { Switch } from "./Switch";
import { TextArea } from "./TextArea";
import { TextField } from "./TextField";

const PORTADOS = { TextField, TextArea, Select, DatePicker, Checkbox, RadioGroup, Switch, Stepper };

describe.each(Object.entries(PORTADOS))("%s", (nome, Componente) => {
  it("tem o mesmo HTML do original em todos os casos dos previews", () => {
    const casos = previewCases(nome);
    expect(casos.length).toBeGreaterThan(0);
    for (const props of casos) expectSameMarkup(nome, Componente as never, props as never);
  });
});

describe("casos extras e interações", () => {
  it("TextField com erro, ajuda, opcional, ícone e id próprio", () => {
    for (const props of [
      { label: "Produto", error: "Obrigatório", icon: "bag" },
      { label: "Produto", help: "Como aparece no TikTok", optional: true, id: "prod" },
      { label: "Produto", disabled: true, type: "email", placeholder: "x" },
    ]) expectSameMarkup("TextField", TextField as never, props as never);
  });

  it("TextArea passa do limite e mostra o erro como o original", () => {
    const { original, nosso } = renderBoth("TextArea", TextArea as never, { label: "Legenda", maxLength: 5 } as never);
    for (const r of [original, nosso]) fireEvent.change(r.getByRole("textbox"), { target: { value: "123456" } });
    expectSameDom(original.container, nosso.container);
    expect(nosso.getByText("Passou do limite de 5 caracteres")).toBeTruthy();
  });

  it("Select com placeholder e opções em objeto", () => {
    expectSameMarkup("Select", Select as never, {
      label: "Cenário", placeholder: "Escolha", defaultValue: "", options: ["Sala", { value: "q", label: "Quarto" }], error: "Escolha um",
    } as never);
  });

  it("RadioGroup escolhe, respeita desabilitado e mostra erro", () => {
    const props = { label: "Montagem", options: ["Mesmo", { value: "t", label: "Troca", help: "1 troca" }, { value: "a", label: "Aleatório", disabled: true }], error: "Escolha", name: "m" };
    const { original, nosso } = renderBoth("RadioGroup", RadioGroup as never, props as never);
    for (const r of [original, nosso]) fireEvent.click(r.getByLabelText(/Troca/));
    expectSameDom(original.container, nosso.container);
  });

  it("Stepper respeita min, max e passo, inclusive digitando", () => {
    const props = { label: "Vídeos", min: 2, max: 6, step: 2, defaultValue: 4 };
    const { original, nosso } = renderBoth("Stepper", Stepper as never, props as never);
    for (const r of [original, nosso]) {
      fireEvent.click(r.getByLabelText("Aumentar"));
      fireEvent.click(r.getByLabelText("Aumentar"));
    }
    expectSameDom(original.container, nosso.container);
    for (const r of [original, nosso]) fireEvent.change(r.getByRole("textbox"), { target: { value: "abc" } });
    expectSameDom(original.container, nosso.container);
  });

  it("Checkbox e Switch grandes, com ajuda e desabilitados", () => {
    expectSameMarkup("Checkbox", Checkbox as never, { label: "Gravei", help: "Gancho 1", size: "lg", disabled: true, defaultChecked: true } as never);
    expectSameMarkup("Switch", Switch as never, { label: "Modo escuro", help: "Teleprompter", disabled: true } as never);
  });
});

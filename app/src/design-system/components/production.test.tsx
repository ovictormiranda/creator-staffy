import { act, fireEvent, render } from "@testing-library/react";
import { expectSameDom, expectSameMarkup, renderBoth } from "../../../test/ds-oracle";
import { previewCases } from "../../../test/ds-previews";
import { ScriptItemCard } from "./ScriptItemCard";
import { ScriptItemList } from "./ScriptItemList";
import { Teleprompter } from "./Teleprompter";
import { VersionedField } from "./VersionedField";
import { VideoReviewPlayer } from "./VideoReviewPlayer";

const PORTADOS = { VersionedField, ScriptItemCard, ScriptItemList, VideoReviewPlayer, Teleprompter };

describe.each(Object.entries(PORTADOS))("%s", (nome, Componente) => {
  it("tem o mesmo HTML do original em todos os casos dos previews", () => {
    const casos = previewCases(nome);
    // VersionedField não tem preview próprio: aparece dentro do VideoReviewPlayer.
    if (nome !== "VersionedField") expect(casos.length).toBeGreaterThan(0);
    for (const props of casos) expectSameMarkup(nome, Componente as never, props as never);
  });
});

const clicar = (rs: Array<ReturnType<typeof render>>, alvo: string | RegExp) => {
  for (const r of rs) fireEvent.click(r.getByLabelText(alvo));
};

describe("VersionedField", () => {
  const props = { label: "Legenda", versions: ["Primeira", { text: "Segunda", source: "ia" as const }] };

  it("troca de versão, edita e salva marcando 'editado', igual ao original", () => {
    const { original, nosso } = renderBoth("VersionedField", VersionedField as never, props as never);
    clicar([original, nosso], "Trocar versão de Legenda");
    expectSameDom(original.container, nosso.container);
    clicar([original, nosso], "Editar Legenda");
    for (const r of [original, nosso]) {
      fireEvent.change(r.getByRole("textbox"), { target: { value: "Minha versão" } });
      fireEvent.click(r.getByText("Salvar"));
    }
    expectSameDom(original.container, nosso.container);
    expect(nosso.getByText("Editado")).toBeTruthy();
  });

  it("Gerar com IA acrescenta a versão devolvida e a seleciona", async () => {
    const onGenerate = vi.fn().mockResolvedValue("Versão da IA");
    const { getByLabelText, findByText, getByText } = render(<VersionedField {...props} onGenerate={onGenerate} />);
    fireEvent.click(getByLabelText("Gerar Legenda com IA"));
    expect(onGenerate).toHaveBeenCalledWith("Primeira", 0);
    expect(await findByText("Versão da IA")).toBeTruthy();
    expect(getByText("versão 3 de 3")).toBeTruthy();
  });
});

describe("ScriptItemCard", () => {
  const props = { kind: "gancho", label: "Gancho 1", title: "Âncora de preço", versions: [{ text: "Custa menos que um café", headline: "R$ 39", firstSecond: "Mostra a etiqueta" }] };

  it("edita os 3 campos do gancho e salva, igual ao original", () => {
    const { original, nosso } = renderBoth("ScriptItemCard", ScriptItemCard as never, props as never);
    for (const r of [original, nosso]) {
      fireEvent.click(r.getAllByText("Editar")[0]);
      fireEvent.change(r.getByLabelText("Headline"), { target: { value: "Só R$ 39" } });
      fireEvent.click(r.getByText("Salvar versão"));
    }
    expectSameDom(original.container, nosso.container);
  });

  it("sem onGenerate, cria a versão de exemplo depois de 1,4 s", () => {
    vi.useFakeTimers();
    const { original, nosso } = renderBoth("ScriptItemCard", ScriptItemCard as never, props as never);
    for (const r of [original, nosso]) fireEvent.click(r.getAllByText("IA")[0]);
    expectSameDom(original.container, nosso.container);
    act(() => vi.advanceTimersByTime(1400));
    expectSameDom(original.container, nosso.container);
    expect(nosso.getByText("Nova versão: Custa menos que um café")).toBeTruthy();
    vi.useRealTimers();
  });
});

describe("ScriptItemList", () => {
  it("seta para baixo na alça move o item, igual ao original", () => {
    const onReorder = vi.fn();
    const props = { items: [{ id: "a", label: "Gancho 1", versions: [{ text: "A" }] }, { id: "b", label: "Gancho 2", versions: [{ text: "B" }] }], onReorder };
    const { original, nosso } = renderBoth("ScriptItemList", ScriptItemList as never, props as never);
    for (const r of [original, nosso]) fireEvent.keyDown(r.getAllByLabelText("Arrastar para reordenar")[0], { key: "ArrowDown" });
    expectSameDom(original.container, nosso.container);
    expect(onReorder.mock.calls[1][0].map((i: { id: string }) => i.id)).toEqual(["b", "a"]);
  });
});

describe("VideoReviewPlayer", () => {
  const base = { title: "Vestido · take 3", index: 2, total: 30, fields: { headline: ["Achei o vestido"], caption: ["Legenda"], hashtags: ["#a #b #c"] } };

  it("reprovar exige motivo, e 'Outro' exige texto", () => {
    const onReject = vi.fn();
    const { original, nosso } = renderBoth("VideoReviewPlayer", VideoReviewPlayer as never, { ...base, onReject } as never);
    for (const r of [original, nosso]) fireEvent.click(r.getByText("Reprovar"));
    expect((nosso.getByText("Confirmar reprovação") as HTMLButtonElement).disabled).toBe(true);
    for (const r of [original, nosso]) {
      fireEvent.click(r.getByText("Outro"));
      fireEvent.change(r.getByLabelText(/Descreva o motivo/), { target: { value: "ok" } });
    }
    expect((nosso.getByText("Confirmar reprovação") as HTMLButtonElement).disabled).toBe(true);
    for (const r of [original, nosso]) {
      fireEvent.change(r.getByLabelText(/Descreva o motivo/), { target: { value: "luz estourada" } });
      fireEvent.click(r.getByText("Áudio"));
      fireEvent.click(r.getByText("Confirmar reprovação"));
    }
    expectSameDom(original.container, nosso.container);
    expect(onReject).toHaveBeenLastCalledWith({ reasons: ["Outro", "Áudio"], note: "luz estourada" });
  });

  it("aprova e desfaz, igual ao original", () => {
    const { original, nosso } = renderBoth("VideoReviewPlayer", VideoReviewPlayer as never, base as never);
    for (const r of [original, nosso]) fireEvent.click(r.getByText("Aprovar"));
    expectSameDom(original.container, nosso.container);
    for (const r of [original, nosso]) fireEvent.click(r.getByText("Desfazer aprovação"));
    expectSameDom(original.container, nosso.container);
  });

  it("muda de status quando a prop muda", () => {
    const { rerender, getByText } = render(<VideoReviewPlayer {...base} status="pendente" />);
    rerender(<VideoReviewPlayer {...base} status="arquivado" />);
    expect(getByText(/Este vídeo foi arquivado/)).toBeTruthy();
  });
});

describe("Teleprompter", () => {
  const props = { scenes: [{ label: "Cenário 1", title: "Sala", text: "Linha um\nLinha dois" }, { label: "Cenário 2", title: "Quarto", text: "Outra" }] };

  it("marca cena, troca de cena, muda fonte e modo, igual ao original", () => {
    const { original, nosso } = renderBoth("Teleprompter", Teleprompter as never, props as never);
    clicar([original, nosso], "Marcar Cenário 1 como gravado");
    for (const r of [original, nosso]) fireEvent.click(r.getAllByText("Quarto")[0]);
    clicar([original, nosso], "Aumentar texto");
    for (const r of [original, nosso]) fireEvent.click(r.getByText("Manual"));
    clicar([original, nosso], "Abrir roteiro");
    expectSameDom(original.container, nosso.container);
    expect(nosso.getAllByText("1 de 2 gravados").length).toBeGreaterThan(0);
  });

  it("fonte fica entre 28 e 64", () => {
    const { getByLabelText } = render(<Teleprompter {...props} fontSize={64} />);
    expect((getByLabelText("Aumentar texto") as HTMLButtonElement).disabled).toBe(true);
  });
});

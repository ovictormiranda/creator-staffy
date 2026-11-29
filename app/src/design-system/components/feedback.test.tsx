import { act, fireEvent, render } from "@testing-library/react";
import { expectSameDom, expectSameMarkup, loadOriginal, renderBoth } from "../../../test/ds-oracle";
import { previewCases } from "../../../test/ds-previews";
import { Modal } from "./Modal";
import { Toast, ToastViewport, toast } from "./Toast";
import { UploadDropzone } from "./UploadDropzone";
import { UploadProgress } from "./UploadProgress";

// ToastViewport fica de fora: o preview original dispara toast() na carga e deixa avisos no
// estado global do bundle; a comparação dele é feita no teste de toast() abaixo.
const PORTADOS = { Modal, Toast, UploadDropzone, UploadProgress };

describe.each(Object.entries(PORTADOS))("%s", (nome, Componente) => {
  it("tem o mesmo HTML do original em todos os casos dos previews", () => {
    for (const props of previewCases(nome)) expectSameMarkup(nome, Componente as never, props as never);
  });
});

describe("Modal", () => {
  it("foca o primeiro campo, fecha com Esc e devolve o foco a quem abriu", () => {
    const fechar = vi.fn();
    const botao = document.body.appendChild(document.createElement("button"));
    botao.focus();
    const props = { title: "Reprovar vídeo", onClose: fechar, children: <input aria-label="Motivo" /> };
    const { rerender, getByLabelText } = render(<Modal open {...props} />);
    expect(document.activeElement).toBe(getByLabelText("Motivo"));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(fechar).toHaveBeenCalledTimes(1);
    rerender(<Modal open={false} {...props} />);
    expect(document.activeElement).toBe(botao);
  });

  it("aberto tem o mesmo DOM do original, com ações e descrição", () => {
    const props = { open: true, title: "Apagar", description: "Vai para a lixeira", onClose: () => {}, actions: ["Cancelar", "Apagar"], variant: "sheet", contained: true };
    const { original, nosso } = renderBoth("Modal", Modal as never, props as never);
    expectSameDom(original.container, nosso.container);
  });
});

describe("toast()", () => {
  it("mostra até 3, some sozinho em 5 s e fecha no X, igual ao original", () => {
    vi.useFakeTimers();
    const orig = loadOriginal() as { toast: (o: unknown) => number };
    const { original, nosso } = renderBoth("ToastViewport", ToastViewport as never, {} as never);
    act(() => {
      for (const msg of ["Um", "Dois", "Três", "Quatro"]) {
        orig.toast(msg);
        toast(msg);
      }
      orig.toast({ message: "Erro", tone: "error", duration: 0, action: "Desfazer" });
      toast({ message: "Erro", tone: "error", duration: 0, action: "Desfazer" });
    });
    expectSameDom(original.container, nosso.container);
    expect(nosso.queryByText("Um")).toBeNull();
    act(() => vi.advanceTimersByTime(5000));
    expectSameDom(original.container, nosso.container);
    expect(nosso.getByText("Erro")).toBeTruthy();
    act(() => {
      fireEvent.click(original.getByLabelText("Fechar aviso"));
      fireEvent.click(nosso.getByLabelText("Fechar aviso"));
    });
    expect(nosso.container.querySelectorAll(".cs-toast")).toHaveLength(0);
    vi.useRealTimers();
  });
});

describe("UploadDropzone", () => {
  const arquivo = (nome: string, tamanho: number, tipo: string) => {
    const f = new File(["x"], nome, { type: tipo });
    Object.defineProperty(f, "size", { value: tamanho });
    return f;
  };

  it("recusa arquivo grande demais ou que não é vídeo, com a mesma mensagem", () => {
    const recebeu = vi.fn();
    const { original, nosso } = renderBoth("UploadDropzone", UploadDropzone as never, { onFiles: recebeu, maxSize: 1000, accept: "video/*" } as never);
    for (const r of [original, nosso]) {
      fireEvent.drop(r.container.firstChild as Element, { dataTransfer: { files: [arquivo("bruto.mov", 5000, "video/quicktime")] } });
    }
    expectSameDom(original.container, nosso.container);
    for (const r of [original, nosso]) {
      fireEvent.drop(r.container.firstChild as Element, { dataTransfer: { files: [arquivo("foto.jpg", 10, "image/jpeg")] } });
    }
    expectSameDom(original.container, nosso.container);
    expect(nosso.getByRole("alert").textContent).toContain("não é um vídeo");
    expect(recebeu).not.toHaveBeenCalled();
  });

  it("entrega os vídeos válidos em onFiles", () => {
    const recebeu = vi.fn();
    const { container } = render(<UploadDropzone onFiles={recebeu} />);
    const ok = arquivo("bruto.mov", 2 * 1024 ** 3, "video/quicktime");
    fireEvent.drop(container.firstChild as Element, { dataTransfer: { files: [ok] } });
    expect(recebeu).toHaveBeenCalledWith([ok]);
  });
});

describe("UploadProgress", () => {
  it("todos os status", () => {
    for (const props of [
      { name: "bruto.mov", size: 2e9, loaded: 5e8, eta: 300 },
      { name: "bruto.mov", size: 2e9, loaded: 5e8, status: "paused" },
      { name: "bruto.mov", size: 2e9, loaded: 5e8, status: "error" },
      { name: "bruto.mov", size: 2e9, status: "done" },
    ]) expectSameMarkup("UploadProgress", UploadProgress as never, props as never);
  });
});

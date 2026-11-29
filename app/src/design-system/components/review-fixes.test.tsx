import { act, fireEvent, render } from "@testing-library/react";
import { renderBoth } from "../../../test/ds-oracle";
import { StreakBadge } from "./StreakBadge";
import { Teleprompter } from "./Teleprompter";
import { VideoReviewPlayer } from "./VideoReviewPlayer";

describe("StreakBadge: data de calendário", () => {
  const rotulos = () => {
    const { container, unmount } = render(<StreakBadge days={2} history={[true, true]} today="2026-11-29" />);
    const r = [...container.querySelectorAll(".cs-streak-day")].map((el) => `${el.getAttribute("aria-label")}|${el.textContent}`);
    unmount();
    return r;
  };

  it("'2026-11-29' é domingo 29/11 em qualquer fuso", () => {
    const fusoOriginal = process.env.TZ;
    try {
      process.env.TZ = "America/Sao_Paulo";
      const brasil = rotulos();
      process.env.TZ = "UTC";
      const utc = rotulos();
      expect(brasil).toEqual(utc);
      expect(brasil[1]).toBe("29/11/2026: postou|D");
      expect(brasil[0]).toBe("28/11/2026: postou|S");
    } finally {
      process.env.TZ = fusoOriginal;
    }
  });
});

describe("Teleprompter: barras como no original", () => {
  const cenas = { scenes: [{ label: "Cenário 1", title: "Sala", text: "Linha um\nLinha dois" }] };
  const barras = (c: HTMLElement) => (c.firstChild as HTMLElement).getAttribute("data-chrome");

  it("no modo Manual, tocar no texto mostra as barras e elas somem depois de hideAfter", () => {
    vi.useFakeTimers();
    try {
      const { original, nosso } = renderBoth("Teleprompter", Teleprompter as never, { ...cenas, mode: "manual", hideAfter: 1000 } as never);
      for (const r of [original, nosso]) fireEvent.click(r.container.querySelector(".cs-tp-scroll") as Element);
      act(() => vi.advanceTimersByTime(1100));
      expect(barras(original.container)).toBe("hidden");
      expect(barras(nosso.container)).toBe("hidden");
      for (const r of [original, nosso]) fireEvent.click(r.container.querySelector(".cs-tp-scroll") as Element);
      expect(barras(nosso.container)).toBe("shown");
    } finally {
      vi.useRealTimers();
    }
  });

  it("no modo Auto, rodando as barras somem, mexer o ponteiro mostra, pausar fixa", () => {
    vi.useFakeTimers();
    const alturas = [
      vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(5000),
      vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(500),
    ];
    try {
      const { original, nosso } = renderBoth("Teleprompter", Teleprompter as never, { ...cenas, hideAfter: 1000 } as never);
      for (const r of [original, nosso]) fireEvent.click(r.getByLabelText("Iniciar"));
      act(() => vi.advanceTimersByTime(1100));
      expect([barras(original.container), barras(nosso.container)]).toEqual(["hidden", "hidden"]);
      for (const r of [original, nosso]) fireEvent.pointerMove(r.container.firstChild as Element);
      expect([barras(original.container), barras(nosso.container)]).toEqual(["shown", "shown"]);
      for (const r of [original, nosso]) fireEvent.click(r.getByLabelText("Pausar"));
      act(() => vi.advanceTimersByTime(3000));
      expect([barras(original.container), barras(nosso.container)]).toEqual(["shown", "shown"]);
      expect(nosso.getByLabelText(/Tempo de gravação 0:0[1-4]/)).toBeTruthy();
    } finally {
      alturas.forEach((s) => s.mockRestore());
      vi.useRealTimers();
    }
  });
});

describe("VideoReviewPlayer: onUndo", () => {
  const base = { title: "Vídeo", fields: { headline: ["a"], caption: ["b"], hashtags: ["#c"] } };

  it("avisa a tela ao desfazer pela barra de ações", () => {
    const onUndo = vi.fn();
    const { getByText } = render(<VideoReviewPlayer {...base} onUndo={onUndo} />);
    fireEvent.click(getByText("Aprovar"));
    fireEvent.click(getByText("Desfazer aprovação"));
    expect(onUndo).toHaveBeenCalledTimes(1);
  });

  it("avisa a tela ao desfazer pelo aviso (toast)", async () => {
    const { ToastViewport } = await import("./Toast");
    const onUndo = vi.fn();
    const { getByText, getAllByText } = render(
      <>
        <VideoReviewPlayer {...base} onUndo={onUndo} />
        <ToastViewport />
      </>,
    );
    fireEvent.click(getByText("Aprovar"));
    // o store de avisos é global: o aviso deste teste é o último
    fireEvent.click(getAllByText("Desfazer").at(-1) as HTMLElement);
    expect(onUndo).toHaveBeenCalledTimes(1);
  });
});

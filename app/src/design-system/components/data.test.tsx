import { fireEvent } from "@testing-library/react";
import { expectSameDom, expectSameMarkup, renderBoth } from "../../../test/ds-oracle";
import { previewCases } from "../../../test/ds-previews";
import { EmptyState } from "./EmptyState";
import { Heatmap } from "./Heatmap";
import { InsightBanner } from "./InsightBanner";
import { ProgressBar } from "./ProgressBar";
import { StatCard } from "./StatCard";
import { WeekBoard } from "./WeekBoard";

const PORTADOS = { StatCard, ProgressBar, Heatmap, WeekBoard, InsightBanner, EmptyState };

describe.each(Object.entries(PORTADOS))("%s", (nome, Componente) => {
  it("tem o mesmo HTML do original em todos os casos dos previews", () => {
    const casos = previewCases(nome);
    expect(casos.length).toBeGreaterThan(0);
    for (const props of casos) expectSameMarkup(nome, Componente as never, props as never);
  });
});

describe("casos extras", () => {
  it("ProgressBar limita a 0–100% e aceita display", () => {
    for (const props of [
      { label: "Meta", value: 150 },
      { label: "Meta", value: -5, max: 10 },
      { label: "Meta", value: 3, max: 7, display: "3 de 7" },
    ]) expectSameMarkup("ProgressBar", ProgressBar as never, props as never);
  });

  it("Heatmap sem legenda, com destaque e linha sem dados", () => {
    expectSameMarkup("Heatmap", Heatmap as never, {
      rows: ["Seg", "Ter"], cols: ["9h", "12h", "18h"], data: [[0.1, 0.5, 0.9]],
      highlight: [0, 2], legend: false, label: "Quando assistem",
    } as never);
  });

  it("WeekBoard com dia vazio e status desconhecido", () => {
    expectSameMarkup("WeekBoard", WeekBoard as never, {
      days: [
        { label: "Seg", date: 1, today: true, posts: [{ title: "A", time: "9h", platform: "TikTok", status: "Outro" }] },
        { label: "Ter", date: 2 },
      ],
      emptyText: "Nada programado",
    } as never);
  });

  it("InsightBanner some ao dispensar, igual ao original", () => {
    const { original, nosso } = renderBoth("InsightBanner", InsightBanner as never, {
      badge: "+32%", children: "Seu alcance subiu", action: "Por quê?",
    } as never);
    expectSameDom(original.container, nosso.container);
    fireEvent.click(original.getByLabelText("Dismiss"));
    fireEvent.click(nosso.getByLabelText("Dismiss"));
    expectSameDom(original.container, nosso.container);
    expect(nosso.container.innerHTML).toBe("");
  });

  it("StatCard em queda com comparação", () => {
    expectSameMarkup("StatCard", StatCard as never, {
      label: "Views", value: "12 mil", delta: "8%", trend: "down", comparison: "vs semana passada",
    } as never);
  });
});

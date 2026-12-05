// 11: este arquivo roda em UTC. O StreakBadge original (oráculo) lê "AAAA-MM-DD" como meia-noite UTC e, no fuso de
// São Paulo, cai um dia antes do nosso. Só aqui: os outros testes continuam no fuso da máquina.
process.env.TZ = "UTC";
import { act, fireEvent } from "@testing-library/react";
import { expectSameDom, expectSameMarkup, renderBoth } from "../../../test/ds-oracle";
import { previewCases } from "../../../test/ds-previews";
import { AchievementCard } from "./AchievementCard";
import { GoalRing } from "./GoalRing";
import { LevelProgress } from "./LevelProgress";
import { Scoreboard } from "./Scoreboard";
import { StreakBadge } from "./StreakBadge";
import { TimerCard } from "./TimerCard";

const PORTADOS = { TimerCard, Scoreboard, StreakBadge, GoalRing, LevelProgress, AchievementCard };

describe.each(Object.entries(PORTADOS))("%s", (nome, Componente) => {
  it("tem o mesmo HTML do original em todos os casos dos previews", () => {
    const casos = previewCases(nome);
    expect(casos.length).toBeGreaterThan(0);
    for (const props of casos) expectSameMarkup(nome, Componente as never, props as never);
  });
});

describe("casos extras e interações", () => {
  it("TimerCard: inicia, conta, pausa, conclui e soma no dia, igual ao original", () => {
    vi.useFakeTimers();
    const onComplete = vi.fn();
    const { original, nosso } = renderBoth("TimerCard", TimerCard as never, { today: { Gravação: 60 }, onComplete } as never);
    for (const r of [original, nosso]) fireEvent.click(r.getByText("Iniciar"));
    act(() => vi.advanceTimersByTime(3000));
    expectSameDom(original.container, nosso.container);
    for (const r of [original, nosso]) fireEvent.click(r.getByText("Pausar"));
    act(() => vi.advanceTimersByTime(3000));
    for (const r of [original, nosso]) fireEvent.click(r.getByText("Concluir"));
    expectSameDom(original.container, nosso.container);
    expect(onComplete).toHaveBeenLastCalledWith("Preparação", 3);
    vi.useRealTimers();
  });

  it("StreakBadge com 1 dia e data fixa", () => {
    expectSameMarkup("StreakBadge", StreakBadge as never, { days: 1, history: [false, true], today: "2026-11-29T12:00:00" } as never);
  });

  it("GoalRing acima da meta e no painel", () => {
    expectSameMarkup("GoalRing", GoalRing as never, { value: 40, max: 30, unit: "vídeos", surface: "panel", label: "Meta", hint: "hoje" } as never);
  });

  it("LevelProgress passado do alvo e com rótulo próprio", () => {
    expectSameMarkup("LevelProgress", LevelProgress as never, { level: 3, title: "Constante", current: 120, target: 100 } as never);
    expectSameMarkup("LevelProgress", LevelProgress as never, { level: 1, title: "Início", current: 2, target: 10, remainingLabel: "Quase lá" } as never);
  });

  it("AchievementCard bloqueada com progresso e desbloqueada com data", () => {
    expectSameMarkup("AchievementCard", AchievementCard as never, { title: "30 vídeos", progress: { value: 12, max: 30 } } as never);
    expectSameMarkup("AchievementCard", AchievementCard as never, { title: "30 vídeos", unlocked: true, date: "29/11", icon: "flame", description: "Num dia" } as never);
  });

  it("Scoreboard com destaque em outro item", () => {
    expectSameMarkup("Scoreboard", Scoreboard as never, { items: [{ label: "A", value: 1 }, { label: "B", value: 2, hint: "x" }], highlight: 1 } as never);
  });
});

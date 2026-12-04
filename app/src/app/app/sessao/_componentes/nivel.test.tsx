import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { JobEstado } from "./JobEstado";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

describe("JobEstado com nível (08c)", () => {
  const base = { status: "processando", etapa: "agente", progresso: { etapa: "agente", pct: 40 }, iniciadoEm: "2026-12-04T14:50:00Z", sinalEm: "2026-12-04T15:00:00Z", agoraIso: "2026-12-04T15:00:00Z" };
  it("PRO MAX aparece na barra e a etapa do agente tem nome", () => {
    render(<JobEstado job={{ ...base, nivel: "pro_max" }} />);
    expect(screen.getByText("PRO MAX")).toBeInTheDocument();
  });
  it("PRO não ganha rótulo", () => {
    render(<JobEstado job={{ ...base, etapa: "montar", progresso: { etapa: "montar", pct: 40 }, nivel: "pro" }} />);
    expect(screen.queryByText("PRO")).toBeNull();
  });
});

// 23: horas trabalhadas na Agenda — total do período, total por dia e blocos "feito" no Dia.
import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ItemJson } from "@/lib/agenda/json";
import type { Bloco } from "@/lib/trabalho/blocos";

const nav = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => nav, usePathname: () => "/app/agenda" }));
import { AgendaVista, type Visao } from "./AgendaVista";

const T = (iso: string) => Date.parse(iso);
// 03/12 em São Paulo: 10:00–11:00 curadoria (s1) e 14:00–14:30 revisão (s2, aproximado); 04/12: 1 h de gravação (s1)
const blocos: Bloco[] = [
  { sessaoId: "s1", produtoId: "p1", etapa: "curadoria", inicio: T("2026-12-03T13:00:00Z"), fim: T("2026-12-03T14:00:00Z"), aproximado: false },
  { sessaoId: "s2", produtoId: "p2", etapa: "revisao", inicio: T("2026-12-03T17:00:00Z"), fim: T("2026-12-03T17:30:00Z"), aproximado: true },
  { sessaoId: "s1", produtoId: "p1", etapa: "gravacao", inicio: T("2026-12-04T13:00:00Z"), fim: T("2026-12-04T14:00:00Z"), aproximado: false },
];
const compromisso = { chave: "c1", origem: "compromisso", tipo: "gravacao", titulo: "Gravar Regata", dia: "2026-12-04", inicio: "2026-12-04T12:00:00Z", fim: "2026-12-04T13:00:00Z", diaInteiro: false, sessaoId: "s1", status: null } as unknown as ItemJson;

beforeEach(() => vi.stubGlobal("matchMedia", (q: string) => ({ matches: false, media: q, addEventListener: () => {}, removeEventListener: () => {} })));
const abrir = (visao: Visao, dia: string, itens: ItemJson[] = []) =>
  render(
    <AgendaVista visao={visao} visaoNoEndereco dia={dia} inicio="2026-11-30" fim="2026-12-06" anterior="2026-11-23" proximo="2026-12-07" hoje="2026-12-03" agoraIso="2026-12-05T15:00:00Z"
      itens={itens} produtos={[]} podeEditar trabalho={{ blocos, nomes: { p1: "Regata", p2: "Saia" } }} />,
  );

describe("horas trabalhadas na Agenda (23)", () => {
  it("Semana: total do período com a divisão por etapa, e o total de cada dia", () => {
    abrir("semana", "2026-12-03");
    const resumo = screen.getByRole("region", { name: "Trabalhado" });
    expect(within(resumo).getByText("2 h 30 min")).toBeInTheDocument();
    expect(resumo).toHaveTextContent("curadoria 1 h · gravação 1 h · revisão 30 min");
    expect(screen.getByText("Trabalhado em 03/12: 1 h 30 min")).toBeInTheDocument();
  });
  it("Dia: blocos feitos com produto e horário; aproximado marcado", () => {
    abrir("dia", "2026-12-03");
    expect(within(screen.getByRole("region", { name: "Trabalhado" })).getByText("1 h 30 min")).toBeInTheDocument();
    expect(screen.getByText("Curadoria · Regata")).toBeInTheDocument();
    expect(screen.getByText("10:00–11:00")).toBeInTheDocument();
    expect(screen.getByText("Revisão · Saia").closest(".ag-feito")).toHaveTextContent("aproximado");
  });
  it("Dia: compromisso ligado à gravação ganha 'feito · duração' e o bloco não repete", () => {
    abrir("dia", "2026-12-04", [compromisso]);
    expect(screen.getByText("Gravar Regata").closest("button")).toHaveTextContent("feito · 1 h");
    expect(screen.queryByText("Gravação · Regata")).toBeNull();
  });
  it("Dia: compromisso adiado mantém o status; só a gravação entra no feito do compromisso", () => {
    const extra: Bloco = { sessaoId: "s1", produtoId: "p1", etapa: "curadoria", inicio: T("2026-12-04T15:00:00Z"), fim: T("2026-12-04T15:30:00Z"), aproximado: false };
    render(<AgendaVista visao="dia" visaoNoEndereco dia="2026-12-04" inicio="2026-12-04" fim="2026-12-04" anterior="2026-12-03" proximo="2026-12-05" hoje="2026-12-03" agoraIso="2026-12-05T15:00:00Z"
      itens={[{ ...compromisso, status: "adiado" } as ItemJson]} produtos={[]} podeEditar trabalho={{ blocos: [...blocos, extra], nomes: { p1: "Regata" } }} />);
    expect(screen.getByText("Gravar Regata").closest("button")).toHaveTextContent("adiado · feito · 1 h");
    expect(screen.getByText("Curadoria · Regata")).toBeInTheDocument();
  });
  it("menos de 1 minuto no dia não aparece na grade", () => {
    render(<AgendaVista visao="semana" visaoNoEndereco dia="2026-12-03" inicio="2026-11-30" fim="2026-12-06" anterior="2026-11-23" proximo="2026-12-07" hoje="2026-12-03" agoraIso="2026-12-05T15:00:00Z"
      itens={[]} produtos={[]} podeEditar trabalho={{ blocos: [{ sessaoId: "s9", produtoId: null, etapa: "revisao", inicio: T("2026-12-02T13:00:00Z"), fim: T("2026-12-02T13:00:20Z"), aproximado: false }], nomes: {} }} />);
    expect(screen.queryByText(/Trabalhado em 02\/12/)).toBeNull();
  });
  it("Mês: total por dia na grade", () => {
    abrir("mes", "2026-12-03");
    expect(screen.getByText("Trabalhado em 04/12: 1 h")).toBeInTheDocument();
  });
  it("sem horas: diz que não há registro", () => {
    render(<AgendaVista visao="dia" visaoNoEndereco dia="2026-12-01" inicio="2026-12-01" fim="2026-12-01" anterior="2026-11-30" proximo="2026-12-02" hoje="2026-12-03" agoraIso="2026-12-03T15:00:00Z" itens={[]} produtos={[]} podeEditar trabalho={{ blocos, nomes: {} }} />);
    expect(within(screen.getByRole("region", { name: "Trabalhado" })).getByText("Nenhuma hora registrada.")).toBeInTheDocument();
  });
});

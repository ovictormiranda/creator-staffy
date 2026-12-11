import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import type { EscolhaFormato } from "@/lib/curadoria/formatos";
import { CampoCores } from "./CampoCores";
import { SeletorFormato } from "./SeletorFormato";

function Cores({ inicio = [] as string[], aoMudar = vi.fn() }) {
  const [c, setC] = useState(inicio);
  return <CampoCores cores={c} aoMudar={(x) => (setC(x), aoMudar(x))} />;
}
function Seletor({ nicho, cores, aoMudar = vi.fn() }: { nicho: string; cores: string[]; aoMudar?: (v: EscolhaFormato) => void }) {
  const [v, setV] = useState<EscolhaFormato>({ formato: "livre", coresModo: "parte" });
  return <SeletorFormato nicho={nicho} cores={cores} valor={v} aoMudar={(x) => (setV(x), aoMudar(x))} />;
}

describe("CampoCores (28)", () => {
  it("Enter ou vírgula adiciona; Remover tira; repetida não entra", async () => {
    const u = userEvent.setup();
    const aoMudar = vi.fn();
    render(<Cores aoMudar={aoMudar} />);
    const campo = screen.getByLabelText("Cores (opcional)");
    await u.type(campo, "preto{Enter}verde,Preto{Enter}");
    expect(aoMudar).toHaveBeenLastCalledWith(["preto", "verde"]);
    await u.click(screen.getByRole("button", { name: "Remover preto" }));
    expect(aoMudar).toHaveBeenLastCalledWith(["verde"]);
  });
});

describe("SeletorFormato (28)", () => {
  it("Beleza não vê formatos de roupa nem cores", () => {
    render(<Seletor nicho="Beleza" cores={[]} />);
    expect(screen.getByRole("radio", { name: /Livre/ })).toBeChecked();
    expect(screen.queryByRole("radio", { name: /Provador com corpo real/ })).toBeNull();
    expect(screen.queryByText("Cores no roteiro")).toBeNull();
  });
  it("roupa com 2 cores: Cores trava Em todos", async () => {
    const u = userEvent.setup();
    const aoMudar = vi.fn();
    render(<Seletor nicho="Moda" cores={["preto", "verde"]} aoMudar={aoMudar} />);
    expect(screen.getByRole("radio", { name: /Em parte dos vídeos/ })).toBeChecked();
    await u.click(screen.getByRole("radio", { name: /Cores: quando usar cada uma/ }));
    expect(aoMudar).toHaveBeenLastCalledWith({ formato: "cores", coresModo: "todos" });
    expect(screen.getByRole("radio", { name: /Em todos/ })).toBeChecked();
    expect(screen.getByRole("radio", { name: /Não falar/ })).toBeDisabled();
  });
  it("roupa com 1 cor não oferece o formato Cores", () => {
    render(<Seletor nicho="Moda" cores={["preto"]} />);
    expect(screen.queryByRole("radio", { name: /Cores: quando usar/ })).toBeNull();
    expect(screen.getByRole("radio", { name: /1 peça 3 formas de usar/ })).toBeInTheDocument();
  });
});

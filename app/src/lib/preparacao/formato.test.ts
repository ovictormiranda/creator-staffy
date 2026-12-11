import { describe, expect, it } from "vitest";
import { curadoriaExemplo, roteiroExemplo } from "./__dourado__/fixtures";
import { aplicar } from "./acoes";
import { novaSessao } from "./sessao";
import type { Sessao } from "./tipos";

const TRAVA = "Esse formato mostra 3 looks: o vídeo precisa de 3 a 4 módulos.";
const ctx = { roteiro: roteiroExemplo(), curadoria: curadoriaExemplo() };
const nova = (extra = {}) => ({ ...novaSessao({ ...roteiroExemplo(), ...extra }, 1), id: "s1" }) as Sessao;

describe("sessão no formato do roteiro (28)", () => {
  it("roteiro de 3 looks começa em 3 a 4 módulos e guarda o formato", () => {
    const s = nova({ formato_roteiro: "tres_formas", cores_modo: "parte", cores_roteiro: ["preto"] });
    expect(s).toMatchObject({ corpo: "34", formato_roteiro: "tres_formas", cores_modo: "parte", cores_roteiro: ["preto"] });
  });
  it("roteiro sem formato (antigo) segue como sempre", () => {
    const s = nova();
    expect(s.corpo).toBe("12");
    expect(s).not.toHaveProperty("formato_roteiro");
  });
  it("formato que não é de looks não trava", () => {
    expect(nova({ formato_roteiro: "preco", cores_modo: "nao", cores_roteiro: [] }).corpo).toBe("12");
  });
  it("plano não sai de 3 a 4 módulos num formato de looks, e avisa", () => {
    const s = nova({ formato_roteiro: "cores", cores_modo: "todos", cores_roteiro: ["a", "b"] });
    const r = aplicar(s, { t: "plano", corpo: "12" }, ctx);
    expect(r.sessao.corpo).toBe("34");
    expect(r.aviso).toBe(TRAVA);
    expect(r.eventos).toEqual([]);
    const livre = aplicar(nova(), { t: "plano", corpo: "23" }, ctx);
    expect(livre.sessao.corpo).toBe("23");
  });
});

describe("livre com cores (28, revisão)", () => {
  it("roteiro Livre com cores leva as cores para a sessão, sem formato e sem trava", () => {
    const s = nova({ formato_roteiro: "livre", cores_modo: "parte", cores_roteiro: ["preto", "verde"] });
    expect(s).toMatchObject({ cores_modo: "parte", cores_roteiro: ["preto", "verde"], corpo: "12" });
    expect(s).not.toHaveProperty("formato_roteiro");
  });
});

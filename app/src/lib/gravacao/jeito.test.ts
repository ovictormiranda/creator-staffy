import { assinarJeito, guardarJeito, lerJeito } from "./jeito";

it("guarda o jeito escolhido neste aparelho, por sessão, e avisa quem ouve", () => {
  sessionStorage.clear();
  const ouvinte = vi.fn();
  const sair = assinarJeito(ouvinte);
  expect(lerJeito("s1")).toBeNull();
  guardarJeito("s1", 1);
  expect(lerJeito("s1")).toBe(1);
  expect(lerJeito("s2")).toBeNull();
  expect(ouvinte).toHaveBeenCalled();
  sair();
});

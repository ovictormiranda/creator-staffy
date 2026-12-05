const redirect = vi.fn((url: string) => {
  throw new Error(`REDIRECT ${url}`);
});
vi.mock("next/navigation", () => ({ redirect: (u: string) => redirect(u) }));
const getUser = vi.fn();
const select = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  criarClienteServidor: async () => ({
    auth: { getUser },
    from: () => ({ select }),
  }),
}));

import { exigirUsuario, minhasCreators } from "./usuario";

beforeEach(() => {
  redirect.mockClear();
  getUser.mockReset();
  select.mockReset();
});

it("sem usuário manda para /entrar com volta /app", async () => {
  getUser.mockResolvedValue({ data: { user: null } });
  await expect(exigirUsuario()).rejects.toThrow("REDIRECT /entrar?volta=/app");
});

it("com usuário devolve o id e o e-mail", async () => {
  getUser.mockResolvedValue({
    data: { user: { id: "u1", email: "victor@x.com" } },
  });
  await expect(exigirUsuario()).resolves.toEqual({
    id: "u1",
    email: "victor@x.com",
  });
});

it("lista as creators do usuário pelo RLS, sem filtro manual", async () => {
  select.mockResolvedValue({
    data: [
      {
        papel: "dona",
        creators: { id: "c1", nome: "Vanessa", handle: "vanessalopess009" },
      },
    ],
    error: null,
  });
  await expect(minhasCreators()).resolves.toEqual([
    { id: "c1", nome: "Vanessa", handle: "vanessalopess009", papel: "dona" },
  ]);
  expect(select).toHaveBeenCalledWith("papel, creators(id, nome, handle)");
});

it("erro do banco vira lista vazia (a tela pede para falar com o suporte)", async () => {
  select.mockResolvedValue({ data: null, error: { message: "x" } });
  await expect(minhasCreators()).resolves.toEqual([]);
});

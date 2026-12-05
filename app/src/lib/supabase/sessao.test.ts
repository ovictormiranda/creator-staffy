// @vitest-environment node
import { NextRequest } from "next/server";
import { atualizarSessao, type FabricaDeCliente } from "@/lib/supabase/sessao";

const pedido = (caminho: string) =>
  new NextRequest(new URL(caminho, "https://app.exemplo.com"));

function fabrica(
  usuario: object | null,
  opcoes: { renovar?: boolean; erro?: boolean } = {},
): FabricaDeCliente {
  return (_req, cookies) => ({
    auth: {
      getUser: async () => {
        if (opcoes.erro) throw new Error("Supabase fora do ar");
        if (opcoes.renovar)
          cookies.setAll([
            { name: "sb-token", value: "novo", options: { path: "/" } },
          ]);
        return { data: { user: usuario } };
      },
    },
  });
}

describe("atualizarSessao", () => {
  it("logado em /entrar vai direto para a volta (só caminho interno)", async () => {
    const r = await atualizarSessao(
      pedido("/entrar?volta=/app/x"),
      fabrica({ id: "u1" }),
    );
    expect(r.status).toBe(307);
    expect(r.headers.get("location")).toBe("https://app.exemplo.com/app/x");
    const r2 = await atualizarSessao(
      pedido("/entrar?volta=//evil.com"),
      fabrica({ id: "u1" }),
    );
    expect(r2.headers.get("location")).toBe("https://app.exemplo.com/app");
  });

  it("o redirecionamento de quem está logado leva junto os cookies renovados", async () => {
    const r = await atualizarSessao(
      pedido("/entrar"),
      fabrica({ id: "u1" }, { renovar: true }),
    );
    expect(r.status).toBe(307);
    expect(r.cookies.get("sb-token")?.value).toBe("novo");
  });

  it("sem usuário, /entrar abre normal", async () => {
    const r = await atualizarSessao(pedido("/entrar"), fabrica(null));
    expect(r.headers.get("location")).toBeNull();
  });

  it("sem usuário em /app manda para /entrar guardando a volta", async () => {
    const r = await atualizarSessao(
      pedido("/app/estudio?dia=hoje"),
      fabrica(null),
    );
    expect(r.status).toBe(307);
    expect(r.headers.get("location")).toBe(
      "https://app.exemplo.com/entrar?volta=%2Fapp%2Festudio%3Fdia%3Dhoje",
    );
  });

  it("sem usuário fora de /app deixa passar", async () => {
    const r = await atualizarSessao(pedido("/"), fabrica(null));
    expect(r.headers.get("location")).toBeNull();
    expect(r.status).toBe(200);
  });

  it("não confunde /aplicativo com /app", async () => {
    const r = await atualizarSessao(pedido("/aplicativo"), fabrica(null));
    expect(r.headers.get("location")).toBeNull();
  });

  it("com usuário em /app deixa passar e repassa os cookies renovados", async () => {
    const r = await atualizarSessao(
      pedido("/app"),
      fabrica({ id: "u1" }, { renovar: true }),
    );
    expect(r.headers.get("location")).toBeNull();
    expect(r.cookies.get("sb-token")?.value).toBe("novo");
  });

  it("erro do Supabase em /app é tratado como sem usuário", async () => {
    const r = await atualizarSessao(
      pedido("/app"),
      fabrica({ id: "u1" }, { erro: true }),
    );
    expect(r.status).toBe(307);
  });

  it("sem configuração do Supabase em /app redireciona em vez de quebrar", async () => {
    const quebrada: FabricaDeCliente = () => {
      throw new Error("EnvError");
    };
    const r = await atualizarSessao(pedido("/app"), quebrada);
    expect(r.status).toBe(307);
  });
});

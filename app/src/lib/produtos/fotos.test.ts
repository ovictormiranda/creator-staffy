// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { tratarFotoProduto, type DepsFotos } from "./fotos";

const ORIGEM = "https://creatorstaffy.com.br";
const C = "11111111-1111-4111-8111-111111111111";
const P = "66666666-6666-4666-8666-666666666666";
const F = "99999999-9999-4999-8999-999999999999";

function pedido(
  campos: { produtoId?: string; foto?: Blob | null },
  origem = ORIGEM,
) {
  const fd = new FormData();
  if (campos.produtoId !== undefined) fd.set("produtoId", campos.produtoId);
  if (campos.foto) fd.set("foto", campos.foto, "foto.jpg");
  return new Request(`${ORIGEM}/api/produtos/fotos`, {
    method: "POST",
    headers: { origin: origem },
    body: fd,
  });
}
const jpeg = (bytes = 10) =>
  new Blob([new Uint8Array(bytes)], { type: "image/jpeg" });

function montar(
  o: {
    papel?: string;
    fotos?: { id: string; chave: string }[];
    produto?: boolean;
  } = {},
) {
  const deps: DepsFotos = {
    usuario: async () => ({ id: "u" }),
    creatorAtual: async () => ({ id: C, papel: (o.papel ?? "dona") as "dona" }),
    produto: vi.fn(async (creatorId: string, id: string) =>
      id === P && creatorId === C && o.produto !== false
        ? { id: P, dados: { apelido: "x", fotos: o.fotos ?? [] } }
        : null,
    ),
    salvarFotos: vi.fn(async () => {}),
    novoId: () => F,
    r2: { guardar: vi.fn(async () => {}) },
    log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  };
  return deps;
}

describe("fotos do produto", () => {
  it("guarda no R2 com a chave do produto e acrescenta em dados.fotos", async () => {
    const d = montar({ fotos: [{ id: "a", chave: "k" }] });
    const r = await tratarFotoProduto(
      pedido({ produtoId: P, foto: jpeg() }),
      d,
    );
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ id: F });
    expect(d.r2.guardar).toHaveBeenCalledWith(
      `c/${C}/produtos/${P}/${F}.jpg`,
      expect.any(Uint8Array),
      "image/jpeg",
    );
    expect(d.salvarFotos).toHaveBeenCalledWith(C, P, {
      apelido: "x",
      fotos: [
        { id: "a", chave: "k" },
        { id: F, chave: `c/${C}/produtos/${P}/${F}.jpg` },
      ],
    });
  });
  it("4ª foto → 409 limite, sem subir nada", async () => {
    const d = montar({
      fotos: [1, 2, 3].map((i) => ({ id: String(i), chave: "k" })),
    });
    const r = await tratarFotoProduto(
      pedido({ produtoId: P, foto: jpeg() }),
      d,
    );
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({ erro: "limite" });
    expect(d.r2.guardar).not.toHaveBeenCalled();
  });
  it("não-JPEG, grande demais, sem foto ou produto inválido → 400", async () => {
    expect(
      (
        await tratarFotoProduto(
          pedido({
            produtoId: P,
            foto: new Blob(["x"], { type: "image/png" }),
          }),
          montar(),
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await tratarFotoProduto(
          pedido({ produtoId: P, foto: jpeg(2 * 1024 * 1024 + 1) }),
          montar(),
        )
      ).status,
    ).toBe(400);
    expect(
      (await tratarFotoProduto(pedido({ produtoId: P }), montar())).status,
    ).toBe(400);
    expect(
      (
        await tratarFotoProduto(
          pedido({ produtoId: "x", foto: jpeg() }),
          montar(),
        )
      ).status,
    ).toBe(400);
  });
  it("outra origem → 403; mentora → 403; produto de outra creator → 404", async () => {
    expect(
      (
        await tratarFotoProduto(
          pedido({ produtoId: P, foto: jpeg() }, "https://mal.example"),
          montar(),
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await tratarFotoProduto(
          pedido({ produtoId: P, foto: jpeg() }),
          montar({ papel: "mentora" }),
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await tratarFotoProduto(
          pedido({ produtoId: P, foto: jpeg() }),
          montar({ produto: false }),
        )
      ).status,
    ).toBe(404);
  });
});

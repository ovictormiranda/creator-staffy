import { describe, expect, it, vi } from "vitest";
import { salvarNoIphone, type DepsSalvar } from "./salvar";

const V = { id: "v1", nome: "saia-3" };
function montar(o: Partial<DepsSalvar> = {}) {
  const deps: DepsSalvar = {
    buscar: vi.fn(async () => new Blob(["x"], { type: "video/mp4" })),
    podeCompartilhar: vi.fn(() => true),
    compartilhar: vi.fn(async () => {}),
    irPara: vi.fn(),
    ...o,
  };
  return deps;
}

describe("salvar no iPhone", () => {
  it("abre o menu do iPhone com o arquivo do vídeo", async () => {
    const d = montar();
    expect(await salvarNoIphone(V, "video", d)).toBe("compartilhado");
    expect(d.buscar).toHaveBeenCalledWith("/api/media/video/v1?baixar=1");
    const arquivo = (d.compartilhar as ReturnType<typeof vi.fn>).mock
      .calls[0][0] as File;
    expect(arquivo.name).toBe("saia-3.mp4");
    expect(arquivo.type).toBe("video/mp4");
    expect(d.irPara).not.toHaveBeenCalled();
  });

  it("fechar o menu é cancelado, sem erro", async () => {
    const d = montar({
      compartilhar: vi.fn(async () => {
        throw new DOMException("x", "AbortError");
      }),
    });
    expect(await salvarNoIphone(V, "video", d)).toBe("cancelado");
  });

  it("se o Safari recusar por demora, o próximo toque usa o arquivo já baixado", async () => {
    const compartilhar = vi
      .fn()
      .mockRejectedValueOnce(new DOMException("x", "NotAllowedError"))
      .mockResolvedValueOnce(undefined);
    const d = montar({ compartilhar });
    const w = { id: "v9", nome: "x" };
    expect(await salvarNoIphone(w, "video", d)).toBe("tocar_de_novo");
    expect(await salvarNoIphone(w, "video", d)).toBe("compartilhado");
    expect(d.buscar).toHaveBeenCalledTimes(1);
  });

  it("vídeo grande demais para a memória baixa pelo link", async () => {
    const d = montar({ buscar: vi.fn(async () => null) });
    expect(await salvarNoIphone({ id: "v7", nome: "g" }, "video", d)).toBe(
      "baixado",
    );
    expect(d.irPara).toHaveBeenCalledWith("/api/media/video/v7?baixar=1");
    expect(d.compartilhar).not.toHaveBeenCalled();
  });

  it("sem o menu, baixa o arquivo pela rota de mídia", async () => {
    const d = montar({ podeCompartilhar: vi.fn(() => false) });
    expect(await salvarNoIphone(V, "video", d)).toBe("baixado");
    expect(d.irPara).toHaveBeenCalledWith("/api/media/video/v1?baixar=1");
    expect(d.buscar).not.toHaveBeenCalled();
  });

  it("bruto sempre baixa o original (vai para o app Arquivos)", async () => {
    const d = montar();
    expect(
      await salvarNoIphone({ id: "b1", nome: "IMG_1.MOV" }, "bruto", d),
    ).toBe("baixado");
    expect(d.irPara).toHaveBeenCalledWith("/api/media/bruto/b1?baixar=1");
  });
});

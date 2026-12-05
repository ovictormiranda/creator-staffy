// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { dispararJobs, type DepsAvisoJob } from "./jobs";

const INSC = { endpoint: "e", p256dh: "p", auth: "a" };
function montar(o: Partial<DepsAvisoJob> = {}) {
  const deps: DepsAvisoJob = {
    pendentes: vi.fn(async () => [
      {
        job_id: "j1",
        tipo: "pronto",
        sessao_id: "s1",
        creator_id: "c",
        produto: "Saia midi",
        n_videos: 28,
        motivo: null,
        destinatarios: ["dona"],
      },
      {
        job_id: "j2",
        tipo: "ajuda",
        sessao_id: "s2",
        creator_id: "c",
        produto: "Blusa",
        n_videos: 3,
        motivo: "só 3 de 30 passaram",
        destinatarios: ["oper"],
      },
    ]),
    marcar: vi.fn(async () => true),
    inscricoes: vi.fn(async () => [INSC]),
    enviar: vi.fn(async () => 201),
    desativar: vi.fn(async () => {}),
    log: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    ...o,
  };
  return deps;
}

describe("avisos de job", () => {
  it("vídeos prontos vão para a dona; precisa de ajuda vai para o operador", async () => {
    const d = montar();
    expect(await dispararJobs(d)).toEqual({ avisos: 2, enviados: 2 });
    expect(d.inscricoes).toHaveBeenCalledWith("dona");
    expect(d.inscricoes).toHaveBeenCalledWith("oper");
    expect(d.enviar).toHaveBeenCalledWith(INSC, {
      titulo: "Seus vídeos estão prontos",
      corpo: "28 vídeos de Saia midi esperando a sua revisão",
      url: "/app/sessao/s1",
    });
    expect(d.enviar).toHaveBeenCalledWith(INSC, {
      titulo: "Sessão precisa de ajuda",
      corpo: "Blusa: só 3 de 30 passaram",
      url: "/app/acervo?parte=brutos&filtro=ajuda",
    });
  });

  it("marca antes de enviar e não repete", async () => {
    const d = montar({ marcar: vi.fn(async () => false) });
    expect(await dispararJobs(d)).toEqual({ avisos: 0, enviados: 0 });
    expect(d.enviar).not.toHaveBeenCalled();
  });

  it("1 vídeo no singular; inscrição vencida é desativada", async () => {
    const d = montar({
      pendentes: vi.fn(async () => [
        {
          job_id: "j",
          tipo: "pronto",
          sessao_id: "s",
          creator_id: "c",
          produto: "Saia",
          n_videos: 1,
          motivo: null,
          destinatarios: ["dona"],
        },
      ]),
      enviar: vi.fn(async () => 410),
    });
    await dispararJobs(d);
    expect(d.enviar).toHaveBeenCalledWith(
      INSC,
      expect.objectContaining({
        corpo: "1 vídeo de Saia esperando a sua revisão",
      }),
    );
    expect(d.desativar).toHaveBeenCalledWith("e");
  });
});

// Rotina diária do espaço: mede o R2 (total e por creator) e, acima de 80% do limite, avisa no iPhone
// a dona de cada creator que tem brutos já editados para liberar — no máximo uma vez por semana.
// Nada é apagado aqui: quem apaga é a dona, na tela Liberar espaço.
import type { Logger } from "pino";
import type { Inscricao, Mensagem } from "@/lib/avisos/disparo";

export interface DonaComLiberaveis {
  creatorId: string;
  userId: string;
  avisoEm: Date | null;
  bytes: number;
}
export interface DepsEspacoRotina {
  listar(prefixo: string): Promise<{ chave: string; bytes: number }[]>;
  gravar(
    linhas: { creatorId: string | null; bytes: number }[],
    em: Date,
  ): Promise<void>;
  donas(): Promise<DonaComLiberaveis[]>;
  marcarAviso(creatorId: string, em: Date): Promise<void>;
  inscricoes(userId: string): Promise<Inscricao[]>;
  enviar(i: Inscricao, m: Mensagem): Promise<number>;
  desativar(endpoint: string): Promise<void>;
  limiteBytes: number;
  log: Pick<Logger, "info" | "warn" | "error">;
}

export const LIMIAR_AVISO = 0.8;
export const REPETIR_AVISO_MS = 7 * 86_400_000;
export const MENSAGEM_ESPACO: Mensagem = {
  titulo: "Seu espaço está quase cheio",
  corpo: "Libere os vídeos brutos que já foram editados.",
  url: "/app/espaco",
};

export async function medirEspaco(
  deps: DepsEspacoRotina,
  agora: Date,
): Promise<{ total: number; porCreator: Record<string, number> }> {
  let total = 0;
  const porCreator: Record<string, number> = {};
  for (const o of await deps.listar("")) {
    total += o.bytes;
    const m =
      /^c\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\//i.exec(
        o.chave,
      );
    if (m) porCreator[m[1]] = (porCreator[m[1]] ?? 0) + o.bytes;
  }
  await deps.gravar(
    [
      { creatorId: null, bytes: total },
      ...Object.entries(porCreator).map(([creatorId, bytes]) => ({
        creatorId,
        bytes,
      })),
    ],
    agora,
  );
  deps.log.info({ evento: "espaco_medido", total });
  return { total, porCreator };
}

/** Devolve quantas donas foram avisadas. A marca é gravada antes do envio, então não repete se o envio cair. */
export async function avisarEspaco(
  deps: DepsEspacoRotina,
  agora: Date,
  total: number,
): Promise<number> {
  if (total <= deps.limiteBytes * LIMIAR_AVISO) return 0;
  let avisadas = 0;
  for (const d of await deps.donas()) {
    if (d.avisoEm && agora.getTime() - d.avisoEm.getTime() < REPETIR_AVISO_MS)
      continue;
    await deps.marcarAviso(d.creatorId, agora);
    avisadas++;
    for (const i of await deps.inscricoes(d.userId)) {
      try {
        const r = await deps.enviar(i, MENSAGEM_ESPACO);
        if (r === 404 || r === 410) await deps.desativar(i.endpoint);
      } catch {
        deps.log.warn({ evento: "aviso_espaco_falhou" });
      }
    }
  }
  deps.log.info({ evento: "espaco_avisado", avisadas });
  return avisadas;
}

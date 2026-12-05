// Registro dos takes gravados pelo app (07c2): ao parar, o servidor já fica sabendo do take (bruto
// "enviando" com a marca), e a fila do 07c1 sobe o arquivo guardado no aparelho, retomando esse mesmo bruto.
import {
  brutoParaLixeira,
  listarBrutos,
  tirarBruto,
} from "@/lib/preparacao/brutos";
import { chaveDe, envios as enviosPadrao } from "@/lib/preparacao/envios";
import type { BrutoDaSessao } from "@/lib/preparacao/rotas";
import { apiUpload, ErroApi, marcaDe } from "@/lib/upload/enviador";
import { guarda as guardaPadrao, type Guarda, type Guardado } from "./guarda";

type Armazem = Pick<Storage, "getItem" | "setItem" | "removeItem">;
type Api = (acao: string, corpo: unknown) => Promise<unknown>;

function armazemPadrao(): Armazem | undefined {
  try {
    return typeof localStorage === "undefined" ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

// um registro por arquivo de cada vez: parar + "Terminei" + volta à sessão podem pedir o mesmo take juntos
const emCurso = new Map<string, Promise<"ok" | "offline">>();

/** Avisa o servidor do take e guarda o id para o envio retomar o mesmo bruto. "offline" sem internet. */
export function registrarTake(
  g: Guardado,
  f: File,
  ordem: number,
  deps: { api?: Api; guardado?: Armazem; guarda?: Guarda } = {},
): Promise<"ok" | "offline"> {
  const chave = marcaDe(g.sessaoId, f);
  const ja = emCurso.get(chave);
  if (ja) return ja;
  const p = registrar(g, f, ordem, deps).finally(() => emCurso.delete(chave));
  emCurso.set(chave, p);
  return p;
}

async function registrar(
  g: Guardado,
  f: File,
  ordem: number,
  deps: { api?: Api; guardado?: Armazem; guarda?: Guarda } = {},
): Promise<"ok" | "offline"> {
  const api = deps.api ?? apiUpload;
  const guardado = deps.guardado ?? armazemPadrao();
  const guarda = deps.guarda ?? guardaPadrao;
  const chave = marcaDe(g.sessaoId, f);
  if (g.registrado || guardado?.getItem(chave)) return "ok";
  try {
    const r = (await api("iniciar", {
      sessaoId: g.sessaoId,
      nome: f.name,
      tamanho: f.size,
      tipo: g.formato.split(";")[0],
      ordem,
      take: g.marca,
    })) as { brutoId: string };
    guardado?.setItem(chave, r.brutoId);
    await guarda.marcar(g.sessaoId, g.nome, { registrado: true });
    return "ok";
  } catch (e) {
    if (e instanceof ErroApi) throw e;
    return "offline";
  }
}

type FilaDeps = {
  guarda?: Guarda;
  api?: Api;
  guardado?: Armazem;
  envios?: {
    adicionar(
      sessaoId: string,
      arquivos: File[],
      o?: { take?: Guardado["marca"]; aoEnviar?: () => void | Promise<void> },
    ): void;
  };
  listar?: (sessaoId: string) => Promise<BrutoDaSessao[]>;
};

/** Põe na fila tudo o que está guardado no aparelho desta sessão (na volta ao app, ou depois de um take). */
export async function filaDosTakes(
  sessaoId: string,
  deps: FilaDeps = {},
): Promise<void> {
  const guarda = deps.guarda ?? guardaPadrao;
  const envios = deps.envios ?? enviosPadrao;
  const guardados = await guarda.listar(sessaoId);
  if (!guardados.length) return;
  const servidor = await (deps.listar ?? listarBrutos)(sessaoId).catch(
    () => [] as BrutoDaSessao[],
  );
  let ordem = Math.max(0, ...servidor.map((b) => b.ordem)) + 1;
  for (const g of guardados) {
    const f = await guarda.arquivo(sessaoId, g.nome).catch(() => null);
    if (!f) continue;
    if (!g.registrado) {
      const r = await registrarTake(g, f, ordem, deps).catch(
        () => "offline" as const,
      );
      if (r === "ok") ordem++;
    }
    envios.adicionar(sessaoId, [f], {
      take: g.marca,
      aoEnviar: () => guarda.apagar(sessaoId, g.nome),
    });
  }
}

/**
 * Descartar: o que está no aparelho só some depois de o servidor cancelar o bruto registrado (sem internet,
 * dá erro e nada é apagado); no servidor, o que ainda sobe é cancelado e o já enviado vai para a lixeira.
 */
export async function descartar(
  alvo: Guardado | { brutoId: string; status: BrutoDaSessao["status"] },
  deps: {
    guarda?: Guarda;
    guardado?: Armazem;
    tirar?: (id: string) => Promise<void>;
    lixeira?: (id: string) => Promise<void>;
    envios?: { remover(sessaoId: string, chave: string): Promise<void> };
  } = {},
): Promise<void> {
  if ("brutoId" in alvo)
    return alvo.status === "enviado"
      ? (deps.lixeira ?? brutoParaLixeira)(alvo.brutoId)
      : (deps.tirar ?? tirarBruto)(alvo.brutoId);
  const guarda = deps.guarda ?? guardaPadrao;
  const guardado = deps.guardado ?? armazemPadrao();
  const f = await guarda.arquivo(alvo.sessaoId, alvo.nome).catch(() => null);
  if (f) {
    const chave = marcaDe(alvo.sessaoId, f);
    const brutoId = guardado?.getItem(chave);
    if (brutoId) await (deps.tirar ?? tirarBruto)(brutoId);
    guardado?.removeItem(chave);
    await (deps.envios ?? enviosPadrao)
      .remover(alvo.sessaoId, chaveDe(alvo.sessaoId, f.name, f.size))
      .catch(() => {});
  }
  await guarda.apagar(alvo.sessaoId, alvo.nome);
}

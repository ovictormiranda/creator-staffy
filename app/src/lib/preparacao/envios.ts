// Fila de envios do bruto, fora da tela: continua subindo se ela trocar de aba no app, e a tela que voltar
// mostra o andamento. Um arquivo de cada vez; o mesmo arquivo nunca sobe duas vezes ao mesmo tempo.
import {
  enviarArquivo,
  ErroApi,
  marcaDe,
  MENSAGEM_FALHA,
} from "@/lib/upload/enviador";
import type { MarcaTake } from "@/lib/gravacao/tentativas";
import { listarBrutos, tirarBruto } from "./brutos";
import type { BrutoDaSessao } from "./rotas";

export const MSG_JA_EDITADA =
  "Esta gravação já foi editada. Para mandar outro vídeo, use Enviar vídeo avulso.";

export interface Envio {
  chave: string;
  sessaoId: string;
  nome: string;
  tamanho: number;
  estado: "esperando" | "enviando" | "falhou";
  pct: number;
  erro?: string;
}
type Trava = { release(): Promise<void> };
export interface DepsEnvios {
  enviar: typeof enviarArquivo;
  listar(sessaoId: string): Promise<BrutoDaSessao[]>;
  tirar(brutoId: string): Promise<void>;
  guardado?: Pick<Storage, "getItem" | "setItem" | "removeItem">;
  travarTela?(): Promise<Trava | null>;
}

export const chaveDe = (sessaoId: string, nome: string, tamanho: number) =>
  `${sessaoId}:${nome}:${tamanho}`;

export function criarGerenciador(deps: DepsEnvios) {
  const itens = new Map<
    string,
    Envio & {
      arquivo: File;
      take?: MarcaTake;
      aoEnviar?: () => void | Promise<void>;
    }
  >();
  // 07c2: pausa durante a gravação de um take (a parte em curso termina; a próxima espera)
  let pausa: { promessa: Promise<void>; soltar(): void } | null = null;
  const liberado = () => pausa?.promessa ?? Promise.resolve();
  const ouvintes = new Set<() => void>();
  const cache = new Map<string, Envio[]>();
  let rodando = false;
  let trava: Trava | null = null;
  let versao = 0;

  const avisar = () => {
    cache.clear();
    versao++;
    ouvintes.forEach((o) => o());
  };
  const mudar = (chave: string, m: Partial<Envio>) => {
    const it = itens.get(chave);
    if (!it) return;
    itens.set(chave, { ...it, ...m });
    avisar();
  };

  async function travar() {
    try {
      trava = (await deps.travarTela?.()) ?? null;
    } catch {
      trava = null;
    }
  }

  async function processar() {
    if (rodando) return;
    rodando = true;
    await travar();
    for (;;) {
      const proximo = [...itens.values()].find((i) => i.estado === "esperando");
      if (!proximo) break;
      mudar(proximo.chave, { estado: "enviando", pct: 0, erro: undefined });
      try {
        const servidor = await deps
          .listar(proximo.sessaoId)
          .catch(() => [] as BrutoDaSessao[]);
        const pelaMetade = servidor.find(
          (b) =>
            b.status === "enviando" &&
            b.nome === proximo.nome &&
            b.tamanho === proximo.tamanho,
        );
        const ordem =
          pelaMetade?.ordem ?? Math.max(0, ...servidor.map((b) => b.ordem)) + 1;
        const { brutoId } = await deps.enviar(proximo.arquivo, {
          sessaoId: proximo.sessaoId,
          ordem,
          guardado: deps.guardado,
          liberado,
          ...(proximo.take ? { take: proximo.take } : {}),
          aoProgredir: (a, t) =>
            mudar(proximo.chave, { pct: Math.round((a / t) * 100) }),
        });
        itens.delete(proximo.chave);
        avisar();
        await Promise.resolve(proximo.aoEnviar?.()).catch(() => {});
        // registro de retomada perdido (aba privada, Safari x app na tela de início): o envio antigo fica pela metade
        const depois = await deps
          .listar(proximo.sessaoId)
          .catch(() => [] as BrutoDaSessao[]);
        for (const b of depois) {
          if (
            b.id !== brutoId &&
            b.status === "enviando" &&
            b.nome === proximo.nome &&
            b.tamanho === proximo.tamanho
          )
            await deps.tirar(b.id).catch(() => {});
        }
        avisar();
      } catch (e) {
        mudar(proximo.chave, {
          estado: "falhou",
          erro:
            e instanceof ErroApi && e.status === 409
              ? MSG_JA_EDITADA
              : MENSAGEM_FALHA,
        });
      }
    }
    // libera a vez antes de soltar a tela: o que for escolhido agora começa outra rodada
    rodando = false;
    const t = trava;
    trava = null;
    await t?.release().catch(() => {});
    if ([...itens.values()].some((i) => i.estado === "esperando"))
      void processar();
  }

  if (typeof document !== "undefined") {
    // o iPhone solta a trava quando a tela some; pede de novo ao voltar se ainda está subindo
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && rodando && !trava)
        void travar();
    });
  }

  return {
    adicionar(
      sessaoId: string,
      arquivos: File[],
      opcoes?: { take?: MarcaTake; aoEnviar?: () => void | Promise<void> },
    ) {
      for (const f of arquivos) {
        const chave = chaveDe(sessaoId, f.name, f.size);
        const ja = itens.get(chave);
        if (ja && ja.estado !== "falhou") continue;
        itens.set(chave, {
          chave,
          sessaoId,
          nome: f.name,
          tamanho: f.size,
          estado: "esperando",
          pct: 0,
          arquivo: f,
          take: opcoes?.take,
          aoEnviar: opcoes?.aoEnviar,
        });
      }
      avisar();
      void processar();
    },
    pausar() {
      if (pausa) return;
      let soltar = () => {};
      const promessa = new Promise<void>((r) => (soltar = r));
      pausa = { promessa, soltar };
    },
    retomar() {
      pausa?.soltar();
      pausa = null;
    },
    tentarDeNovo(sessaoId: string, chave: string) {
      if (itens.get(chave)?.estado === "falhou")
        mudar(chave, { estado: "esperando", pct: 0, erro: undefined });
      void processar();
    },
    async remover(sessaoId: string, chave: string) {
      const it = itens.get(chave);
      if (!it || it.estado === "enviando") return;
      const brutoId =
        deps.guardado?.getItem(marcaDe(sessaoId, it.arquivo)) ?? null;
      itens.delete(chave);
      avisar();
      if (brutoId) {
        await deps.tirar(brutoId).catch(() => {});
        deps.guardado?.removeItem(marcaDe(sessaoId, it.arquivo));
        avisar();
      }
    },
    /** Envios desta sessão (mesma referência enquanto nada muda). */
    lista(sessaoId: string): Envio[] {
      let l = cache.get(sessaoId);
      if (!l) {
        l = [...itens.values()]
          .filter((i) => i.sessaoId === sessaoId)
          .map((i) => ({
            chave: i.chave,
            sessaoId: i.sessaoId,
            nome: i.nome,
            tamanho: i.tamanho,
            estado: i.estado,
            pct: i.pct,
            erro: i.erro,
          }));
        cache.set(sessaoId, l);
      }
      return l;
    },
    /** Muda a cada mudança da fila (para a tela buscar a lista do servidor de novo). */
    versao: () => versao,
    /** Esvazia a fila (testes). */
    limpar() {
      itens.clear();
      avisar();
    },
    assinar(o: () => void) {
      ouvintes.add(o);
      return () => void ouvintes.delete(o);
    },
  };
}
export type Gerenciador = ReturnType<typeof criarGerenciador>;

function guardadoPadrao() {
  try {
    return typeof localStorage === "undefined" ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

/** A fila do app (uma só, para todas as telas). */
export const envios = criarGerenciador({
  enviar: (...a) => enviarArquivo(...a),
  listar: listarBrutos,
  tirar: tirarBruto,
  guardado: guardadoPadrao(),
  travarTela: async () =>
    (await (
      globalThis.navigator as
        | (Navigator & { wakeLock?: { request(t: "screen"): Promise<Trava> } })
        | undefined
    )?.wakeLock?.request("screen")) ?? null,
});

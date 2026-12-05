// Envio do bruto direto do aparelho para o R2, em partes, com retomada. Roda no navegador.
// O servidor (/api/upload/*) cria o envio, assina cada parte e conclui; aqui só cortamos o arquivo e mandamos.
import type { MarcaTake } from "@/lib/gravacao/tentativas";

export const MENSAGEM_FALHA =
  "Não deu para enviar. Confira a internet e tente de novo.";
export const MENSAGEM_CANCELADO = "Envio cancelado.";

type Api = (acao: string, corpo: unknown) => Promise<unknown>;
type EnviarParte = (
  url: string,
  pedaco: Blob,
  aoProgresso: (bytes: number) => void,
  sinal?: AbortSignal,
) => Promise<string>;

export interface OpcoesEnvio {
  sessaoId: string;
  ordem: number;
  paralelo?: number;
  tentativas?: number;
  /** Parte sem nenhum progresso por esse tempo (ex.: Safari suspendeu a aba) é abortada e tentada de novo. */
  semProgressoMs?: number;
  aoProgredir?(enviados: number, total: number): void;
  api?: Api;
  enviarParte?: EnviarParte;
  esperar?: (ms: number) => Promise<void>;
  guardado?: Pick<Storage, "getItem" | "setItem" | "removeItem">;
  sinal?: AbortSignal;
  /** 07c2: esperado antes de cada parte (a fila pausa enquanto ela grava um take). */
  liberado?(): Promise<void>;
  /** 07c2: marca do take gravado pelo app, mandada no iniciar. */
  take?: MarcaTake;
}

export class ErroApi extends Error {
  constructor(
    readonly status: number,
    readonly erro: string,
  ) {
    super(`upload ${status} ${erro}`);
  }
}

export async function apiUpload(
  acao: string,
  corpo: unknown,
): Promise<unknown> {
  const resp = await fetch(`/api/upload/${acao}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(corpo),
  });
  const dados = (await resp.json().catch(() => ({}))) as { erro?: string };
  if (!resp.ok) throw new ErroApi(resp.status, dados.erro ?? "desconhecido");
  return dados;
}

const enviarParteXhr: EnviarParte = (url, pedaco, aoProgresso, sinal) =>
  new Promise((resolve, reject) => {
    if (sinal?.aborted) return reject(new Error("abortado"));
    const xhr = new XMLHttpRequest();
    const abortar = () => xhr.abort();
    const fim = () => sinal?.removeEventListener("abort", abortar);
    xhr.open("PUT", url);
    xhr.upload.onprogress = (e) => aoProgresso(e.loaded);
    xhr.onload = () => {
      fim();
      const etag = xhr.getResponseHeader("ETag");
      if (xhr.status >= 200 && xhr.status < 300 && etag) resolve(etag);
      else reject(new Error(`parte ${xhr.status}`));
    };
    xhr.onerror = () => {
      fim();
      reject(new Error("rede"));
    };
    xhr.onabort = () => {
      fim();
      reject(new Error("abortado"));
    };
    sinal?.addEventListener("abort", abortar, { once: true });
    xhr.send(pedaco);
  });

const esperarPadrao = (ms: number) =>
  new Promise<void>((r) => setTimeout(r, ms));
export const marcaDe = (
  sessaoId: string,
  f: Pick<File, "name" | "size" | "lastModified">,
) => `cs-envio:${sessaoId}:${f.name}:${f.size}:${f.lastModified}`;

function guardadoPadrao(): OpcoesEnvio["guardado"] {
  try {
    return typeof localStorage === "undefined" ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

/**
 * Envia o arquivo para a sessão. Guarda o id do envio no aparelho; se a internet cair ou a página fechar,
 * chamar de novo com o mesmo arquivo consulta o que o R2 já recebeu e manda só as partes que faltam.
 */
export async function enviarArquivo(
  arquivo: File,
  opcoes: OpcoesEnvio,
): Promise<{ brutoId: string }> {
  const api = opcoes.api ?? apiUpload;
  const enviarParte = opcoes.enviarParte ?? enviarParteXhr;
  const semProgressoMs = opcoes.semProgressoMs ?? 60_000;
  const esperar = opcoes.esperar ?? esperarPadrao;
  const guardado = opcoes.guardado ?? guardadoPadrao();
  const paralelo = Math.max(1, opcoes.paralelo ?? 4);
  const tentativas = Math.max(1, opcoes.tentativas ?? 5);
  const marca = marcaDe(opcoes.sessaoId, arquivo);
  const ler = (k: string) => {
    try {
      return guardado?.getItem(k) ?? null;
    } catch {
      return null;
    }
  };
  const gravar = (k: string, v: string | null) => {
    try {
      if (v === null) guardado?.removeItem(k);
      else guardado?.setItem(k, v);
    } catch {
      // Sem armazenamento (aba privada): envia do mesmo jeito, só não retoma.
    }
  };

  let brutoId = ler(marca);
  let tamanhoParte = 0;
  const feitas = new Map<number, string>();

  if (brutoId) {
    try {
      const est = (await api("estado", { brutoId })) as {
        status: string;
        tamanhoParte: number;
        partes: { n: number; etag: string; bytes: number }[];
      };
      if (est.status === "enviado") {
        gravar(marca, null);
        return { brutoId };
      }
      if (est.status === "enviando") {
        tamanhoParte = est.tamanhoParte;
        const total = Math.ceil(arquivo.size / tamanhoParte);
        for (const p of est.partes) {
          const esperado =
            p.n === total
              ? arquivo.size - (total - 1) * tamanhoParte
              : tamanhoParte;
          if (p.bytes === esperado) feitas.set(p.n, p.etag);
        }
      } else brutoId = null;
    } catch (e) {
      if (!(
        e instanceof Error &&
        "status" in e &&
        (e as ErroApi).status === 404
      ))
        throw new Error(MENSAGEM_FALHA);
      brutoId = null;
    }
    if (!brutoId) gravar(marca, null);
  }

  if (!brutoId) {
    const r = (await api("iniciar", {
      sessaoId: opcoes.sessaoId,
      nome: arquivo.name,
      tamanho: arquivo.size,
      tipo: arquivo.type,
      ordem: opcoes.ordem,
      ...(opcoes.take ? { take: opcoes.take } : {}),
    })) as { brutoId: string; tamanhoParte: number };
    brutoId = r.brutoId;
    tamanhoParte = r.tamanhoParte;
    gravar(marca, brutoId);
  }
  const id = brutoId;
  const total = Math.ceil(arquivo.size / tamanhoParte);
  const pedaco = (n: number) =>
    arquivo.slice(
      (n - 1) * tamanhoParte,
      Math.min(n * tamanhoParte, arquivo.size),
    );

  // Progresso: bytes das partes prontas + o andamento das que estão indo.
  const andamento = new Map<number, number>();
  let prontos = [...feitas.keys()].reduce((s, n) => s + pedaco(n).size, 0);
  const avisar = () =>
    opcoes.aoProgredir?.(
      Math.min(
        arquivo.size,
        prontos + [...andamento.values()].reduce((a, b) => a + b, 0),
      ),
      arquivo.size,
    );
  avisar();

  const cancelado = () => opcoes.sinal?.aborted === true;
  const fila = Array.from({ length: total }, (_, i) => i + 1).filter(
    (n) => !feitas.has(n),
  );
  let falhou = false;

  async function mandar(n: number): Promise<void> {
    for (let tentativa = 1; ; tentativa++) {
      if (cancelado() || falhou) return;
      await opcoes.liberado?.();
      if (cancelado()) return;
      try {
        const { urls } = (await api("assinar", {
          brutoId: id,
          partes: [n],
        })) as { urls: { n: number; url: string }[] };
        andamento.set(n, 0);
        // Vigia: sem progresso por semProgressoMs, aborta a parte (cai no catch e tenta de novo).
        const parte = new AbortController();
        let vigia = setTimeout(() => parte.abort(), semProgressoMs);
        const cancelarParte = () => parte.abort();
        opcoes.sinal?.addEventListener("abort", cancelarParte, { once: true });
        let etag: string;
        try {
          etag = await enviarParte(
            urls[0].url,
            pedaco(n),
            (b) => {
              clearTimeout(vigia);
              vigia = setTimeout(() => parte.abort(), semProgressoMs);
              andamento.set(n, b);
              avisar();
            },
            parte.signal,
          );
        } finally {
          clearTimeout(vigia);
          opcoes.sinal?.removeEventListener("abort", cancelarParte);
        }
        andamento.delete(n);
        feitas.set(n, etag);
        prontos += pedaco(n).size;
        avisar();
        return;
      } catch {
        andamento.delete(n);
        if (cancelado()) return;
        if (tentativa >= tentativas) {
          falhou = true;
          return;
        }
        await esperar(1000 * 2 ** (tentativa - 1));
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(paralelo, fila.length) }, async () => {
      for (let n = fila.shift(); n !== undefined; n = fila.shift())
        await mandar(n);
    }),
  );

  if (cancelado()) {
    gravar(marca, null);
    await api("cancelar", { brutoId: id }).catch(() => {});
    throw new Error(MENSAGEM_CANCELADO);
  }
  if (falhou || feitas.size !== total) throw new Error(MENSAGEM_FALHA);

  try {
    await api("concluir", {
      brutoId: id,
      partes: [...feitas]
        .sort((a, b) => a[0] - b[0])
        .map(([n, etag]) => ({ n, etag })),
    });
  } catch (e) {
    // Tamanho diferente: o servidor já descartou o envio; a próxima tentativa começa do zero.
    if (e instanceof ErroApi && e.status === 409) gravar(marca, null);
    throw new Error(MENSAGEM_FALHA);
  }
  gravar(marca, null);
  return { brutoId: id };
}

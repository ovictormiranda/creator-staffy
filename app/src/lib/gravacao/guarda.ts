// Guarda dos takes no próprio aparelho (07c2, abordagem A): cada tentativa vai sendo escrita no
// armazenamento do app (OPFS) enquanto ela grava, pedaço a pedaço, e só sai daqui depois de enviada.
// Cada pedaço é gravado e fechado na hora: se o app cair, o que já foi escrito continua lá.
import { nomeDoArquivo, type MarcaTake } from "./tentativas";

export interface Guardado {
  sessaoId: string;
  nome: string;
  marca: MarcaTake;
  formato: string;
  registrado: boolean;
}
export interface Escritor {
  escrever(pedaco: Blob): Promise<void>;
  fechar(m: Partial<MarcaTake>): Promise<File>;
  abortar(): Promise<void>;
}
type Info = Omit<Guardado, "sessaoId" | "nome">;
type Raiz = () => Promise<FileSystemDirectoryHandle>;
type Gravavel = { seek(p: number): Promise<void>; write(d: Blob | string): Promise<void>; close(): Promise<void> };
type ArquivoGravavel = FileSystemFileHandle & { createWritable(o?: { keepExistingData?: boolean }): Promise<Gravavel> };

const raizPadrao: Raiz = () => navigator.storage.getDirectory();

/** O aparelho deixa guardar takes? (OPFS com escrita fora de worker) */
export function suportaGuarda(): boolean {
  return (
    typeof navigator !== "undefined" &&
    typeof navigator.storage?.getDirectory === "function" &&
    typeof FileSystemFileHandle !== "undefined" &&
    "createWritable" in FileSystemFileHandle.prototype
  );
}

export function criarGuarda(raiz: Raiz = raizPadrao) {
  async function pasta(sessaoId: string, criar = true): Promise<FileSystemDirectoryHandle | null> {
    try {
      const takes = await (await raiz()).getDirectoryHandle("takes", { create: criar });
      return await takes.getDirectoryHandle(sessaoId, { create: criar });
    } catch {
      return null;
    }
  }
  async function escreverTudo(d: FileSystemDirectoryHandle, nome: string, conteudo: Blob | string) {
    const h = (await d.getFileHandle(nome, { create: true })) as ArquivoGravavel;
    const w = await h.createWritable();
    await w.write(conteudo);
    await w.close();
  }
  async function lerInfo(d: FileSystemDirectoryHandle, nome: string): Promise<Info | null> {
    try {
      const f = await (await d.getFileHandle(`${nome}.json`)).getFile();
      return JSON.parse(await f.text()) as Info;
    } catch {
      return null;
    }
  }

  return {
    async abrir(sessaoId: string, marca: MarcaTake, formato: string): Promise<Escritor> {
      const d = await pasta(sessaoId);
      if (!d) throw new Error("sem armazenamento");
      const nome = nomeDoArquivo(marca, formato);
      // a ficha nasce "incompleta": se o app cair, a tentativa aparece assim na volta
      await escreverTudo(d, `${nome}.json`, JSON.stringify({ marca: { ...marca, incompleta: true }, formato, registrado: false } satisfies Info));
      const h = (await d.getFileHandle(nome, { create: true })) as ArquivoGravavel;
      await (await h.createWritable()).close();
      let tamanho = 0;
      let fila = Promise.resolve();
      const naFila = (f: () => Promise<void>) => (fila = fila.then(f));
      return {
        escrever: (pedaco) =>
          naFila(async () => {
            const w = await h.createWritable({ keepExistingData: true });
            await w.seek(tamanho);
            await w.write(pedaco);
            await w.close();
            tamanho += pedaco.size;
          }),
        async fechar(m) {
          await fila;
          const info = (await lerInfo(d, nome)) ?? { marca, formato, registrado: false };
          const base: MarcaTake = { ...info.marca };
          delete base.incompleta;
          await escreverTudo(d, `${nome}.json`, JSON.stringify({ ...info, marca: { ...base, ...m } }));
          return h.getFile();
        },
        async abortar() {
          await fila.catch(() => {});
          await d.removeEntry(nome).catch(() => {});
          await d.removeEntry(`${nome}.json`).catch(() => {});
        },
      };
    },

    async listar(sessaoId: string): Promise<Guardado[]> {
      const d = await pasta(sessaoId, false);
      if (!d) return [];
      const nomes: string[] = [];
      for await (const h of (d as unknown as { values(): AsyncIterable<FileSystemHandle> }).values()) {
        if (h.kind === "file" && !h.name.endsWith(".json")) nomes.push(h.name);
      }
      const out: Guardado[] = [];
      for (const nome of nomes.sort()) {
        const info = await lerInfo(d, nome);
        if (info) out.push({ sessaoId, nome, ...info });
      }
      return out;
    },

    async arquivo(sessaoId: string, nome: string): Promise<File> {
      const d = await pasta(sessaoId, false);
      if (!d) throw new Error("não existe");
      return (await d.getFileHandle(nome)).getFile();
    },

    async marcar(sessaoId: string, nome: string, m: Partial<Pick<Guardado, "marca" | "registrado">>): Promise<void> {
      const d = await pasta(sessaoId, false);
      const info = d ? await lerInfo(d, nome) : null;
      if (!d || !info) return;
      await escreverTudo(d, `${nome}.json`, JSON.stringify({ ...info, ...m }));
    },

    async apagar(sessaoId: string, nome: string): Promise<void> {
      const d = await pasta(sessaoId, false);
      if (!d) return;
      await d.removeEntry(nome).catch(() => {});
      await d.removeEntry(`${nome}.json`).catch(() => {});
    },
  };
}

export type Guarda = ReturnType<typeof criarGuarda>;
export const guarda: Guarda = criarGuarda();

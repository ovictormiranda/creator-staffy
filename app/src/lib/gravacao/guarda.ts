// Guarda dos takes no próprio aparelho (07c2, abordagem A): cada tentativa vai sendo escrita no
// armazenamento do app (OPFS) enquanto ela grava, e só sai daqui depois de enviada. Cada pedaço de 1 s
// vira um arquivo próprio (gravado e fechado na hora): nada é reescrito, e se o app cair, o que já foi
// escrito continua lá. O take é montado (File de pedaços, sem copiar) na hora de ler.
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
type Info = Omit<Guardado, "sessaoId" | "nome"> & { criadoEm: number };
type Raiz = () => Promise<FileSystemDirectoryHandle>;
type Gravavel = {
  seek(p: number): Promise<void>;
  write(d: Blob | string): Promise<void>;
  close(): Promise<void>;
};
const entradas = (d: FileSystemDirectoryHandle) =>
  (d as unknown as { values(): AsyncIterable<FileSystemHandle> }).values();
type ArquivoGravavel = FileSystemFileHandle & {
  createWritable(o?: { keepExistingData?: boolean }): Promise<Gravavel>;
};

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
  async function pasta(
    sessaoId: string,
    criar = true,
  ): Promise<FileSystemDirectoryHandle | null> {
    try {
      const takes = await (
        await raiz()
      ).getDirectoryHandle("takes", { create: criar });
      return await takes.getDirectoryHandle(sessaoId, { create: criar });
    } catch {
      return null;
    }
  }
  async function escreverTudo(
    d: FileSystemDirectoryHandle,
    nome: string,
    conteudo: Blob | string,
  ) {
    const h = (await d.getFileHandle(nome, {
      create: true,
    })) as ArquivoGravavel;
    const w = await h.createWritable();
    await w.write(conteudo);
    await w.close();
  }
  async function lerInfo(
    d: FileSystemDirectoryHandle,
    nome: string,
  ): Promise<Info | null> {
    try {
      const f = await (await d.getFileHandle(`${nome}.json`)).getFile();
      return JSON.parse(await f.text()) as Info;
    } catch {
      return null;
    }
  }

  const parte = (nome: string, n: number) =>
    `${nome}.p${String(n).padStart(5, "0")}`;
  async function partes(
    d: FileSystemDirectoryHandle,
    nome: string,
  ): Promise<string[]> {
    const out: string[] = [];
    for await (const h of entradas(d))
      if (h.kind === "file" && h.name.startsWith(`${nome}.p`)) out.push(h.name);
    return out.sort();
  }
  async function montar(
    d: FileSystemDirectoryHandle,
    nome: string,
    info: Info,
  ): Promise<File> {
    const blobs: Blob[] = [];
    for (const p of await partes(d, nome))
      blobs.push(await (await d.getFileHandle(p)).getFile());
    return new File(blobs, nome, {
      type: info.formato.split(";")[0],
      lastModified: info.criadoEm,
    });
  }
  async function apagarTudo(d: FileSystemDirectoryHandle, nome: string) {
    for (const p of await partes(d, nome))
      await d.removeEntry(p).catch(() => {});
    await d.removeEntry(`${nome}.json`).catch(() => {});
  }

  return {
    async abrir(
      sessaoId: string,
      marca: MarcaTake,
      formato: string,
    ): Promise<Escritor> {
      const d = await pasta(sessaoId);
      if (!d) throw new Error("sem armazenamento");
      const nome = nomeDoArquivo(marca, formato);
      if (await lerInfo(d, nome)) throw new Error("já existe");
      const criadoEm = Date.now();
      // a ficha nasce "incompleta": se o app cair, a tentativa aparece assim na volta
      await escreverTudo(
        d,
        `${nome}.json`,
        JSON.stringify({
          marca: { ...marca, incompleta: true },
          formato,
          registrado: false,
          criadoEm,
        } satisfies Info),
      );
      let n = 0;
      let fila = Promise.resolve();
      return {
        escrever: (pedaco) =>
          (fila = fila.then(() => escreverTudo(d, parte(nome, ++n), pedaco))),
        async fechar(m) {
          await fila;
          const info = (await lerInfo(d, nome)) ?? {
            marca,
            formato,
            registrado: false,
            criadoEm,
          };
          const base: MarcaTake = { ...info.marca };
          delete base.incompleta;
          await escreverTudo(
            d,
            `${nome}.json`,
            JSON.stringify({ ...info, marca: { ...base, ...m } }),
          );
          return montar(d, nome, { ...info });
        },
        async abortar() {
          await fila.catch(() => {});
          await apagarTudo(d, nome);
        },
      };
    },

    async listar(sessaoId: string): Promise<Guardado[]> {
      const d = await pasta(sessaoId, false);
      if (!d) return [];
      const nomes: string[] = [];
      for await (const h of entradas(d))
        if (h.kind === "file" && h.name.endsWith(".json"))
          nomes.push(h.name.slice(0, -5));
      const out: Guardado[] = [];
      for (const nome of nomes.sort()) {
        const info = await lerInfo(d, nome);
        if (!info) continue;
        const { criadoEm: _c, ...resto } = info;
        void _c;
        out.push({ sessaoId, nome, ...resto });
      }
      return out;
    },

    async arquivo(sessaoId: string, nome: string): Promise<File> {
      const d = await pasta(sessaoId, false);
      const info = d ? await lerInfo(d, nome) : null;
      if (!d || !info) throw new Error("não existe");
      return montar(d, nome, info);
    },

    async marcar(
      sessaoId: string,
      nome: string,
      m: Partial<Pick<Guardado, "marca" | "registrado">>,
    ): Promise<void> {
      const d = await pasta(sessaoId, false);
      const info = d ? await lerInfo(d, nome) : null;
      if (!d || !info) return;
      await escreverTudo(d, `${nome}.json`, JSON.stringify({ ...info, ...m }));
    },

    async apagar(sessaoId: string, nome: string): Promise<void> {
      const d = await pasta(sessaoId, false);
      if (d) await apagarTudo(d, nome);
    },
  };
}

export type Guarda = ReturnType<typeof criarGuarda>;
export const guarda: Guarda = criarGuarda();

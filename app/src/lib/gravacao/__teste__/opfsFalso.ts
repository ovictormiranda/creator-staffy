// OPFS em memória para testes: só o que a guarda usa (diretórios, arquivos, createWritable com seek).
type No =
  | { tipo: "dir"; filhos: Map<string, No> }
  | { tipo: "arq"; dados: Uint8Array; mtime: number };

let relogio = 1_000;

function dir(
  no: Extract<No, { tipo: "dir" }>,
  nome: string,
): FileSystemDirectoryHandle {
  return {
    kind: "directory",
    name: nome,
    async getDirectoryHandle(n: string, o?: { create?: boolean }) {
      let f = no.filhos.get(n);
      if (!f) {
        if (!o?.create)
          throw Object.assign(new Error("não existe"), {
            name: "NotFoundError",
          });
        f = { tipo: "dir", filhos: new Map() };
        no.filhos.set(n, f);
      }
      if (f.tipo !== "dir") throw new Error("não é pasta");
      return dir(f, n);
    },
    async getFileHandle(n: string, o?: { create?: boolean }) {
      let f = no.filhos.get(n);
      if (!f) {
        if (!o?.create)
          throw Object.assign(new Error("não existe"), {
            name: "NotFoundError",
          });
        f = { tipo: "arq", dados: new Uint8Array(), mtime: relogio++ };
        no.filhos.set(n, f);
      }
      if (f.tipo !== "arq") throw new Error("não é arquivo");
      return arq(f, n);
    },
    async removeEntry(n: string) {
      if (!no.filhos.delete(n))
        throw Object.assign(new Error("não existe"), { name: "NotFoundError" });
    },
    async *values() {
      for (const [n, f] of no.filhos)
        yield f.tipo === "dir" ? dir(f, n) : arq(f, n);
    },
  } as unknown as FileSystemDirectoryHandle;
}

function arq(
  no: Extract<No, { tipo: "arq" }>,
  nome: string,
): FileSystemFileHandle {
  return {
    kind: "file",
    name: nome,
    async getFile() {
      return new File([no.dados.slice()], nome, { lastModified: no.mtime });
    },
    async createWritable(o?: { keepExistingData?: boolean }) {
      let buf = o?.keepExistingData ? no.dados.slice() : new Uint8Array();
      let pos = 0;
      return {
        async seek(p: number) {
          pos = p;
        },
        async write(d: Blob | string) {
          const b =
            typeof d === "string"
              ? new TextEncoder().encode(d)
              : new Uint8Array(await d.arrayBuffer());
          const novo = new Uint8Array(Math.max(buf.length, pos + b.length));
          novo.set(buf);
          novo.set(b, pos);
          buf = novo;
          pos += b.length;
        },
        async close() {
          no.dados = buf;
          no.mtime = relogio++;
        },
        async abort() {},
      };
    },
  } as unknown as FileSystemFileHandle;
}

export function opfsFalso() {
  const raiz: No = { tipo: "dir", filhos: new Map() };
  return {
    raiz: async () => dir(raiz as Extract<No, { tipo: "dir" }>, ""),
    arvore: raiz,
  };
}

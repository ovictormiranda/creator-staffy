import { criarGuarda } from "./guarda";
import { opfsFalso } from "./__teste__/opfsFalso";
import type { MarcaTake } from "./tentativas";

const S = "sessao-1";
const M: MarcaTake = {
  jeito: 1,
  cenario: 1,
  parte: "gancho",
  k: "g3",
  n: "G3",
  tentativa: 1,
  boa: false,
};
const texto = async (f: File) =>
  new TextDecoder().decode(await f.arrayBuffer());

describe("guarda dos takes no aparelho", () => {
  it("grava os pedaços em ordem e fecha a tentativa completa", async () => {
    const g = criarGuarda(opfsFalso().raiz);
    const e = await g.abrir(S, M, "video/mp4");
    await e.escrever(new Blob(["aa"]));
    await e.escrever(new Blob(["bb"]));
    await e.escrever(new Blob(["cc"]));
    const f = await e.fechar({ duracaoS: 9, largura: 2160 });
    expect(f.name).toBe("c1-gancho-G3-t1.mp4");
    expect(await texto(f)).toBe("aabbcc");
    const [x] = await g.listar(S);
    expect(x).toEqual({
      sessaoId: S,
      nome: "c1-gancho-G3-t1.mp4",
      formato: "video/mp4",
      registrado: false,
      marca: { ...M, duracaoS: 9, largura: 2160 },
    });
    expect(await texto(await g.arquivo(S, x.nome))).toBe("aabbcc");
  });

  it("sem fechar (o app caiu), fica como incompleta com o que já foi escrito", async () => {
    const g = criarGuarda(opfsFalso().raiz);
    const e = await g.abrir(S, M, "video/mp4");
    await e.escrever(new Blob(["aa"]));
    const [x] = await g.listar(S);
    expect(x.marca.incompleta).toBe(true);
    expect(await texto(await g.arquivo(S, x.nome))).toBe("aa");
  });

  it("marcar persiste, apagar tira os dois arquivos, outra sessão não vê", async () => {
    const o = opfsFalso();
    const g = criarGuarda(o.raiz);
    const e = await g.abrir(S, M, "video/mp4");
    await e.fechar({});
    await g.marcar(S, "c1-gancho-G3-t1.mp4", {
      registrado: true,
      marca: { ...M, boa: true },
    });
    const [x] = await criarGuarda(o.raiz).listar(S);
    expect(x.registrado).toBe(true);
    expect(x.marca.boa).toBe(true);
    expect(await g.listar("outra")).toEqual([]);
    await g.apagar(S, x.nome);
    expect(await g.listar(S)).toEqual([]);
  });

  it("abortar apaga a tentativa", async () => {
    const g = criarGuarda(opfsFalso().raiz);
    const e = await g.abrir(S, M, "video/mp4");
    await e.escrever(new Blob(["aa"]));
    await e.abortar();
    expect(await g.listar(S)).toEqual([]);
  });

  it("escritas que chegam juntas saem na ordem", async () => {
    const g = criarGuarda(opfsFalso().raiz);
    const e = await g.abrir(S, M, "video/mp4");
    await Promise.all(
      ["1", "2", "3", "4"].map((p) => e.escrever(new Blob([p]))),
    );
    expect(await texto(await e.fechar({}))).toBe("1234");
  });

  it("cada pedaço vira um arquivo próprio (sem reescrever os anteriores) e o take é montado na hora de ler", async () => {
    const o = opfsFalso();
    const g = criarGuarda(o.raiz);
    const e = await g.abrir(S, M, "video/mp4");
    await e.escrever(new Blob(["aa"]));
    await e.escrever(new Blob(["bb"]));
    const f = await e.fechar({});
    const takes = (
      o.arvore as {
        filhos: Map<
          string,
          { filhos: Map<string, { filhos: Map<string, unknown> }> }
        >;
      }
    ).filhos
      .get("takes")!
      .filhos.get(S)!.filhos;
    expect([...takes.keys()].sort()).toEqual([
      "c1-gancho-G3-t1.mp4.json",
      "c1-gancho-G3-t1.mp4.p00001",
      "c1-gancho-G3-t1.mp4.p00002",
    ]);
    expect(await texto(f)).toBe("aabb");
    const de_novo = await g.arquivo(S, f.name);
    expect(de_novo.lastModified).toBe(f.lastModified);
    expect(de_novo.size).toBe(4);
  });

  it("não abre por cima de uma tentativa que já existe", async () => {
    const g = criarGuarda(opfsFalso().raiz);
    await (await g.abrir(S, M, "video/mp4")).fechar({});
    await expect(g.abrir(S, M, "video/mp4")).rejects.toThrow("já existe");
  });
});

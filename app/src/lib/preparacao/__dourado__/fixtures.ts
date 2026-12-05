import type { Curadoria, RoteiroProduto } from "../tipos";

const g = (i: number) => ({
  tipo: "Tipo " + (i % 3),
  texto: `Gancho ${i}`,
  headline: `H${i}`,
  acao: `ação ${i}`,
  ref: "@ref",
  link: "",
  origem: "roteiro",
});

/** Roteiro de produto no formato do protótipo: 20 ganchos, 10 alternativos, 14 módulos (1 obrigatório), 6 + 2 CTAs. */
export function roteiroExemplo(): RoteiroProduto {
  return {
    nome: "Blusa canelada",
    nicho: "Moda",
    contexto: ["Tecido canelado.", "Veste bem."],
    ganchos: Array.from({ length: 20 }, (_, i) => g(i + 1)),
    ganchos_alt: Array.from({ length: 10 }, (_, i) => g(i + 101)),
    modulos: [
      ...Array.from({ length: 13 }, (_, i) => ({
        texto: `Módulo ${i + 1}`,
        obrig: false,
      })),
      { texto: 'Tamanhos (obrigatório): "Veste do P ao GG."', obrig: true },
    ],
    ctas: ["CTA 1", "CTA 2", "CTA 3", "CTA 4", "CTA 5", "CTA 6"],
    ctas_alt: ["CTA alt 1", "CTA alt 2"],
    formatos: [
      {
        k: "tryon",
        gancho: {
          texto: "Vestindo agora",
          headline: "Provador",
          acao: "veste",
        },
        roteiro: [
          { cena: "Antes", o_que: "roupa do dia", seg: 3 },
          { cena: "Depois", o_que: "com a peça", seg: 5 },
        ],
      },
      {
        k: "tutorial",
        gancho: { texto: "Três jeitos", headline: "3 jeitos", acao: "conta" },
        roteiro: [{ cena: "Promessa", o_que: "3 jeitos", seg: 3 }],
      },
    ],
    origem: "curadoria",
  };
}

export function curadoriaExemplo(): Curadoria {
  return {
    exemplos: Array.from({ length: 20 }, (_, i) => ({
      t: "Tipo",
      g: `exemplo ${i}`,
      h: `h ${i}`,
    })),
    modulosBase: [
      'Base 1: "a"',
      'Base 2: "b"',
      'Tamanhos (obrigatório): "P ao GG"',
    ],
    templates: [],
    ctax: ["Carrinho 1", "Carrinho 2"],
    formatos: {
      tryon: {
        nome: "Provador / vestindo",
        tipo: "ambos",
        desc: "Ela veste a peça.",
        como: "Comece com a roupa do dia.",
      },
      tutorial: {
        nome: "Tutorial",
        tipo: "unico",
        desc: "Jeitos de usar.",
        como: "Mostre 3 jeitos.",
      },
    },
  };
}

/** Estado global do protótipo (P e DATA) com o produto "p1". */
export function mundoProtipo() {
  const r = roteiroExemplo();
  const c = curadoriaExemplo();
  return {
    P: { p1: { id: "p1", ...structuredClone(r) } },
    DATA: { modulos_base: { Moda: c.modulosBase }, formatos: c.formatos },
    agora: 1_000_000,
  };
}

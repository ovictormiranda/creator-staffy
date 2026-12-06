import type { Curadoria } from "./tipos";

/** 18: a tela da sessão não usa os exemplos; o banco de ganchos (centenas de itens) não vai para o celular. */
export function curadoriaParaCliente(c: Curadoria): Curadoria {
  return { ...c, exemplos: [], exemplosDeTodos: [] };
}

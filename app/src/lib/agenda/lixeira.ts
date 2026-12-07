// 20: compromisso de produto que foi para a lixeira some da agenda e não avisa mais.
export function semProdutoNaLixeira<T extends { produto_id: string | null }>(linhas: T[], naLixeira: Set<string>): T[] {
  return linhas.filter((l) => !l.produto_id || !naLixeira.has(l.produto_id));
}

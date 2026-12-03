/** Com mais de uma edição: qual está aberta e links para as outras. */
export function SeletorEdicao({ edicoes, atual }: { edicoes: { chave: string; numero: number }[]; atual: string | null }) {
  if (edicoes.length < 2) return null;
  const aberta = edicoes.find((e) => e.chave === atual) ?? edicoes.at(-1)!;
  return (
    <nav className="rev-edicoes" aria-label="Edições">
      <b className="body-sm">
        Edição {aberta.numero} de {edicoes.length}
      </b>
      {edicoes
        .filter((e) => e.chave !== aberta.chave)
        .map((e) => (
          <a key={e.chave} className="cs-btn cs-btn-ghost cs-btn-sm" href={`?edicao=${e.chave}`}>
            Ver Edição {e.numero}
          </a>
        ))}
    </nav>
  );
}

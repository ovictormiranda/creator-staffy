"use client";

/** Para onde a gravação anda (10): cenário no topo da tela e uma barra de takes acima da base. */
export type Ida = "cenario-" | "cenario+" | "parte-" | "parte+" | "anterior" | "proximo";

interface Props {
  gravando: boolean;
  aoIr(a: Ida): void;
}

const Botao = ({ rotulo, ida, txt, gravando, aoIr, classe }: Props & { rotulo: string; ida: Ida; txt: string; classe?: string }) => (
  <button type="button" className={classe} aria-label={rotulo} disabled={gravando} onClick={() => aoIr(ida)}>
    {txt}
  </button>
);

export function CenarioTopo({ cenario, ...p }: Props & { cenario: number }) {
  return (
    <span className="gravar-cenario" role="group" aria-label="Cenário">
      <Botao {...p} rotulo="Cenário anterior" ida="cenario-" txt="◀" />
      <span>Cenário {cenario}</span>
      <Botao {...p} rotulo="Próximo cenário" ida="cenario+" txt="▶" />
    </span>
  );
}

export function BarraNavegacao(p: Props) {
  return (
    <nav className="gravar-nav" aria-label="Takes">
      <Botao {...p} rotulo="Take anterior" ida="anterior" txt="⏮ Anterior" />
      <span className="gravar-nav-parte">
        <Botao {...p} rotulo="Parte anterior" ida="parte-" txt="◀" />
        <small>Parte</small>
        <Botao {...p} rotulo="Próxima parte" ida="parte+" txt="▶" />
      </span>
      <Botao {...p} rotulo="Próximo take" ida="proximo" txt="Próximo ⏭" classe="gravar-nav-prox" />
    </nav>
  );
}

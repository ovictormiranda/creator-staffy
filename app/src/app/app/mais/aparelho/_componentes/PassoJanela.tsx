"use client";

import { Button } from "@/design-system";
import type { Janela, RespostaJanela, RespostaNumero } from "@/lib/aparelho/tipos";

interface Props {
  suporta: boolean;
  janela: Janela | null;
  abrindo: boolean;
  aoAbrir(): void;
  aoResponder(m: { resposta?: RespostaJanela; numero?: RespostaNumero }): void;
}

const RESPOSTAS: [RespostaJanela, string][] = [["ficou", "Ficou"], ["sumiu", "Sumiu ao gravar"], ["nem_apareceu", "Nem apareceu"]];
const NUMEROS: [RespostaNumero, string][] = [["sim", "Sim"], ["parou", "Parou"], ["nao_reparei", "Não reparei"]];

/** Passo 3: a janelinha por cima do app Câmera. Só a pessoa vê se ela ficou; o app mede o resto. */
export function PassoJanela({ suporta, janela, abrindo, aoAbrir, aoResponder }: Props) {
  if (!suporta) return <p className="body-sm aparelho-res">Este aparelho não abre a janelinha flutuante.</p>;
  if (janela?.estado === "erro") {
    return (
      <>
        <p className="body-sm aparelho-res">A janelinha não abriu{janela.erro ? ` (${janela.erro})` : ""}.</p>
        <Button variant="secondary" size="auto" onClick={aoAbrir} disabled={abrindo}>
          Tentar de novo
        </Button>
      </>
    );
  }
  if (!janela?.abriu) {
    return (
      <Button variant="secondary" size="auto" onClick={aoAbrir} disabled={abrindo}>
        Abrir a janelinha
      </Button>
    );
  }
  return (
    <div className="aparelho-janela">
      <ol className="body-sm aparelho-instrucoes">
        <li>Toque numa seta da janelinha.</li>
        <li>Saia daqui, abra o app Câmera e grave uns 10 s (frontal, como você grava).</li>
        <li>Volte aqui e responda.</li>
      </ol>
      <p className="body-sm">A janelinha ficou por cima enquanto você gravava?</p>
      <div className="aparelho-opcoes" role="group" aria-label="A janelinha ficou?">
        {RESPOSTAS.map(([v, t]) => (
          <button key={v} type="button" className={`cs-btn cs-btn-secondary ${janela.resposta === v ? "app-opcao-atual" : ""}`} aria-pressed={janela.resposta === v} onClick={() => aoResponder({ resposta: v })}>
            {t}
          </button>
        ))}
      </div>
      <p className="body-sm">O número da janelinha continuou mudando?</p>
      <div className="aparelho-opcoes" role="group" aria-label="O número continuou?">
        {NUMEROS.map(([v, t]) => (
          <button key={v} type="button" className={`cs-btn cs-btn-secondary ${janela.numero === v ? "app-opcao-atual" : ""}`} aria-pressed={janela.numero === v} onClick={() => aoResponder({ numero: v })}>
            {t}
          </button>
        ))}
      </div>
    </div>
  );
}

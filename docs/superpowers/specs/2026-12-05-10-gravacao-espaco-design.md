# Creator Staffy — 10: tela de gravação com espaço entre os botões

## Por quê
Feedback da Vanessa (via Victor, 05/12): gravando pelo app, a tela "ficou um pouco tumultuada" — os botões do bloco do roteiro são pequenos e colados, e ao tocar num ela acaba tocando no outro. Ela também quer aumentar o tamanho do texto do roteiro.

## Objetivos
- Menos toques errados: controles distribuídos pela tela, alvos de pelo menos 44 × 44 px e pelo menos 12 px entre eles.
- Tamanho do texto ajustável (lupas), nos modos Parado e Teleprompter.

## Não é objetivo
- Pinça para zoom (Victor: basta o botão de lupa; a pinça brigaria com o zoom da página e o arrastar do bloco).
- Mudar a lógica de gravação, de tentativas, de envio ou a ordem dos takes.

## Anti-objetivos
- O bloco do roteiro crescer a ponto de cobrir boa parte da câmera.
- Um toque a mais por take (controles escondidos em menu).

## Abordagens
- **Escolhida (Victor aprovou): redistribuir em três áreas.** Cenário no topo da tela; o bloco só com o texto e seus ajustes; uma barra de navegação acima da base.
- Descartada: só aumentar os botões dentro do bloco — ele cobriria metade da câmera.
- Descartada: esconder controles num menu — um toque a mais a cada take.

## Como fica
```
│ ● gravando · ↑ 2      [◀ Cenário 2 ▶] │  topo
│  ┌─ Gancho · 3 de 16 ─────────────┐  │
│  │ [Parado][Teleprompter] [🔍−][🔍+]│  │  bloco (arrastável, como hoje)
│  │  texto                         │  │
│  │  Velocidade  [−] [Pausar] [+]  │  │  só no teleprompter
│  └────────────────────────────────┘  │
│ [⏮ Anterior]  [◀ Parte ▶]  [Próximo ⏭]│  barra de navegação
│  [Terminei]       ( ● )   [Tentativas]│  base (como hoje)
```
- **Topo:** à esquerda o status de hoje (gravando / câmera, enviando N); à direita o controle de cenário "◀ Cenário N ▶" (Cenário anterior / Próximo cenário).
- **Bloco do roteiro:** título "<Parte> · n de total" (sem o cenário, que foi para o topo), Parado / Teleprompter, lupas "Diminuir texto" / "Aumentar texto", o texto; no teleprompter, a linha "Velocidade − Pausar +". Continua arrastável pelo título.
- **Lupas:** 6 tamanhos (de um pouco menor que o atual até quase o dobro), guardados no aparelho. No teleprompter a janela cresce junto (mostra sempre ~5 linhas).
- **Barra de navegação:** Take anterior, Parte anterior / Próxima parte, Próximo take — acima da base, separados.
- **Durante a gravação:** os controles de navegação (cenário, parte, take) aparecem apagados, como já ficam desligados hoje.
- Os nomes acessíveis dos botões de hoje não mudam (os testes continuam valendo).

## Restrições
- Mesmo design system e tela (`app/app/sessao/_componentes/gravar/`), só app (sem banco, sem worker). Componentes até 350 linhas.
- iPhone e iPad, retrato; respeitar as áreas seguras (`env(safe-area-inset-*)`).
- `npm run build` no Mac antes do push (lição da 09: CSS não passa pelos testes).

## Para quem constrói
- Valores exatos dos 6 tamanhos e da altura da janela do teleprompter; onde a barra fica no iPad (mesma posição, largura limitada).

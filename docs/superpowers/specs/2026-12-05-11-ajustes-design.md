# Creator Staffy — 11: ajustes (modo padrão, pendências da 09/10 e leitura acima de 1000 linhas)

## Por quê
Victor (05/12): juntar num plano só o modo padrão da sessão, os pontos menores que ficaram das revisões da 09 e da 10 e a leitura do Estúdio acima de 1000 linhas.

## O que entra
1. **Modo padrão:** sessão nova começa com 1 cenário e modo "mesmo" (tudo no mesmo canto — o jeito que a Vanessa prefere); ela pode mudar no plano. *(chamada minha: "modo mesmo como padrão" = 1 cenário já escolhido; confirmar com o Victor)*
2. **Mentora só lê:** na folha da Curadoria e nas edições do produto, o botão de ação vira "Ver" para a mentora (mesmo destino, telas só leitura).
3. **Fotos:** uma foto que não dá para ler não impede as outras de irem para a IA; se alguma foto não subir no cadastro, a página do produto avisa ("N fotos não subiram") e ganha "Adicionar foto" (até 3, mesma rota e redução).
4. **Contagem da Curadoria** inclui as sessões de teste quando "Mostrar sessões de teste" está ligado.
5. **Gravação:** rótulos da barra de takes cabem no iPhone de 375 px sem quebrar; "Terminei" e "Tentativas" desligados ficam apagados.
6. **Fonte:** `font:` abreviado com `inherit` (o navegador ignora) corrigido em todo o app (capa vazia do Acervo, bolinhas da revisão), com um teste que lê todos os CSS.
7. **Teste do StreakBadge** com data fixa (falhava perto da meia-noite no fuso de São Paulo).
8. **Leitura acima de 1000 linhas:** o Supabase devolve no máximo 1000 linhas por pedido; Estúdio, Produtos, página do produto e o resumo das sessões passam a ler em páginas (`lerTudo`, como o Acervo já faz).

## Não é objetivo
Mudar telas além do descrito; mudar o banco.

## Abordagens
Um plano só com uma tarefa por item (Victor pediu). Paginação: reaproveitar `lerTudo` do Acervo (alternativa descartada: paginar na tela — mudaria a regra das etapas, que precisa de todas as sessões para contar).

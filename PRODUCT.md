# Produto

Spec completo: `docs/superpowers/specs/2026-11-29-creator-staffy-fase1-design.md`.

## Problema
A Vanessa (creator de moda no TikTok Shop) usa um protótipo que roda dentro do claude.ai com o login do Victor. A edição e a multiplicação dos vídeos dependem do Victor e do Mac dele, o bruto vai por AirDrop e o espaço para vídeos é de 1 GB.

## Público
Mulheres creators de TikTok Shop, no Brasil primeiro. Primeira usuária: Vanessa. Depois, as mentoradas dela e outras creators.

## Fase 1: objetivos
1. Paridade com o protótipo atual (todas as telas e fluxos), no design system oficial.
2. Login próprio; dados no Postgres com RLS por creator.
3. Envio do bruto original (1–3 GB) pelo iPhone/iPad.
4. Multiplicação disparada pelo app, sem operador (Claude nos pontos de decisão).
5. Migração completa e conferida dos dados atuais.
6. Site público mínimo (produto, contato, privacidade, termos, callback do TikTok).

## Não-objetivos
Curadoria automática de produtos novos; API do TikTok Shop; planos e cobrança; painel da mentora (só o modelo de dados); atualização automática do caderno de aprendizados; vídeos curtos sem fala; offline completo; app nativo.

## Anti-objetivos (falhou mesmo que funcione)
- Vídeo com áudio fora de sincronia, corte no meio de palavra ou qualidade pior que a do Mac chega à revisão.
- Qualquer dado do protótipo se perde.
- Um segredo aparece no front, no git ou no chat.
- A Vanessa precisa pedir algo ao Victor no dia a dia (exceto "precisa de ajuda" e curadoria profunda).
- O fluxo dela depende de outra ferramenta além do TikTok e do Creator Staffy.

## Critérios de aceite da fase 1
- Ela faz uma sessão inteira (agenda → roteiro → gravação → envio → gerar → revisar → baixar) sem o Victor.
- Uma sessão de ~8 min de bruto fica pronta em até 1 hora.
- Contagens da migração batem coleção a coleção.
- Testes de referência do worker passam (bordas ≤ 0,07 s do corte dela, `sync` = 0, −14 LUFS ± 1).

## Glossário
- **Gancho:** primeira frase do vídeo (+ headline na tela + ação do 1º segundo).
- **Módulo:** bloco de corpo com 1 atributo do produto (5–8 s), autossuficiente. O **módulo de tamanhos** entra em todo vídeo de Moda e Fitness.
- **CTA:** chamada final leve ("deixei no carrinho laranja").
- **Multiplicação:** combinar ganchos × módulos × CTAs de uma gravação em dezenas de vídeos.
- **Cenário:** canto ou ambiente da gravação. Modos: mesmo, troca, aleatório, misturar.
- **Curadoria:** a etapa de montar o roteiro do produto (ganchos, módulos e CTAs), com a IA ou à mão. Era chamada de "preparação".
- **Curadoria profunda:** a análise dos vídeos virais do produto feita à mão pelo Victor, para tirar ganchos e formatos.
- **Etapas de uma gravação:** Curadoria → Gravação → Edição → Revisão → Finalizado (revisão concluída, postado ou não).
- **DNA / caderno de aprendizados:** o registro do jeito dela, que orienta as próximas sugestões.
- **Arquivar:** tirar o vídeo do app depois de baixado, mantendo capa, nome e textos.

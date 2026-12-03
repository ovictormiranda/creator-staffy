# Creator Staffy — plano 07c0: teste do aparelho

Data: 02/12/2026 · Autor: Victor (com o Claude, sessão de brainstorming) · Status: rascunho para aprovação

## 1. Intenção

Antes da câmera no app (07c2) e do roteiro flutuante sobre o app Câmera (07c3), cada pessoa abre **Mais → Testar meu aparelho** no próprio celular e, em uns 2 minutos, o app descobre e salva o que aquele aparelho consegue: qualidade real da câmera frontal, gravação pelo navegador, e se a janelinha flutuante fica por cima do app Câmera enquanto ela grava. O Victor vê os resultados de todo mundo em Mais. A mesma checagem vira a peça que o 07c2 e o 07c3 usam para só mostrar os jeitos de gravar que o aparelho aguenta.

Decisões do Victor (02/12): o 07c2 e o 07c3 são construídos completos agora, na ordem 07c0 → 07c2 → 07c3; nada é testado no iPhone até a bateria final, em que a Vanessa (e as creators de teste) fazem tudo de uma vez. Até lá vale o teste no staging. Todas as creators de teste terão login. Alvo: iPhone; Android quando o aparelho suportar.

## 2. Metas, não metas e antimetas

**Metas**
- **Passo 1, câmera frontal:** pede a melhor qualidade (ideal 3840×2160 a 60 qps, com recuo automático) e anota o que o aparelho entregou (`getSettings`) e o máximo que diz aceitar (`getCapabilities`, quando existir): resolução e quadros por segundo. Mostra a imagem espelhada como prévia.
- **Passo 2, gravação:** escolhe o melhor formato aceito (MP4/H.264 primeiro), grava uma amostra de 10 s com som, mostra para a pessoa assistir e anota formato, resolução real do arquivo (`videoWidth/videoHeight` ao reproduzir), duração, tamanho e taxa (bytes × 8 / duração). A amostra não sobe para a nuvem.
- **Passo 3, janela flutuante:** abre uma janelinha (vídeo em picture-in-picture desenhado num canvas) com um roteiro de exemplo: "Cenário 1 · Gancho 1", um texto e um contador que muda a cada segundo. A tela pede: tocar ⏭ na janelinha uma vez, abrir o app Câmera, gravar 10 s e voltar. O app registra sozinho: se a janela abriu, se ainda estava aberta ao voltar, quanto tempo a pessoa ficou fora e quais botões da janelinha responderam (via Media Session: próxima/anterior, avançar/voltar segundos, tocar/pausar — o iPhone costuma mostrar só tocar/pausar e ±segundos; o teste anota quais chegaram, porque é por eles que o 07c3 vai trocar de parte). A instrução pede "toque numa seta da janelinha", seja qual for. A pessoa responde duas perguntas: "A janelinha ficou por cima enquanto você gravava?" (Ficou / Sumiu ao gravar / Nem apareceu) e "O número continuou mudando?" (Sim / Parou / Não reparei).
- **Junto:** sistema e versão (do user agent), navegador, se está no app instalado na tela inicial (standalone) ou no Safari, tamanho da tela, espaço livre estimado, se o aparelho deixa a tela acesa (Wake Lock).
- **Enviar resultado:** salva um teste por envio, ligado à pessoa e à creator em uso. Pode repetir quantas vezes quiser; vale o mais recente por pessoa e aparelho. **Aparelho** = um identificador aleatório guardado no próprio aparelho (`localStorage`, criado no primeiro teste) + o rótulo legível. Safari e app instalado no mesmo iPhone contam como aparelhos diferentes (de fato se comportam diferente); se o identificador se perder, o próximo teste vira um aparelho novo.
- **Testes dos aparelhos** (Mais, só operador da creator em uso, como Brutos para editar; o Victor troca a creator para ver cada uma): uma linha por pessoa e aparelho com a data e o resumo em selos (ex.: "câmera 1080p60 · grava MP4 · janela ficou · número parou"), com o detalhe abrindo ao tocar.
- **Peça reutilizável** para o 07c2/07c3: funções puras que, a partir de um resultado, dizem o formato de gravação, as restrições da câmera e quais jeitos de gravar oferecer. Regra de `jeitosDeGravar(aoVivo, salvo)`:
  - jeito 3 (roteiro em outra tela): sempre.
  - jeito 1 (câmera no app): quando a checagem ao vivo mostra câmera e gravador disponíveis (`getUserMedia` + `MediaRecorder` com algum formato aceito). Não depende do teste salvo; o 07c2 usa a melhor qualidade que conseguir.
  - jeito 2 (app Câmera + janelinha): quando a checagem ao vivo mostra janela flutuante disponível **e** o último teste salvo deste aparelho não disse "Sumiu ao gravar" nem "Nem apareceu". Sem teste salvo, aparece com a dica "Ainda não testado neste aparelho" e um link para o teste.

**Não metas**
- Câmera no app (07c2) e roteiro flutuante de verdade (07c3).
- Subir a amostra; medir qualidade por inspeção automática da imagem.
- Teste automático no iPhone; o teste real é a bateria final.

**Antimetas**
- Deixar a câmera ou o microfone ligados depois do teste (toda faixa é parada ao sair do passo e da tela).
- Um passo que falha travar o teste: cada passo anota "não suportado"/erro e o próximo segue.
- Expor resultado de uma pessoa para outra que não seja o operador da mesma creator.

## 3. Restrições

- Next.js 16 / React 19 / Supabase como o resto do app; rota no padrão `POST /api/<área>/<ação>` com Zod e deps injetáveis.
- **Cabeçalho de permissões:** hoje o site manda `Permissions-Policy: camera=(), microphone=()`, o que bloqueia a câmera em todo o app. Só dentro de `/app` passa a `camera=(self), microphone=(self)` (o teste e as telas de gravação do 07c2 ficam ali); login, páginas públicas e o resto continuam bloqueados, e geolocalização continua bloqueada em tudo.
- Nenhum segredo novo; sem R2 nesta parte.
- Funciona no Safari e no app instalado (standalone); nenhum passo depende de recurso só do Chrome.
- Textos em português do Brasil, no tom do app.

## 4. Abordagens

O Victor escolheu construir 07c0, 07c2 e 07c3 completos agora, com teste no iPhone só na bateria final (a alternativa — 07c3 só como protótipo até o iPhone confirmar — foi descartada por ele). Para esta parte:
1. **Página dentro do app, com login e resultado salvo (escolhida).** Reaproveita sessão, papel e a tela Mais; o resultado vira dado que o 07c2/07c3 leem.
2. Página pública sem login, resultado mandado por código. Descartada: todas terão login.
3. Só a checagem automática, sem página. Descartada: o passo 3 precisa da pessoa trocar de app e contar o que viu.

## 5. Desenho

**Banco:** tabela `testes_aparelho` (`id`, `creator_id`, `user_id`, `aparelho` texto curto — rótulo derivado do user agent, ex. "iPhone · iOS 18.2 · Safari" —, `resultado` jsonb, `criado_em`). RLS: inserir só como a própria pessoa e numa creator de que é membro; ler a própria linha, ou todas da creator se for operador dela. Sem update/delete pelo app.

**Rota:** `POST /api/aparelho/salvar` com o resultado validado por Zod (campos conhecidos, tamanhos limitados; texto livre só o user agent, até 300 caracteres).

**Biblioteca (`lib/aparelho/`):** `capacidades.ts` (puro: `restricoesDaCamera()`, `escolherFormato(aceita)`, `rotuloDoAparelho(ua, standalone)`, `resumo(resultado)` → selos, `jeitosDeGravar(resultado | null)` → quais jeitos oferecer; sem resultado, oferece o que a checagem rápida ao vivo indicar), `medir.ts` (navegador: abrir câmera, gravar amostra, janela flutuante; cada função devolve resultado ou erro, sempre parando as faixas).

**Tela:** `app/mais/aparelho/page.tsx` com os três passos em sequência (cada um com estado: esperando, rodando, ok, não suportado, erro) e "Enviar resultado"; botão "Testar meu aparelho" em Mais; seção "Testes dos aparelhos" em Mais para o operador.

```
Testar meu aparelho
1. Câmera frontal   ✓ até 1920×1080 a 60 qps
2. Gravação         ✓ MP4 · amostra de 10 s (ver) · 1080p · 12 Mb/s
3. Janela flutuante ▶ Abrir a janelinha → toque ⏭ nela, abra o app Câmera,
                      grave 10 s e volte aqui
   A janelinha ficou por cima enquanto você gravava?
   [Ficou]  [Sumiu ao gravar]  [Nem apareceu]
   O número continuou mudando?  [Sim]  [Parou]  [Não reparei]
                                      [Enviar resultado]
```

## 6. Testes

- Unidade: `capacidades.ts` (formato preferido, rótulo, resumo, jeitos) e `medir.ts` com câmera, gravador e picture-in-picture falsos (inclusive "não suportado" e erro de permissão, e faixas paradas sempre).
- Rota: validação e papéis; banco: RLS (própria pessoa, operador da creator, mentora e de fora não leem).
- Tela: passos em sequência, passo que falha não trava, envio, lista do operador.
- Staging (navegador do Mac): passos 1 e 2 com a câmera do computador, abertura da janelinha; o comportamento com o app Câmera fica para a bateria do iPhone.

## 7. Fica com quem constrói

Decisões do Claude no desenho (conferir): regra de `jeitosDeGravar`, identificador do aparelho no `localStorage`, operador vendo só a creator em uso, câmera liberada só em `/app`, registro de todos os botões da janelinha. Também com quem constrói: textos finos das instruções, o desenho da janelinha de exemplo, a ordem das restrições de recuo da câmera, o layout da lista do operador.

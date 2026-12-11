# 29 — Ajustes pequenos (amostras 24 e conferência 26)

Ajustes soltos que ficaram da revisão; um jeito sensato para cada (Victor aprovou em 11/12). Sem migração.

1. **Curadoria anterior sem duplicar.** "Usar a curadoria de dd/mm" grava a cópia com `copia_de: <id do roteiro>` no
   conteúdo. A lista do ciclo novo ignora roteiros que são cópia e mostra as originais com a data delas.
2. **"Postei vídeo"/"Fiz live" com desfazer no Estúdio.** A entrega devolve o id; o card mostra o aviso
   "Vídeo registrado." / "Live registrada." com "Desfazer" (o mesmo desfazer que já existe).
3. **Entrega de amostra confere o produto.** `amostraId` de outro produto → 404 `nao_encontrado`.
4. **Ordem do planejamento.** Empate na posição: mais antigo primeiro (`adicionado_em`), depois id.
5. **Conferência.**
   - Prazo total de 110 s: o sugestor só roda se sobrar ≥ 15 s e recebe o que sobra (máx. 45 s); senão, parcial.
   - Textos "Leva até um minuto" → "Leva até 2 minutos".
   - A conferência guardada passa por validação (zod) antes de ir para a tela; inválida = sem conferência.
   - "O jeito dela" (decisões da conferência) só da dona e sem sessões de teste.
   - Botões com nome do item ("Aceitar sugestão do Gancho 2"); depois de decidir, o foco vai para a próxima sugestão
     aberta (ou para o título do painel).
   - Problemas sem sugestão aparecem na lista "Ainda vale olhar"; "Nada para ajustar" só quando não há problema.

Fora: vídeo único continua entrando no planejamento (decisão do Victor).
Depois do deploy em produção: preview apontando para staging para o Claude conferir UI/UX (conferência, formatos e
cores, aviso de história, estes ajustes) em 390/834/1280.

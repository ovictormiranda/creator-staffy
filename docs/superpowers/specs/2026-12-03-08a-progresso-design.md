# 08a — Barra de progresso da edição (desenho curto, aprovado pelo Victor em 03/12)

**Por quê:** a creator manda para edição e espera ~20 min sem saber se está indo. Sem retorno ela fica ansiosa, acha que deu problema e envia o arquivo de novo. A barra diz que está tudo bem, quanto falta, e — se travar — que ela não precisa fazer nada.

**Como fica (decisões do Victor):** minimizada por padrão, mostra só o título e a porcentagem com a barra; tocando, abre os detalhes.
- Minimizada: "Editando seus vídeos · 45%" + barra.
- Aberta: etapas (✓ feitas, ● atual com "12 de 28", ○ por vir) — Recebendo o vídeo · Ouvindo o que você falou · Montando a estratégia · Editando os vídeos · Conferindo cada vídeo · Escrevendo headlines e legendas · Publicando; relógio do tempo decorrido; "Leva uns N minutos. Pode fechar o app: avisamos no iPhone quando ficar pronto."
- Na fila: "Na fila · começa em instantes"; com o Mac sem sinal há > 10 min: "a edição começa quando o computador do Victor ligar. Você não precisa fazer nada."
- Esperando nova tentativa (queda de rede): "Tentando de novo em N min", sem cara de erro.
- Precisa de ajuda / erro: quadro amarelo "Algo travou na edição. O Victor já foi avisado e resolve. Não precisa enviar de novo." (+ "N vídeos já estão prontos para revisar", se houver).
- Enquanto a edição anda, some "Adicionar outro arquivo". A tela atualiza a cada 10 s.

**Abordagem (única sensata):** o worker já informa a etapa; passa a informar também o avanço dentro dela. Alternativas descartadas: estimar só pelo relógio (mentiria quando o Mac está lento ou parado); tempo real por websocket (mais peças, nenhum ganho perceptível com atualização a cada 10 s).

**Como funciona (minhas escolhas):**
- `jobs.progresso jsonb` `{etapa, feito, total, pct, previsto_s, em}` gravado por `job_progresso(p_job, p_progresso)` (service_role), no máximo a cada 5 s e sempre na troca de etapa.
- Pesos das etapas pelo teste real da Clea (18 min para 8 min de bruto): baixar 3, transcrever 25, segmentar 5, planejar 1, montar 45, conferir 15, textos 4, publicar 2 (%). `pct` = etapas anteriores + peso × feito/total; nunca volta para trás.
- Previsão: ~2,2 × a duração do bruto + 1 min, calculada depois de baixar.
- Avanço contado em: blocos de 2 min transcritos, trechos+vídeos renderizados, vídeos conferidos, lotes de texto.

**Fora do escopo:** progresso no Estúdio (só na sessão); push a cada etapa.

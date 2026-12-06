-- 16: prazo das amostras (14 dias), entregas (vídeo/live) e avisos de 5, 3 e 0 dias às 10h de Brasília.
DO $$
DECLARE
  dona uuid := 'aaaaaaaa-0000-0000-0000-0000000000e1';
  oper uuid := 'aaaaaaaa-0000-0000-0000-0000000000e2';
  outra uuid := 'aaaaaaaa-0000-0000-0000-0000000000e3';
  ca uuid; cb uuid; p uuid[] := '{}'; pn uuid; s uuid; j uuid; a uuid; erro text; n int; r record;
  agora timestamptz := '2026-11-20 13:00:00+00'; -- 10h em Brasília, dia 20/11
BEGIN
  INSERT INTO auth.users (id, email) VALUES (dona, 'de@t'), (oper, 'oe@t'), (outra, 'xe@t');
  INSERT INTO creators (nome) VALUES ('A16') RETURNING id INTO ca;
  INSERT INTO creators (nome) VALUES ('B16') RETURNING id INTO cb;
  INSERT INTO membros VALUES (ca, dona, 'dona'), (ca, oper, 'operador'), (cb, outra, 'dona');
  FOR k IN 1..9 LOOP
    INSERT INTO produtos (creator_id, slug, nome) VALUES (ca, 'p' || k, 'Produto ' || k) RETURNING id INTO pn;
    p := p || pn;
  END LOOP;

  -- padrão: linha nova sem controle = antigo; prazo exige data
  INSERT INTO amostras (creator_id, produto_id, status) VALUES (ca, p[9], 'tenho');
  ASSERT (SELECT controle FROM amostras WHERE produto_id = p[9]) = 'antigo', 'padrão antigo';
  erro := testes.falha(format('UPDATE amostras SET controle = ''prazo'' WHERE produto_id = %L', p[9]));
  ASSERT erro IS NOT NULL, 'prazo sem data falha';
  erro := testes.falha(format('INSERT INTO amostras (creator_id, produto_id, status) VALUES (%L, %L, ''tenho'')', ca, p[9]));
  ASSERT erro IS NOT NULL, 'uma amostra ativa por produto';

  -- definir_amostra: cria a linha, grava status, recusa futuro/vazio e quem não tem escrita
  PERFORM testes.como(dona);
  PERFORM definir_amostra(p[1], 'prazo', current_date - 3);
  ASSERT (SELECT controle || status || recebido_em::text FROM amostras WHERE produto_id = p[1]) = 'prazotenho' || (current_date - 3)::text, 'cria a linha que não existe';
  PERFORM definir_amostra(p[1], 'aguardando');
  ASSERT (SELECT controle || status FROM amostras WHERE produto_id = p[1]) = 'aguardandopedi', 'aguardando grava pedi';
  ASSERT (SELECT recebido_em FROM amostras WHERE produto_id = p[1]) = current_date - 3, 'sair do prazo guarda a data (toque errado não apaga)';
  ASSERT (SELECT count(*) FROM amostras WHERE produto_id = p[1] AND deleted_at IS NULL) = 1, 'continua uma linha';
  erro := testes.falha(format('SELECT definir_amostra(%L, ''prazo'', current_date + 1)', p[1]));
  ASSERT erro LIKE '%data inválida%', 'data futura: ' || coalesce(erro, '');
  erro := testes.falha(format('SELECT definir_amostra(%L, ''prazo'', NULL)', p[1]));
  ASSERT erro LIKE '%data inválida%', 'data vazia: ' || coalesce(erro, '');
  erro := testes.falha(format('SELECT definir_amostra(%L, ''nada'')', p[1]));
  ASSERT erro IS NOT NULL, 'controle inválido';
  PERFORM testes.como(oper);
  PERFORM definir_amostra(p[1], 'antigo');
  ASSERT (SELECT controle || status FROM amostras WHERE produto_id = p[1]) = 'antigotenho', 'operador pode; antigo grava tenho';
  PERFORM testes.como(outra);
  erro := testes.falha(format('SELECT definir_amostra(%L, ''antigo'')', p[1]));
  ASSERT erro IS NOT NULL, 'sem permissão falha';
  -- entregas: a creator inclui e desfaz; outra creator não vê
  PERFORM testes.como(dona);
  INSERT INTO amostra_entregas (creator_id, produto_id, tipo, feito_em) VALUES (ca, p[1], 'live', current_date);
  UPDATE amostra_entregas SET deleted_at = now() WHERE produto_id = p[1];
  ASSERT (SELECT criado_por FROM amostra_entregas WHERE produto_id = p[1]) = dona, 'criado_por = quem marcou';
  erro := testes.falha(format('INSERT INTO amostra_entregas (creator_id, produto_id, tipo, feito_em) VALUES (%L, %L, ''story'', current_date)', ca, p[1]));
  ASSERT erro IS NOT NULL, 'tipo inválido';
  PERFORM testes.como(outra);
  ASSERT (SELECT count(*) FROM amostra_entregas) = 0, 'outra creator não vê';
  erro := testes.falha('SELECT * FROM avisos_amostra_pendentes()');
  ASSERT erro IS NOT NULL, 'pendentes só no servidor';
  RESET ROLE;

  -- avisos às 10h de 20/11: recebidos há 9 (faltam 5), 10 (4), 11 (3), 14 (0), 15 (vencido)
  UPDATE amostras SET controle = 'prazo', recebido_em = '2026-11-11' WHERE produto_id = p[9];
  INSERT INTO amostras (creator_id, produto_id, status, controle, recebido_em) VALUES
    (ca, p[2], 'tenho', 'prazo', '2026-11-10'), (ca, p[3], 'tenho', 'prazo', '2026-11-09'),
    (ca, p[4], 'tenho', 'prazo', '2026-11-06'), (ca, p[5], 'tenho', 'prazo', '2026-11-05'),
    (ca, p[6], 'tenho', 'prazo', '2026-11-11'), (ca, p[7], 'tenho', 'prazo', '2026-11-11'),
    (ca, p[8], 'pedi', 'aguardando', NULL);
  -- p6: cumprida por entrega no dia do recebimento; p7: entrega antes do recebimento (não conta) e uma desfeita
  INSERT INTO amostra_entregas (creator_id, produto_id, tipo, feito_em) VALUES (ca, p[6], 'video', '2026-11-11');
  INSERT INTO amostra_entregas (creator_id, produto_id, tipo, feito_em) VALUES (ca, p[7], 'video', '2026-11-10');
  INSERT INTO amostra_entregas (creator_id, produto_id, tipo, feito_em, deleted_at) VALUES (ca, p[7], 'live', '2026-11-12', now());
  PERFORM testes.como_servico();
  SELECT string_agg(produto || ':' || marco, ',' ORDER BY produto) INTO erro FROM avisos_amostra_pendentes(agora);
  ASSERT erro = 'Produto 3:3,Produto 4:0,Produto 7:5,Produto 9:5', 'marcos devidos: ' || coalesce(erro, '∅');
  SELECT * INTO r FROM avisos_amostra_pendentes(agora) WHERE produto = 'Produto 4';
  ASSERT r.vence_em = '2026-11-20' AND r.produto_id = p[4] AND r.destinatarios @> ARRAY[dona, oper] AND cardinality(r.destinatarios) = 2, 'linha: ' || r::text;
  ASSERT NOT EXISTS (SELECT 1 FROM avisos_amostra_pendentes('2026-11-20 12:59:00+00')), 'antes das 10h nada';
  -- 02h UTC de 21/11 = 23h de 20/11 em Brasília: ainda é o dia 20
  SELECT count(*) INTO n FROM avisos_amostra_pendentes('2026-11-21 02:00:00+00');
  ASSERT n = 4, 'dia de Brasília às 23h: ' || n;
  -- vídeo marcado como postado no app (sessão do produto) cumpre p9
  RESET ROLE;
  INSERT INTO sessoes (creator_id, status, produto_id) VALUES (ca, 'validado', p[9]) RETURNING id INTO s;
  INSERT INTO jobs (creator_id, sessao_id, status) VALUES (ca, s, 'pronto') RETURNING id INTO j;
  INSERT INTO videos (creator_id, sessao_id, job_id, n, status, postado_em) VALUES (ca, s, j, 1, 'aprovado', '2026-11-12 15:00:00+00');
  PERFORM testes.como_servico();
  ASSERT NOT EXISTS (SELECT 1 FROM avisos_amostra_pendentes(agora) WHERE produto = 'Produto 9'), 'postado no app cumpre';
  -- marcar: uma vez só
  SELECT amostra_id INTO a FROM avisos_amostra_pendentes(agora) WHERE produto = 'Produto 3';
  ASSERT marcar_aviso_amostra(a, 3), 'primeira vez';
  ASSERT NOT marcar_aviso_amostra(a, 3), 'segunda vez não';
  ASSERT NOT EXISTS (SELECT 1 FROM avisos_amostra_pendentes(agora) WHERE produto = 'Produto 3'), 'marcado some';
  RESET ROLE;
END $$;

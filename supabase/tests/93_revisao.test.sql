-- Plano 07d: revisão, postado e liberar espaço — papéis, etapas e a regra dos brutos liberáveis.
DO $$
DECLARE
  dona uuid := 'aaaaaaaa-0000-0000-0000-0000000000ca';
  oper uuid := 'aaaaaaaa-0000-0000-0000-0000000000cc';
  ment uuid := 'aaaaaaaa-0000-0000-0000-0000000000cd';
  fora uuid := 'aaaaaaaa-0000-0000-0000-0000000000cf';
  ca uuid; pa uuid; s uuid; s2 uuid; v1 uuid; v2 uuid; v3 uuid; b1 uuid; b2 uuid; n int; erro text; bytes bigint;
BEGIN
  INSERT INTO auth.users (id, email) VALUES (dona, 'dc@t'), (oper, 'oc@t'), (ment, 'mc@t'), (fora, 'fc@t');
  INSERT INTO creators (nome) VALUES ('A13') RETURNING id INTO ca;
  INSERT INTO membros VALUES (ca, dona, 'dona'), (ca, oper, 'operador'), (ca, ment, 'mentora');
  INSERT INTO produtos (creator_id, slug, nome) VALUES (ca, 'p13', 'P13') RETURNING id INTO pa;
  INSERT INTO sessoes (creator_id, produto_id, status) VALUES (ca, pa, 'gravado') RETURNING id INTO s;
  INSERT INTO jobs (creator_id, sessao_id, status) VALUES (ca, s, 'pronto');
  INSERT INTO videos (creator_id, sessao_id, n, textos) VALUES
    (ca, s, 1, '{"headline":{"hist":["h"],"i":0},"legenda":{"hist":["l"],"i":0}}') RETURNING id INTO v1;
  INSERT INTO videos (creator_id, sessao_id, n) VALUES (ca, s, 2) RETURNING id INTO v2;
  INSERT INTO brutos (creator_id, sessao_id, ordem, nome, status, tamanho_bytes) VALUES (ca, s, 1, 'b1.mov', 'enviado', 1000) RETURNING id INTO b1;

  -- 1. revisar: dona e operador sim; mentora e de fora não; reprovar exige motivo
  PERFORM testes.como(dona);
  PERFORM iniciar_revisao(s);
  ASSERT (SELECT status FROM sessoes WHERE id = s) = 'validando', 'iniciar deveria levar a validando';
  PERFORM revisar_video(v1, 'aprovado', NULL, 5000);
  erro := testes.falha(format('SELECT revisar_video(%L, %L, NULL, 0)', v2, 'reprovado'));
  ASSERT erro IS NOT NULL, 'reprovar sem motivo deveria falhar';
  PERFORM testes.como(oper);
  PERFORM revisar_video(v2, 'reprovado', 'corte comeu uma palavra', 2000);
  PERFORM testes.como(ment);
  erro := testes.falha(format('SELECT revisar_video(%L, %L, NULL, 0)', v2, 'pendente'));
  ASSERT erro IS NOT NULL, 'mentora não revisa';
  PERFORM testes.como(fora);
  erro := testes.falha(format('SELECT revisar_video(%L, %L, NULL, 0)', v1, 'pendente'));
  ASSERT erro IS NOT NULL, 'de fora não revisa';

  -- 2. textos: muda só o campo pedido; aprovação continua
  PERFORM testes.como(dona);
  PERFORM textos_video(v1, 'headline', '{"hist":["h","h2"],"i":1}', '{"acao":"editar","antes":"h","depois":"h2"}');
  ASSERT (SELECT textos->'legenda'->'hist'->>0 FROM videos WHERE id = v1) = 'l', 'legenda não pode sumir';
  ASSERT (SELECT textos->'headline'->>'i' FROM videos WHERE id = v1) = '1', 'headline atualizada';
  ASSERT (SELECT status FROM videos WHERE id = v1) = 'aprovado', 'aprovação continua';
  ASSERT (SELECT tempo_revisao_ms FROM videos WHERE id = v1) = 5000, 'tempo somado';
  SELECT count(*) INTO n FROM eventos WHERE alvo_id = v1::text; ASSERT n = 2, 'aprovar + editar viraram eventos';

  -- 3. postado: só aprovado; data e desmarcar
  ASSERT postar_videos(ARRAY[v1, v2], '2026-12-03T12:00:00-03:00') = 1, 'só o aprovado é postado';
  ASSERT (SELECT postado_em FROM videos WHERE id = v1) = '2026-12-03T15:00:00Z', 'data gravada';
  ASSERT (SELECT postado_em FROM videos WHERE id = v2) IS NULL, 'reprovado não posta';
  ASSERT postar_videos(ARRAY[v1], NULL) = 1, 'desmarcar';
  ASSERT (SELECT postado_em FROM videos WHERE id = v1) IS NULL, 'desmarcado';

  -- 4. concluir com contagens
  PERFORM concluir_revisao(s);
  ASSERT (SELECT status FROM sessoes WHERE id = s) = 'validado', 'concluir leva a validado';
  ASSERT (SELECT config->>'videos_aprovados' FROM sessoes WHERE id = s) = '1', 'aprovados contados';
  ASSERT (SELECT config->>'videos_reprovados' FROM sessoes WHERE id = s) = '1', 'reprovados contados';

  -- 5. liberáveis: sessão com reprovado não entra; sem reprovado/pendente entra
  SELECT count(*) INTO n FROM brutos_liberaveis(ca); ASSERT n = 0, 'sessão com reprovado não libera bruto';
  PERFORM revisar_video(v2, 'aprovado', NULL, 0);
  SELECT count(*) INTO n FROM brutos_liberaveis(ca); ASSERT n = 1, 'sessão toda aprovada libera';
  INSERT INTO sessoes (creator_id, produto_id, status) VALUES (ca, pa, 'validado') RETURNING id INTO s2;
  RESET ROLE;
  INSERT INTO jobs (creator_id, sessao_id, status) VALUES (ca, s2, 'processando');
  INSERT INTO brutos (creator_id, sessao_id, ordem, nome, status, tamanho_bytes) VALUES (ca, s2, 1, 'b2.mov', 'enviado', 50) RETURNING id INTO b2;
  PERFORM testes.como(oper);
  SELECT count(*) INTO n FROM brutos_liberaveis(ca); ASSERT n = 1, 'job não pronto não libera; operador lê a lista';

  -- 5b. rotina diária: só service_role lista as donas com liberáveis
  erro := testes.falha('SELECT * FROM donas_com_liberaveis()');
  ASSERT erro IS NOT NULL, 'usuário comum não chama a lista das donas';
  RESET ROLE;
  SET LOCAL ROLE service_role;
  SELECT count(*) INTO n FROM donas_com_liberaveis() d WHERE d.creator_id = ca AND d.user_id = dona AND d.bytes = 1000;
  ASSERT n = 1, 'a dona aparece com os bytes liberáveis';
  RESET ROLE;
  PERFORM testes.como(oper);
  -- 6. liberar: só a dona, só os liberáveis
  erro := testes.falha(format('SELECT liberar_brutos(ARRAY[%L]::uuid[])', b1));
  ASSERT erro IS NOT NULL, 'operador não apaga bruto';
  PERFORM testes.como(dona);
  erro := testes.falha(format('SELECT liberar_brutos(ARRAY[%L]::uuid[])', b2));
  ASSERT erro IS NOT NULL, 'bruto não liberável é recusado';
  bytes := liberar_brutos(ARRAY[b1]);
  ASSERT bytes = 1000, 'devolve os bytes liberados';
  ASSERT (SELECT na_lixeira_em FROM brutos WHERE id = b1) IS NOT NULL, 'bruto foi para a lixeira';
  SELECT count(*) INTO n FROM brutos_liberaveis(ca); ASSERT n = 0, 'some da lista';

  -- 7. uso do espaço: a creator vê a dela e o total
  RESET ROLE;
  INSERT INTO espaco_uso (creator_id, bytes, medido_em) VALUES (ca, 123, now()), (NULL, 999, now());
  PERFORM testes.como(dona);
  SELECT count(*) INTO n FROM espaco_uso; ASSERT n = 2, 'dona vê o dela e o total';
  PERFORM testes.como(fora);
  SELECT count(*) INTO n FROM espaco_uso; ASSERT n = 1, 'de fora só vê o total';
  RESET ROLE;
END $$;

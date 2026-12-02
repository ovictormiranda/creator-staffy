-- Plano 06: brutos só pelo servidor, lixeira, postado e as funções da rotina de limpeza.
DO $$
DECLARE
  dona_a uuid := 'aaaaaaaa-0000-0000-0000-00000000006a';
  ca uuid; sa uuid; sl uuid; s_nova uuid; ba uuid; bl uuid; v_lixo uuid; v_del uuid; v_ok uuid; v_apag uuid;
  erro text; n int; lista text[];
BEGIN
  INSERT INTO auth.users (id, email) VALUES (dona_a, 'a6@t');
  INSERT INTO creators (nome) VALUES ('A6') RETURNING id INTO ca;
  INSERT INTO membros VALUES (ca, dona_a, 'dona');
  INSERT INTO sessoes (creator_id, status) VALUES (ca, 'preparo') RETURNING id INTO sa;
  INSERT INTO sessoes (creator_id, status, na_lixeira_em) VALUES (ca, 'preparo', now() - interval '40 days') RETURNING id INTO sl;
  INSERT INTO brutos (creator_id, sessao_id, r2_key, status) VALUES (ca, sa, 'c/a/raw/1.mov', 'enviado') RETURNING id INTO ba;
  INSERT INTO brutos (creator_id, sessao_id, r2_key, status) VALUES (ca, sl, 'c/a/raw/2.mov', 'enviado') RETURNING id INTO bl;
  INSERT INTO videos (creator_id, sessao_id, r2_key, capa_r2_key, na_lixeira_em)
    VALUES (ca, sa, 'c/a/final/1.mp4', 'c/a/capas/1.jpg', now() - interval '31 days') RETURNING id INTO v_lixo;
  INSERT INTO videos (creator_id, sessao_id, r2_key, deleted_at)
    VALUES (ca, sa, 'c/a/final/2.mp4', now() - interval '90 days') RETURNING id INTO v_del;
  INSERT INTO videos (creator_id, sessao_id, r2_key, na_lixeira_em)
    VALUES (ca, sa, 'c/a/final/3.mp4', now() - interval '5 days') RETURNING id INTO v_ok;
  INSERT INTO videos (creator_id, sessao_id, r2_key, na_lixeira_em, arquivo_apagado_em)
    VALUES (ca, sa, 'c/a/final/4.mp4', now() - interval '60 days', now()) RETURNING id INTO v_apag;

  -- 1. brutos: o app não cria nem mexe em status, tamanho, nome, chave ou upload_id
  ASSERT NOT has_table_privilege('authenticated', 'public.brutos', 'INSERT'), 'authenticated com INSERT em brutos';
  PERFORM testes.como(dona_a);
  erro := testes.falha(format($q$INSERT INTO brutos (creator_id, sessao_id, nome) VALUES (%L, %L, 'x.mov')$q$, ca, sa));
  ASSERT erro LIKE '%permission denied%', 'dona não deveria criar bruto: ' || erro;
  erro := testes.falha(format($q$UPDATE brutos SET status = 'enviado' WHERE id = %L$q$, ba));
  ASSERT erro LIKE '%permission denied%', 'dona não deveria mudar status: ' || erro;
  erro := testes.falha(format($q$UPDATE brutos SET tamanho_bytes = 1 WHERE id = %L$q$, ba));
  ASSERT erro LIKE '%permission denied%', 'dona não deveria mudar tamanho: ' || erro;
  erro := testes.falha(format($q$UPDATE brutos SET r2_key = 'x' WHERE id = %L$q$, ba));
  ASSERT erro LIKE '%permission denied%', 'dona não deveria mudar a chave: ' || erro;
  UPDATE brutos SET ordem = 2, na_lixeira_em = now() WHERE id = ba;
  GET DIAGNOSTICS n = ROW_COUNT;
  ASSERT n = 1, 'dona deveria mudar ordem e lixeira do bruto';

  -- 2. vídeos: postado e lixeira editáveis pela dona; arquivo_apagado_em não
  UPDATE videos SET postado_em = now(), na_lixeira_em = NULL WHERE id = v_ok;
  GET DIAGNOSTICS n = ROW_COUNT;
  ASSERT n = 1, 'dona deveria marcar postado';
  erro := testes.falha(format($q$UPDATE videos SET arquivo_apagado_em = now() WHERE id = %L$q$, v_ok));
  ASSERT erro LIKE '%permission denied%', 'dona não deveria marcar arquivo apagado: ' || erro;
  UPDATE sessoes SET na_lixeira_em = now() WHERE id = sa;

  -- 2b. a data de entrada na lixeira é sempre a do servidor (o app não antecipa a limpeza)
  UPDATE videos SET na_lixeira_em = now() - interval '40 days' WHERE id = v_ok;
  ASSERT (SELECT na_lixeira_em FROM videos WHERE id = v_ok) > now() - interval '1 minute', 'app antedatou a lixeira do vídeo';
  UPDATE videos SET na_lixeira_em = now() - interval '90 days' WHERE id = v_ok;
  ASSERT (SELECT na_lixeira_em FROM videos WHERE id = v_ok) > now() - interval '1 minute', 'app mudou a data de quem já estava na lixeira';
  UPDATE videos SET na_lixeira_em = NULL WHERE id = v_ok;
  ASSERT (SELECT na_lixeira_em FROM videos WHERE id = v_ok) IS NULL, 'restaurar deveria limpar';
  INSERT INTO sessoes (creator_id, status, na_lixeira_em) VALUES (ca, 'preparo', now() - interval '40 days') RETURNING id INTO s_nova;
  ASSERT (SELECT na_lixeira_em FROM sessoes WHERE id = s_nova) > now() - interval '1 minute', 'app criou sessão antedatada na lixeira';
  UPDATE brutos SET na_lixeira_em = now() - interval '40 days' WHERE id = ba;
  ASSERT (SELECT na_lixeira_em FROM brutos WHERE id = ba) > now() - interval '1 minute', 'app antedatou a lixeira do bruto';
  UPDATE brutos SET na_lixeira_em = NULL WHERE id = ba;

  -- 3. funções da rotina só para o servidor
  erro := testes.falha('SELECT * FROM arquivos_para_apagar(now())');
  ASSERT erro LIKE '%permission denied%', 'authenticated não executa arquivos_para_apagar: ' || erro;
  erro := testes.falha(format($q$SELECT marcar_arquivo_apagado('videos', %L)$q$, v_lixo));
  ASSERT erro LIKE '%permission denied%', 'authenticated não executa marcar_arquivo_apagado: ' || erro;
  RESET ROLE;
  ASSERT NOT has_function_privilege('anon', 'public.arquivos_para_apagar(timestamptz)', 'EXECUTE'), 'anon executa';
  ASSERT has_function_privilege('service_role', 'public.arquivos_para_apagar(timestamptz)', 'EXECUTE'), 'service_role sem EXECUTE';
  ASSERT has_function_privilege('service_role', 'public.marcar_arquivo_apagado(text, uuid)', 'EXECUTE'), 'service_role sem EXECUTE';

  -- 4. candidatos: só o que está na lixeira (dele ou da sessão) há mais tempo que o corte
  UPDATE sessoes SET na_lixeira_em = NULL WHERE id = sa;
  UPDATE brutos SET na_lixeira_em = NULL WHERE id = ba;
  PERFORM testes.como_servico();
  SELECT array_agg(tabela || ':' || array_to_string(chaves, ',') ORDER BY tabela, chaves[1]) INTO lista
    FROM arquivos_para_apagar(now() - interval '30 days');
  ASSERT lista = ARRAY['brutos:c/a/raw/2.mov', 'videos:c/a/final/1.mp4,c/a/capas/1.jpg'],
    format('candidatos inesperados: %s', lista);

  -- 5. depois de marcado, sai da lista; tabela desconhecida é recusada
  PERFORM marcar_arquivo_apagado('videos', v_lixo);
  PERFORM marcar_arquivo_apagado('brutos', bl);
  SELECT count(*) INTO n FROM arquivos_para_apagar(now() - interval '30 days');
  ASSERT n = 0, format('ainda há %s candidatos', n);
  erro := testes.falha(format($q$SELECT marcar_arquivo_apagado('sessoes', %L)$q$, sa));
  ASSERT erro IS NOT NULL, 'tabela desconhecida deveria falhar';
  RESET ROLE;
  ASSERT (SELECT arquivo_apagado_em FROM videos WHERE id = v_lixo) IS NOT NULL, 'vídeo não marcado';
END $$;

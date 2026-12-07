-- 24: um produto tem zero ou muitas amostras; cada uma com o seu prazo e a sua entrega.
DO $$
DECLARE
  dona uuid := 'aaaaaaaa-0000-0000-0000-0000000005d1';
  mentora uuid := 'aaaaaaaa-0000-0000-0000-0000000005d2';
  ca uuid; p1 uuid; a1 uuid; a2 uuid; n int; erro text; lista text;
  agora timestamptz := (date_trunc('day', now() AT TIME ZONE 'America/Sao_Paulo') + interval '11 hours') AT TIME ZONE 'America/Sao_Paulo';
  hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  INSERT INTO auth.users (id, email) VALUES (dona, 'd125@t'), (mentora, 'm125@t');
  INSERT INTO creators (nome) VALUES ('C125') RETURNING id INTO ca;
  INSERT INTO membros VALUES (ca, dona, 'dona'), (ca, mentora, 'mentora');
  INSERT INTO produtos (creator_id, slug, nome, nicho) VALUES (ca, 'a-125', 'Blusa', 'Moda') RETURNING id INTO p1;

  PERFORM testes.como(dona);
  a1 := public.nova_amostra(p1, 'prazo', hoje - 9);   -- vence em 5 dias
  a2 := public.nova_amostra(p1, 'aguardando', NULL);
  SELECT count(*) INTO n FROM amostras WHERE produto_id = p1 AND deleted_at IS NULL;
  ASSERT n = 2, 'duas amostras do mesmo produto: ' || n;
  BEGIN PERFORM public.nova_amostra(p1, 'antigo', NULL); erro := 'passou'; EXCEPTION WHEN OTHERS THEN erro := SQLERRM; END;
  ASSERT erro <> 'passou', 'antigo não é amostra';
  -- mudar mexe só naquela amostra
  PERFORM public.mudar_amostra(a2, 'prazo', hoje - 9);
  ASSERT (SELECT controle FROM amostras WHERE id = a2) = 'prazo', 'a2 recebida';
  ASSERT (SELECT recebido_em FROM amostras WHERE id = a1) = hoje - 9, 'a1 igual';
  -- entrega ligada à a1
  INSERT INTO amostra_entregas (creator_id, produto_id, amostra_id, tipo, feito_em) VALUES (ca, p1, a1, 'video', hoje);
  RESET ROLE;

  -- aviso: a1 cumprida (entrega ligada), a2 ainda avisa
  SELECT string_agg(amostra_id::text, ',') INTO lista FROM public.avisos_amostra_pendentes(agora) WHERE produto_id = p1;
  ASSERT lista = a2::text, 'só a a2 avisa: ' || coalesce(lista, '-');

  PERFORM testes.como(mentora);
  BEGIN PERFORM public.nova_amostra(p1, 'aguardando', NULL); erro := 'passou'; EXCEPTION WHEN OTHERS THEN erro := SQLERRM; END;
  ASSERT erro LIKE '%permiss%', 'mentora não cria';
  BEGIN PERFORM public.remover_amostra(a1); erro := 'passou'; EXCEPTION WHEN OTHERS THEN erro := SQLERRM; END;
  ASSERT erro LIKE '%permiss%', 'mentora não remove';
  RESET ROLE;

  PERFORM testes.como(dona);
  PERFORM public.remover_amostra(a2);
  RESET ROLE;
  SELECT count(*) INTO n FROM amostras WHERE produto_id = p1 AND deleted_at IS NULL;
  ASSERT n = 1, 'removeu a2';
END $$;

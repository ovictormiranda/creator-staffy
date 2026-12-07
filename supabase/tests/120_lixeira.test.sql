-- 20: produto e sessão vão para a lixeira (30 dias) e voltam exatamente como saíram; só dona/operador.
DO $$
DECLARE
  dona uuid := 'aaaaaaaa-0000-0000-0000-0000000001d1';
  mentora uuid := 'aaaaaaaa-0000-0000-0000-0000000001d2';
  ca uuid; p1 uuid; s1 uuid; s2 uuid; s3 uuid; s4 uuid; t timestamptz; n int; r record; erro text;
BEGIN
  INSERT INTO auth.users (id, email) VALUES (dona, 'd120@t'), (mentora, 'm120@t');
  INSERT INTO creators (nome) VALUES ('C120') RETURNING id INTO ca;
  INSERT INTO membros VALUES (ca, dona, 'dona'), (ca, mentora, 'mentora');
  INSERT INTO produtos (creator_id, slug, nome, nicho) VALUES (ca, 'regata-120', 'Regata', 'Moda') RETURNING id INTO p1;
  INSERT INTO sessoes (creator_id, produto_id, status) VALUES (ca, p1, 'validado') RETURNING id INTO s1;
  INSERT INTO sessoes (creator_id, produto_id, status) VALUES (ca, p1, 'preparando') RETURNING id INTO s2;
  -- s3 já estava na lixeira antes (excluída direto)
  INSERT INTO sessoes (creator_id, produto_id, status, na_lixeira_em) VALUES (ca, p1, 'preparando', now() - interval '2 days') RETURNING id INTO s3;
  INSERT INTO sessoes (creator_id, produto_id, status) VALUES (ca, p1, 'gravado') RETURNING id INTO s4;
  INSERT INTO jobs (creator_id, sessao_id, status) VALUES (ca, s4, 'processando');

  -- mentora não exclui
  PERFORM testes.como(mentora);
  BEGIN PERFORM public.excluir_produto(p1); erro := 'passou'; EXCEPTION WHEN OTHERS THEN erro := SQLERRM; END;
  ASSERT erro LIKE '%permiss%', 'mentora excluiu: ' || erro;
  RESET ROLE;

  PERFORM testes.como(dona);
  -- sessão com edição andando não sai
  BEGIN PERFORM public.excluir_sessao(s4); erro := 'passou'; EXCEPTION WHEN OTHERS THEN erro := SQLERRM; END;
  ASSERT erro LIKE '%edicao_andando%', 'excluiu sessão em edição: ' || erro;
  RESET ROLE;
  UPDATE jobs SET status = 'pronto' WHERE sessao_id = s4;

  PERFORM testes.como(dona);
  t := public.excluir_produto(p1);
  SELECT count(*) INTO n FROM produtos WHERE id = p1;  -- a dona não vê mais (deleted_at)
  RESET ROLE;
  SELECT count(*) INTO n FROM produtos WHERE id = p1 AND deleted_at = t AND na_lixeira_em = t;
  ASSERT n = 1, 'produto na lixeira';
  SELECT count(*) INTO n FROM sessoes WHERE produto_id = p1 AND na_lixeira_em = t;
  ASSERT n = 3, 'três sessões saíram junto: ' || n;
  SELECT count(*) INTO n FROM sessoes WHERE id = s3 AND na_lixeira_em < t;
  ASSERT n = 1, 's3 continua com a data dela';

  PERFORM testes.como(dona);
  SELECT count(*) INTO n FROM public.lixeira(ca);
  ASSERT n = 2, 'lixeira: produto e a sessão excluída direto: ' || n;
  SELECT * INTO r FROM public.lixeira(ca) WHERE tipo = 'produto';
  ASSERT r.id = p1 AND r.nome = 'Regata', 'produto na lista';
  -- restaurar sessão de produto na lixeira não pode
  BEGIN PERFORM public.restaurar('sessao', s3); erro := 'passou'; EXCEPTION WHEN OTHERS THEN erro := SQLERRM; END;
  ASSERT erro LIKE '%produto_na_lixeira%', 'restaurou sessão de produto na lixeira: ' || erro;
  ASSERT public.restaurar('produto', p1), 'restaurou';
  ASSERT public.restaurar('produto', p1) = false, 'restaurar 2x não quebra';
  RESET ROLE;
  SELECT count(*) INTO n FROM produtos WHERE id = p1 AND deleted_at IS NULL AND na_lixeira_em IS NULL;
  ASSERT n = 1, 'produto de volta';
  SELECT count(*) INTO n FROM sessoes WHERE produto_id = p1 AND na_lixeira_em IS NULL;
  ASSERT n = 3, 'as 3 que saíram junto voltaram: ' || n;
  SELECT count(*) INTO n FROM sessoes WHERE id = s3 AND na_lixeira_em IS NOT NULL;
  ASSERT n = 1, 's3 continua na lixeira';

  PERFORM testes.como(dona);
  t := public.excluir_sessao(s2);
  ASSERT public.restaurar('sessao', s2), 'sessão volta';
  -- depois de 30 dias não volta mais
  RESET ROLE;
  UPDATE sessoes SET na_lixeira_em = now() - interval '31 days' WHERE id = s3;
  PERFORM testes.como(dona);
  SELECT count(*) INTO n FROM public.lixeira(ca) WHERE id = s3;
  ASSERT n = 0, 'fora dos 30 dias não aparece';
  ASSERT public.restaurar('sessao', s3) = false, 'fora dos 30 dias não volta';
  RESET ROLE;
END $$;

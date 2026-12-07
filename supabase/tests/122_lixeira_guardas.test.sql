-- 20 (revisão final): operador não manda bruto enviado para a lixeira pelas funções; sessão com edição andando
-- não vai para a lixeira nem por UPDATE direto.
DO $$
DECLARE
  dona uuid := 'aaaaaaaa-0000-0000-0000-0000000001e1';
  oper uuid := 'aaaaaaaa-0000-0000-0000-0000000001e2';
  ca uuid; p1 uuid; p2 uuid; s1 uuid; s2 uuid; s3 uuid; n int; erro text;
BEGIN
  INSERT INTO auth.users (id, email) VALUES (dona, 'd122@t'), (oper, 'o122@t');
  INSERT INTO creators (nome) VALUES ('C122') RETURNING id INTO ca;
  INSERT INTO membros VALUES (ca, dona, 'dona'), (ca, oper, 'operador');
  INSERT INTO produtos (creator_id, slug, nome, nicho) VALUES (ca, 'regata-122', 'Regata', 'Moda') RETURNING id INTO p1;
  INSERT INTO produtos (creator_id, slug, nome, nicho) VALUES (ca, 'saia-122', 'Saia', 'Moda') RETURNING id INTO p2;
  INSERT INTO sessoes (creator_id, produto_id, status) VALUES (ca, p1, 'bruto') RETURNING id INTO s1;
  INSERT INTO brutos (creator_id, sessao_id, status) VALUES (ca, s1, 'enviado');
  INSERT INTO sessoes (creator_id, produto_id, status) VALUES (ca, p2, 'gravando') RETURNING id INTO s2;
  INSERT INTO sessoes (creator_id, produto_id, status) VALUES (ca, p2, 'gravado') RETURNING id INTO s3;
  INSERT INTO jobs (creator_id, sessao_id, status) VALUES (ca, s3, 'na_fila');

  PERFORM testes.como(oper);
  BEGIN PERFORM public.excluir_sessao(s1); erro := 'passou'; EXCEPTION WHEN OTHERS THEN erro := SQLERRM; END;
  ASSERT erro LIKE '%só a dona%', 'operador excluiu sessão com bruto: ' || erro;
  BEGIN PERFORM public.excluir_produto(p1); erro := 'passou'; EXCEPTION WHEN OTHERS THEN erro := SQLERRM; END;
  ASSERT erro LIKE '%só a dona%', 'operador excluiu produto com bruto: ' || erro;
  -- sem bruto o operador pode
  PERFORM public.excluir_sessao(s2);
  RESET ROLE;

  -- UPDATE direto numa sessão com edição na fila não passa
  PERFORM testes.como(dona);
  BEGIN UPDATE sessoes SET na_lixeira_em = now() WHERE id = s3; erro := 'passou'; EXCEPTION WHEN OTHERS THEN erro := SQLERRM; END;
  ASSERT erro LIKE '%edicao_andando%', 'UPDATE direto pôs na lixeira com edição andando: ' || erro;
  -- a dona pode excluir a sessão com bruto
  PERFORM public.excluir_sessao(s1);
  RESET ROLE;
  SELECT count(*) INTO n FROM sessoes WHERE id IN (s1, s2) AND na_lixeira_em IS NOT NULL;
  ASSERT n = 2, 'dona e operador (sem bruto) excluíram: ' || n;
END $$;

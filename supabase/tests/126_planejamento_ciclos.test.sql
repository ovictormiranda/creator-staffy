-- 24: cada item do planejamento é um ciclo; o mesmo produto pode aparecer mais de uma vez. A gravação nova liga no
-- item mais antigo do produto ainda sem gravação (ou com a gravação na lixeira); sem item livre, cria um.
DO $$
DECLARE
  dona uuid := 'aaaaaaaa-0000-0000-0000-0000000006d1';
  mentora uuid := 'aaaaaaaa-0000-0000-0000-0000000006d2';
  ca uuid; p1 uuid; p2 uuid; i1 uuid; i2 uuid; s1 uuid; s2 uuid; s3 uuid; n int; erro text; ordem text;
BEGIN
  INSERT INTO auth.users (id, email) VALUES (dona, 'd126@t'), (mentora, 'm126@t');
  INSERT INTO creators (nome) VALUES ('C126') RETURNING id INTO ca;
  INSERT INTO membros VALUES (ca, dona, 'dona'), (ca, mentora, 'mentora');
  INSERT INTO produtos (creator_id, slug, nome, nicho) VALUES (ca, 'a-126', 'A', 'Moda') RETURNING id INTO p1;
  INSERT INTO produtos (creator_id, slug, nome, nicho) VALUES (ca, 'b-126', 'B', 'Moda') RETURNING id INTO p2;

  PERFORM testes.como(dona);
  INSERT INTO planejamento (creator_id, produto_id, posicao) VALUES (ca, p1, 0) RETURNING id INTO i1;
  INSERT INTO planejamento (creator_id, produto_id, posicao) VALUES (ca, p1, 1) RETURNING id INTO i2;
  RESET ROLE;

  INSERT INTO sessoes (creator_id, produto_id, status) VALUES (ca, p1, 'preparando') RETURNING id INTO s1;
  ASSERT (SELECT sessao_id FROM planejamento WHERE id = i1) = s1, 'ligou no item mais antigo';
  ASSERT (SELECT sessao_id FROM planejamento WHERE id = i2) IS NULL, 'o outro continua livre';
  INSERT INTO sessoes (creator_id, produto_id, status) VALUES (ca, p2, 'preparando') RETURNING id INTO s2;
  SELECT count(*) INTO n FROM planejamento WHERE produto_id = p2 AND sessao_id = s2;
  ASSERT n = 1, 'B entrou ligado à gravação';
  -- gravação do item 1 vai para a lixeira: o item fica livre para a próxima (antes do i2, que é mais novo)
  UPDATE sessoes SET na_lixeira_em = now() WHERE id = s1;
  INSERT INTO sessoes (creator_id, produto_id, status) VALUES (ca, p1, 'preparando') RETURNING id INTO s3;
  ASSERT (SELECT sessao_id FROM planejamento WHERE id = i1) = s3, 'i1 religou na gravação nova';
  SELECT count(*) INTO n FROM planejamento WHERE creator_id = ca;
  ASSERT n = 3, 'nenhum item a mais: ' || n;

  PERFORM testes.como(dona);
  PERFORM public.ordenar_planejamento_itens(ca, ARRAY[i2, i1]);
  SELECT string_agg(id::text, ',' ORDER BY posicao) INTO ordem FROM planejamento WHERE creator_id = ca AND produto_id = p1;
  ASSERT ordem = i2::text || ',' || i1::text, 'ordem nova';
  ASSERT public.tirar_item_planejamento(ca, i2), 'tirou i2';
  ASSERT public.tirar_item_planejamento(ca, i2) = false, 'tirar 2x';
  RESET ROLE;

  PERFORM testes.como(mentora);
  BEGIN PERFORM public.tirar_item_planejamento(ca, i1); erro := 'passou'; EXCEPTION WHEN OTHERS THEN erro := SQLERRM; END;
  ASSERT erro LIKE '%permiss%', 'mentora não tira';
  BEGIN PERFORM public.ordenar_planejamento_itens(ca, ARRAY[i1]); erro := 'passou'; EXCEPTION WHEN OTHERS THEN erro := SQLERRM; END;
  ASSERT erro LIKE '%permiss%', 'mentora não ordena';
  RESET ROLE;
END $$;

-- 21: planejamento "O que vem a seguir": uma lista por creator, em ordem; dona/operador mexem, mentora só vê.
DO $$
DECLARE
  dona uuid := 'aaaaaaaa-0000-0000-0000-0000000002d1';
  mentora uuid := 'aaaaaaaa-0000-0000-0000-0000000002d2';
  outra uuid := 'aaaaaaaa-0000-0000-0000-0000000002d3';
  ca uuid; cb uuid; p1 uuid; p2 uuid; p3 uuid; n int; ordem text; erro text;
BEGIN
  INSERT INTO auth.users (id, email) VALUES (dona, 'd121@t'), (mentora, 'm121@t'), (outra, 'o121@t');
  INSERT INTO creators (nome) VALUES ('C121') RETURNING id INTO ca;
  INSERT INTO creators (nome) VALUES ('D121') RETURNING id INTO cb;
  INSERT INTO membros VALUES (ca, dona, 'dona'), (ca, mentora, 'mentora'), (cb, outra, 'dona');
  INSERT INTO produtos (creator_id, slug, nome, nicho) VALUES (ca, 'A-121', 'A', 'Moda') RETURNING id INTO p1;
  INSERT INTO produtos (creator_id, slug, nome, nicho) VALUES (ca, 'B-121', 'B', 'Moda') RETURNING id INTO p2;
  INSERT INTO produtos (creator_id, slug, nome, nicho) VALUES (ca, 'C-121', 'C', 'Moda') RETURNING id INTO p3;

  PERFORM testes.como(dona);
  INSERT INTO planejamento (creator_id, produto_id, posicao) VALUES (ca, p1, 0), (ca, p2, 1), (ca, p3, 2);
  PERFORM public.ordenar_planejamento_itens(ca, ARRAY(SELECT id FROM planejamento WHERE creator_id = ca ORDER BY array_position(ARRAY[p3, p1, p2], produto_id)));
  SELECT string_agg(produto_id::text, ',' ORDER BY posicao) INTO ordem FROM planejamento WHERE creator_id = ca;
  ASSERT ordem = p3::text || ',' || p1::text || ',' || p2::text, 'ordem nova: ' || ordem;
  ASSERT public.tirar_item_planejamento(ca, (SELECT id FROM planejamento WHERE produto_id = p2)), 'tirou';
  ASSERT public.tirar_item_planejamento(ca, gen_random_uuid()) = false, 'tirar o que não existe';
  RESET ROLE;

  PERFORM testes.como(mentora);
  SELECT count(*) INTO n FROM planejamento WHERE creator_id = ca;
  ASSERT n = 2, 'mentora vê';
  erro := testes.falha(format($q$INSERT INTO planejamento (creator_id, produto_id, posicao) VALUES (%L, %L, 9)$q$, ca, p2));
  ASSERT erro IS NOT NULL, 'mentora não adiciona';
  BEGIN PERFORM public.ordenar_planejamento_itens(ca, ARRAY(SELECT id FROM planejamento WHERE creator_id = ca)); erro := 'passou'; EXCEPTION WHEN OTHERS THEN erro := SQLERRM; END;
  ASSERT erro LIKE '%permiss%', 'mentora não ordena';
  BEGIN PERFORM public.tirar_item_planejamento(ca, (SELECT id FROM planejamento WHERE produto_id = p1)); erro := 'passou'; EXCEPTION WHEN OTHERS THEN erro := SQLERRM; END;
  ASSERT erro LIKE '%permiss%', 'mentora não tira';
  RESET ROLE;

  PERFORM testes.como(outra);
  SELECT count(*) INTO n FROM planejamento WHERE creator_id = ca;
  ASSERT n = 0, 'outra creator não vê';
  RESET ROLE;

  -- produto para a lixeira sai do planejamento
  PERFORM testes.como(dona);
  PERFORM public.excluir_produto(p1);
  SELECT count(*) INTO n FROM planejamento WHERE produto_id = p1;
  ASSERT n = 0, 'saiu do planejamento';
  RESET ROLE;
END $$;

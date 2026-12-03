-- Plano 07c0: teste do aparelho — cada pessoa salva o próprio; o operador da creator lê todos.
DO $$
DECLARE
  dona uuid := 'aaaaaaaa-0000-0000-0000-0000000000aa';
  oper uuid := 'aaaaaaaa-0000-0000-0000-0000000000ac';
  ment uuid := 'aaaaaaaa-0000-0000-0000-0000000000ad';
  fora uuid := 'aaaaaaaa-0000-0000-0000-0000000000af';
  ca uuid; cb uuid; t1 uuid; n int; erro text;
BEGIN
  INSERT INTO auth.users (id, email) VALUES (dona, 'da@t'), (oper, 'oa@t'), (ment, 'ma@t'), (fora, 'fa@t');
  INSERT INTO creators (nome) VALUES ('A10') RETURNING id INTO ca;
  INSERT INTO creators (nome) VALUES ('B10') RETURNING id INTO cb;
  INSERT INTO membros VALUES (ca, dona, 'dona'), (ca, oper, 'operador'), (ca, ment, 'mentora'), (cb, fora, 'dona');

  -- 1. inserir: só como a própria pessoa e numa creator de que é membro
  PERFORM testes.como(dona);
  INSERT INTO testes_aparelho (creator_id, aparelho_id, aparelho, resultado)
    VALUES (ca, 'ap-1', 'iPhone · iOS 18.2 · Safari', '{"versao":1}') RETURNING id INTO t1;
  ASSERT (SELECT user_id FROM testes_aparelho WHERE id = t1) = dona, 'user_id deveria vir de quem está logado';
  erro := testes.falha(format('INSERT INTO testes_aparelho (creator_id, user_id, aparelho_id, aparelho, resultado) VALUES (%L, %L, %L, %L, %L)', ca, ment, 'x', 'x', '{}'));
  ASSERT erro IS NOT NULL, 'inserir em nome de outra pessoa deveria falhar';
  erro := testes.falha(format('INSERT INTO testes_aparelho (creator_id, aparelho_id, aparelho, resultado) VALUES (%L, %L, %L, %L)', cb, 'x', 'x', '{}'));
  ASSERT erro IS NOT NULL, 'inserir numa creator alheia deveria falhar';
  erro := testes.falha(format('INSERT INTO testes_aparelho (creator_id, aparelho_id, aparelho, resultado) VALUES (%L, %L, %L, %L)', ca, repeat('x', 65), 'x', '{}'));
  ASSERT erro IS NOT NULL, 'aparelho_id longo demais deveria falhar';
  erro := testes.falha(format('INSERT INTO testes_aparelho (creator_id, aparelho_id, aparelho, resultado) VALUES (%L, %L, %L, %L)', ca, 'x', 'x', jsonb_build_object('lixo', repeat('x', 40000))));
  ASSERT erro IS NOT NULL, 'resultado enorme deveria falhar';
  erro := testes.falha(format('INSERT INTO testes_aparelho (creator_id, aparelho_id, aparelho, resultado) VALUES (%L, %L, %L, %L)', ca, 'x', 'x', '[1,2]'));
  ASSERT erro IS NOT NULL, 'resultado que não é objeto deveria falhar';

  -- 2. mentora também testa o próprio aparelho
  PERFORM testes.como(ment);
  INSERT INTO testes_aparelho (creator_id, aparelho_id, aparelho, resultado) VALUES (ca, 'ap-2', 'iPhone', '{"versao":1}');

  -- 3. ler: a própria linha, ou tudo da creator se for operador; de fora não vê nada
  PERFORM testes.como(dona);
  SELECT count(*) INTO n FROM testes_aparelho; ASSERT n = 1, 'dona deveria ver só o próprio teste';
  PERFORM testes.como(ment);
  SELECT count(*) INTO n FROM testes_aparelho; ASSERT n = 1, 'mentora deveria ver só o próprio teste';
  PERFORM testes.como(oper);
  SELECT count(*) INTO n FROM testes_aparelho; ASSERT n = 2, 'operador deveria ver os testes da creator';
  PERFORM testes.como(fora);
  SELECT count(*) INTO n FROM testes_aparelho; ASSERT n = 0, 'de fora não deveria ver nada';

  -- 4. ninguém altera nem apaga pelo app
  PERFORM testes.como(dona);
  erro := testes.falha(format('UPDATE testes_aparelho SET aparelho = %L WHERE id = %L', 'y', t1));
  ASSERT erro IS NOT NULL, 'update deveria falhar';
  erro := testes.falha(format('DELETE FROM testes_aparelho WHERE id = %L', t1));
  ASSERT erro IS NOT NULL, 'delete deveria falhar';
  RESET ROLE;
END $$;

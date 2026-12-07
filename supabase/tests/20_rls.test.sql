-- Regras de acesso: cada creator só vê o que é dela; mentora só lê; ninguém apaga de verdade;
-- o histórico (eventos) não muda; anon não vê nada.
DO $$
DECLARE
  dona_a uuid := 'aaaaaaaa-0000-0000-0000-00000000000a';
  mentora_a uuid := 'aaaaaaaa-0000-0000-0000-00000000000b';
  operador uuid := 'aaaaaaaa-0000-0000-0000-00000000000c';
  dona_b uuid := 'bbbbbbbb-0000-0000-0000-00000000000a';
  estranho uuid := 'cccccccc-0000-0000-0000-00000000000a';
  ca uuid; cb uuid; pa uuid; pb uuid; sa uuid; sb uuid; ev bigint; ja uuid;
  t text; n int; erro text;
  tabelas text[] := ARRAY['produtos','amostras','roteiros','agenda','sessoes','brutos','jobs',
                          'videos','eventos','dna_docs'];
BEGIN
  -- Preparação (como dono do banco)
  INSERT INTO auth.users (id, email) VALUES (dona_a, 'dona_a@t'), (mentora_a, 'mentora_a@t'),
    (operador, 'op@t'), (dona_b, 'dona_b@t'), (estranho, 'x@t');
  INSERT INTO creators (nome) VALUES ('A') RETURNING id INTO ca;
  INSERT INTO creators (nome) VALUES ('B') RETURNING id INTO cb;
  INSERT INTO membros VALUES (ca, dona_a, 'dona'), (ca, mentora_a, 'mentora'), (ca, operador, 'operador'),
                             (cb, operador, 'operador'), (cb, dona_b, 'dona');
  INSERT INTO produtos (creator_id, slug, nome) VALUES (ca, 'pa', 'PA') RETURNING id INTO pa;
  INSERT INTO produtos (creator_id, slug, nome) VALUES (cb, 'pb', 'PB') RETURNING id INTO pb;
  INSERT INTO amostras (creator_id, produto_id, status) VALUES (ca, pa, 'tenho'), (cb, pb, 'tenho');
  INSERT INTO roteiros (creator_id, produto_id) VALUES (ca, pa), (cb, pb);
  INSERT INTO agenda (creator_id, dia) VALUES (ca, '2026-12-01'), (cb, '2026-12-01');
  INSERT INTO sessoes (creator_id, status) VALUES (ca, 'preparo') RETURNING id INTO sa;
  INSERT INTO sessoes (creator_id, status) VALUES (cb, 'preparo') RETURNING id INTO sb;
  INSERT INTO brutos (creator_id, sessao_id) VALUES (ca, sa), (cb, sb);
  INSERT INTO jobs (creator_id, sessao_id) VALUES (cb, sb);
  INSERT INTO videos (creator_id, sessao_id) VALUES (ca, sa), (cb, sb);
  INSERT INTO eventos (creator_id, user_id, tipo) VALUES (ca, dona_a, 'aprovar') RETURNING id INTO ev;
  INSERT INTO eventos (creator_id, user_id, tipo) VALUES (cb, dona_b, 'aprovar');
  INSERT INTO dna_docs (creator_id, tipo, versao, conteudo) VALUES (ca, 'perfil', 1, 'x'), (cb, 'perfil', 1, 'y');
  INSERT INTO referencias (tipo, chave) VALUES ('template', 'global1');
  INSERT INTO referencias (creator_id, tipo, chave) VALUES (cb, 'template', 'so_de_b');

  ---------------------------------------------------------------- dona de A
  PERFORM testes.como(dona_a);
  FOREACH t IN ARRAY tabelas LOOP
    EXECUTE format('SELECT count(*) FROM public.%I WHERE creator_id = %L', t, cb) INTO n;
    ASSERT n = 0, format('dona de A viu %s linhas de B em %s', n, t);
    IF t <> 'jobs' THEN
      EXECUTE format('SELECT count(*) FROM public.%I WHERE creator_id = %L', t, ca) INTO n;
      ASSERT n >= 1, format('dona de A não vê os próprios dados em %s', t);
    END IF;
  END LOOP;
  ASSERT (SELECT count(*) FROM creators) = 1, 'dona de A só vê a creator A';
  ASSERT (SELECT count(*) FROM membros) = 1, 'dona de A só vê o próprio vínculo';

  INSERT INTO produtos (creator_id, slug, nome) VALUES (ca, 'novo', 'Novo');
  UPDATE produtos SET nome = 'PA2' WHERE id = pa;
  ASSERT (SELECT nome FROM produtos WHERE id = pa) = 'PA2', 'dona de A deveria editar';
  erro := testes.falha(format($q$INSERT INTO produtos (creator_id, slug, nome) VALUES (%L, 'x', 'X')$q$, cb));
  ASSERT erro LIKE '%row-level security%', 'gravar em B deveria ser recusado: ' || erro;
  erro := testes.falha(format($q$UPDATE produtos SET creator_id = %L WHERE id = %L$q$, cb, pa));
  ASSERT erro LIKE '%row-level security%' OR erro LIKE '%creator_id%', 'mover para B deveria ser recusado: ' || erro;
  UPDATE produtos SET nome = 'invadido' WHERE id = pb;  -- não enxerga, então não altera

  -- ninguém apaga de verdade
  FOREACH t IN ARRAY tabelas || ARRAY['creators','membros'] LOOP
    erro := testes.falha(format('DELETE FROM public.%I', t));
    ASSERT erro LIKE '%permission denied%', format('DELETE em %s deveria ser negado: %s', t, erro);
  END LOOP;

  -- eventos: inclui com o próprio usuário, não altera
  INSERT INTO eventos (creator_id, user_id, tipo) VALUES (ca, dona_a, 'editar');
  erro := testes.falha(format($q$INSERT INTO eventos (creator_id, user_id, tipo) VALUES (%L, %L, 'x')$q$, ca, operador));
  ASSERT erro LIKE '%row-level security%', 'evento em nome de outra pessoa deveria ser recusado';
  erro := testes.falha(format($q$UPDATE eventos SET tipo = 'adulterado' WHERE id = %L$q$, ev));
  ASSERT erro LIKE '%permission denied%', 'UPDATE em eventos deveria ser negado';

  -- jobs: cria, mas não muda o status
  INSERT INTO jobs (creator_id, sessao_id) VALUES (ca, sa) RETURNING id INTO ja;
  erro := testes.falha(format($q$UPDATE jobs SET status = 'pronto' WHERE id = %L$q$, ja));
  ASSERT erro LIKE '%permission denied%', 'dona não deveria alterar job';

  -- referências: lê as globais, não as de B, e não grava
  ASSERT (SELECT count(*) FILTER (WHERE creator_id IS NOT NULL) FROM referencias) = 0 AND (SELECT count(*) FILTER (WHERE creator_id IS NULL) FROM referencias) >= 1, 'dona de A deveria ver só as referências globais';
  erro := testes.falha($q$INSERT INTO referencias (tipo, chave) VALUES ('template', 'x')$q$);
  ASSERT erro LIKE '%permission denied%' OR erro LIKE '%row-level security%', 'dona não grava referências';

  ---------------------------------------------------------------- conferência como dono do banco
  PERFORM testes.como_servico();
  ASSERT (SELECT nome FROM produtos WHERE id = pb) = 'PB', 'produto de B não pode ter mudado';
  FOREACH t IN ARRAY tabelas LOOP
    EXECUTE format('SELECT count(*) FROM public.%I WHERE creator_id = %L', t, ca) INTO n;
    ASSERT n >= 1, format('DELETE da dona apagou linhas de %s', t);
  END LOOP;
  ASSERT (SELECT count(*) FROM creators) = 2 AND (SELECT count(*) FROM membros) = 5, 'creators/membros apagados';
  ASSERT (SELECT tipo FROM eventos WHERE id = ev) = 'aprovar', 'evento foi alterado';
  ASSERT (SELECT status FROM jobs WHERE id = ja) = 'na_fila', 'dona mudou o status do job';
  UPDATE jobs SET status = 'processando' WHERE id = ja;
  ASSERT (SELECT status FROM jobs WHERE id = ja) = 'processando', 'service_role deveria atualizar o job';

  ---------------------------------------------------------------- mentora de A: só lê
  PERFORM testes.como(mentora_a);
  ASSERT (SELECT count(*) FROM produtos) >= 1, 'mentora deveria ler A';
  ASSERT (SELECT count(*) FROM produtos WHERE creator_id = cb) = 0, 'mentora não vê B';
  erro := testes.falha(format($q$INSERT INTO produtos (creator_id, slug, nome) VALUES (%L, 'm', 'M')$q$, ca));
  ASSERT erro LIKE '%row-level security%', 'mentora não deveria gravar';
  UPDATE produtos SET nome = 'pela mentora' WHERE id = pa;
  erro := testes.falha(format($q$INSERT INTO jobs (creator_id, sessao_id) VALUES (%L, %L)$q$, ca, sa));
  ASSERT erro LIKE '%row-level security%', 'mentora não cria job';

  ---------------------------------------------------------------- operador: A e B
  PERFORM testes.como(operador);
  ASSERT (SELECT count(DISTINCT creator_id) FROM produtos) = 2, 'operador vê A e B';
  INSERT INTO produtos (creator_id, slug, nome) VALUES (cb, 'op', 'Op');
  ASSERT (SELECT count(*) FROM referencias WHERE chave IN ('global1', 'so_de_b')) = 2, 'operador vê a global e a de B';

  ---------------------------------------------------------------- estranho: nada além das globais
  PERFORM testes.como(estranho);
  FOREACH t IN ARRAY tabelas LOOP
    EXECUTE format('SELECT count(*) FROM public.%I', t) INTO n;
    ASSERT n = 0, format('estranho viu %s linhas em %s', n, t);
  END LOOP;
  ASSERT (SELECT count(*) FROM creators) = 0, 'estranho não vê creators';
  ASSERT (SELECT count(*) FILTER (WHERE creator_id IS NOT NULL) FROM referencias) = 0 AND (SELECT count(*) FILTER (WHERE creator_id IS NULL) FROM referencias) >= 1, 'estranho vê só as referências globais';

  ---------------------------------------------------------------- anon: nada
  PERFORM testes.como_anon();
  FOREACH t IN ARRAY tabelas || ARRAY['creators','membros','referencias'] LOOP
    erro := testes.falha(format('SELECT count(*) FROM public.%I', t));
    ASSERT erro LIKE '%permission denied%', format('anon deveria ser barrado em %s: %s', t, erro);
  END LOOP;

  PERFORM testes.como_servico();
  ASSERT (SELECT nome FROM produtos WHERE id = pa) = 'PA2', 'mentora alterou produto';
END $$;

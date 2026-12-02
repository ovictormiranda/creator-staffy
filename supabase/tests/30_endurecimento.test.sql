-- Endurecimento pedido na revisão: privilégios explícitos (o Supabase de 2026 não concede nada por padrão),
-- histórico imutável, nada aponta para dados de outra creator, chaves do R2 só pelo servidor.
DO $$
DECLARE
  dona_a uuid := 'aaaaaaaa-0000-0000-0000-00000000001a';
  operador uuid := 'aaaaaaaa-0000-0000-0000-00000000001c';
  dona_b uuid := 'bbbbbbbb-0000-0000-0000-00000000001a';
  ca uuid; cb uuid; pa uuid; sa uuid; sb uuid; va uuid; ev bigint; j uuid;
  t text; erro text;
BEGIN
  INSERT INTO auth.users (id, email) VALUES (dona_a, 'a@t'), (operador, 'o@t'), (dona_b, 'b@t');
  INSERT INTO creators (nome) VALUES ('A') RETURNING id INTO ca;
  INSERT INTO creators (nome) VALUES ('B') RETURNING id INTO cb;
  INSERT INTO membros VALUES (ca, dona_a, 'dona'), (ca, operador, 'operador'), (cb, operador, 'operador'), (cb, dona_b, 'dona');
  INSERT INTO produtos (creator_id, slug, nome) VALUES (ca, 'pa', 'PA') RETURNING id INTO pa;
  INSERT INTO sessoes (creator_id, status) VALUES (ca, 'preparo') RETURNING id INTO sa;
  INSERT INTO sessoes (creator_id, status) VALUES (cb, 'preparo') RETURNING id INTO sb;
  INSERT INTO videos (creator_id, sessao_id, r2_key) VALUES (ca, sa, 'final/a.mp4') RETURNING id INTO va;
  INSERT INTO eventos (creator_id, user_id, tipo) VALUES (ca, dona_a, 'aprovar') RETURNING id INTO ev;

  -- 1. authenticated não tem DELETE nem TRUNCATE em nenhuma tabela; anon não tem nada
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    ASSERT NOT has_table_privilege('authenticated', 'public.' || t, 'DELETE'), format('authenticated tem DELETE em %s', t);
    ASSERT NOT has_table_privilege('authenticated', 'public.' || t, 'TRUNCATE'), format('authenticated tem TRUNCATE em %s', t);
    ASSERT NOT has_table_privilege('anon', 'public.' || t, 'SELECT'), format('anon lê %s', t);
    ASSERT has_table_privilege('authenticated', 'public.' || t, 'SELECT'), format('authenticated sem SELECT em %s', t);
    ASSERT has_table_privilege('service_role', 'public.' || t, 'SELECT'), format('service_role sem SELECT em %s', t);
  END LOOP;

  -- 2. dona de A: DELETE é recusado com erro (não só ignorado)
  PERFORM testes.como(dona_a);
  erro := testes.falha(format('DELETE FROM produtos WHERE id = %L', pa));
  ASSERT erro LIKE '%permission denied%', 'DELETE deveria ser negado: ' || erro;

  -- 3. não dá para apontar para a sessão de outra creator
  erro := testes.falha(format($q$INSERT INTO jobs (creator_id, sessao_id) VALUES (%L, %L)$q$, ca, sb));
  ASSERT erro LIKE '%foreign key%' OR erro LIKE '%violates%', 'job de A na sessão de B deveria falhar: ' || erro;

  -- 4. o app cria o job sempre na fila, mesmo pedindo outro status
  INSERT INTO jobs (creator_id, sessao_id, status, custo_ia_usd, worker) VALUES (ca, sa, 'pronto', 99, 'eu') RETURNING id INTO j;
  ASSERT (SELECT status FROM jobs WHERE id = j) = 'na_fila', 'job do app deveria nascer na fila';
  ASSERT (SELECT custo_ia_usd FROM jobs WHERE id = j) = 0 AND (SELECT worker FROM jobs WHERE id = j) IS NULL,
    'campos do worker não vêm do app';

  -- 5. chaves do R2 só pelo servidor
  erro := testes.falha(format($q$UPDATE videos SET r2_key = 'final/de-outra.mp4' WHERE id = %L$q$, va));
  ASSERT erro LIKE '%permission denied%', 'dona não deveria mudar r2_key: ' || erro;
  erro := testes.falha(format($q$INSERT INTO brutos (creator_id, sessao_id, r2_key) VALUES (%L, %L, 'raw/x')$q$, ca, sa));
  ASSERT erro LIKE '%permission denied%', 'dona não deveria gravar r2_key do bruto: ' || erro;
  UPDATE videos SET status = 'aprovado' WHERE id = va;  -- as outras colunas continuam editáveis
  UPDATE brutos SET ordem = 1 WHERE sessao_id = sa;  -- reordenar continua permitido (criar é do servidor, ver 60_r2)

  -- 6. eventos: data sempre do servidor; UPDATE e DELETE negados
  INSERT INTO eventos (creator_id, user_id, tipo, criado_em) VALUES (ca, dona_a, 'editar', '2000-01-01');
  ASSERT (SELECT max(criado_em) FROM eventos WHERE tipo = 'editar') > '2020-01-01', 'evento antedatado';
  erro := testes.falha(format($q$UPDATE eventos SET tipo = 'x' WHERE id = %L$q$, ev));
  ASSERT erro LIKE '%permission denied%', 'UPDATE em eventos deveria ser negado';

  -- 7. operador (membro de A e B) não move uma linha de uma creator para outra
  PERFORM testes.como(operador);
  erro := testes.falha(format($q$UPDATE produtos SET creator_id = %L WHERE id = %L$q$, cb, pa));
  ASSERT erro LIKE '%creator_id%', 'mover de creator deveria ser bloqueado: ' || erro;

  -- 8. nem a chave secret altera ou apaga o histórico
  PERFORM testes.como_servico();
  erro := testes.falha(format($q$UPDATE eventos SET tipo = 'x' WHERE id = %L$q$, ev));
  ASSERT erro IS NOT NULL, 'service_role não deveria alterar eventos';
  erro := testes.falha(format('DELETE FROM eventos WHERE id = %L', ev));
  ASSERT erro IS NOT NULL, 'service_role não deveria apagar eventos';
  UPDATE jobs SET status = 'processando' WHERE id = j;  -- o worker continua podendo
  erro := testes.falha(format($q$INSERT INTO videos (creator_id, sessao_id) VALUES (%L, %L)$q$, ca, sb));
  ASSERT erro LIKE '%foreign key%', 'nem o worker grava vídeo de A na sessão de B: ' || erro;

  -- 9. apagar a conta de alguém mantém o histórico, sem o vínculo com a pessoa
  RESET ROLE;
  DELETE FROM membros WHERE user_id = dona_a;
  DELETE FROM auth.users WHERE id = dona_a;
  ASSERT (SELECT user_id FROM eventos WHERE id = ev) IS NULL, 'evento deveria ficar sem user_id';
  ASSERT (SELECT tipo FROM eventos WHERE id = ev) = 'aprovar', 'evento deveria continuar igual';

  -- 10. a função de papéis não fica exposta em public
  ASSERT to_regprocedure('public.papel_em(uuid)') IS NULL, 'papel_em não deveria estar em public';
END $$;

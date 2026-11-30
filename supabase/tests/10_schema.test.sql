-- Estrutura: tabelas, RLS ligado, checks de status, updated_at automático e legado_id único.
DO $$
DECLARE
  tabelas text[] := ARRAY['creators','membros','produtos','amostras','roteiros','agenda','sessoes',
                          'brutos','jobs','videos','eventos','dna_docs','referencias'];
  t text;
  c uuid;
  s uuid;
  antes timestamptz;
  depois timestamptz;
  erro text;
BEGIN
  FOREACH t IN ARRAY tabelas LOOP
    ASSERT to_regclass('public.' || t) IS NOT NULL, format('falta a tabela %s', t);
    ASSERT (SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public.' || t)),
      format('RLS desligado em %s', t);
  END LOOP;

  INSERT INTO creators (nome, handle) VALUES ('Teste', '@teste') RETURNING id INTO c;
  INSERT INTO sessoes (creator_id, tipo, status) VALUES (c, 'normal', 'preparo') RETURNING id INTO s;

  erro := testes.falha(format($q$INSERT INTO sessoes (creator_id, tipo, status) VALUES (%L, 'outro', 'x')$q$, c));
  ASSERT erro LIKE '%check%', 'tipo de sessão inválido deveria falhar no check';
  erro := testes.falha(format($q$INSERT INTO jobs (creator_id, sessao_id, status) VALUES (%L, %L, 'quase')$q$, c, s));
  ASSERT erro LIKE '%check%', 'status de job inválido deveria falhar';
  erro := testes.falha(format($q$INSERT INTO videos (creator_id, sessao_id, status) VALUES (%L, %L, 'talvez')$q$, c, s));
  ASSERT erro LIKE '%check%', 'status de vídeo inválido deveria falhar';
  erro := testes.falha(format($q$INSERT INTO membros (creator_id, user_id, papel) VALUES (%L, gen_random_uuid(), 'chefe')$q$, c));
  ASSERT erro IS NOT NULL, 'papel inválido deveria falhar';

  -- valores padrão e colunas comuns
  INSERT INTO jobs (creator_id, sessao_id) VALUES (c, s);
  ASSERT (SELECT status FROM jobs WHERE sessao_id = s) = 'na_fila', 'job começa na fila';
  ASSERT (SELECT is_teste FROM sessoes WHERE id = s) = false, 'is_teste padrão é false';
  ASSERT (SELECT deleted_at FROM sessoes WHERE id = s) IS NULL, 'deleted_at começa vazio';

  -- updated_at muda sozinho num UPDATE
  INSERT INTO sessoes (creator_id, tipo, status, updated_at) VALUES (c, 'normal', 'preparo', '2000-01-01')
    RETURNING id, updated_at INTO s, antes;
  UPDATE sessoes SET status = 'gravado' WHERE id = s;
  SELECT updated_at INTO depois FROM sessoes WHERE id = s;
  ASSERT depois > antes, 'updated_at deveria ser atualizado pelo gatilho';

  -- legado_id único por creator (importação idempotente)
  INSERT INTO videos (creator_id, sessao_id, legado_id) VALUES (c, s, 'v1');
  erro := testes.falha(format($q$INSERT INTO videos (creator_id, sessao_id, legado_id) VALUES (%L, %L, 'v1')$q$, c, s));
  ASSERT erro LIKE '%duplicate%' OR erro LIKE '%unique%', 'legado_id repetido deveria falhar';

  -- referência global (sem creator) também é única por tipo e chave
  INSERT INTO referencias (tipo, chave, dados) VALUES ('template', 't1', '{}');
  erro := testes.falha($q$INSERT INTO referencias (tipo, chave, dados) VALUES ('template', 't1', '{}')$q$);
  ASSERT erro LIKE '%duplicate%' OR erro LIKE '%unique%', 'referência global repetida deveria falhar';

  -- eventos não têm lixeira nem updated_at
  ASSERT NOT EXISTS (SELECT 1 FROM information_schema.columns
                     WHERE table_name = 'eventos' AND column_name IN ('deleted_at','updated_at')),
    'eventos é só inclusão';
END $$;

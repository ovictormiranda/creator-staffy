-- 07h: cada vídeo sabe de que edição veio; "editar de novo" com motivo, sem perder a edição anterior.
DO $$
DECLARE
  dona uuid := 'aaaaaaaa-0000-0000-0000-0000000000a1';
  ment uuid := 'aaaaaaaa-0000-0000-0000-0000000000a2';
  ca uuid; s1 uuid; s2 uuid; s3 uuid; j0 uuid; j1 uuid; j2 uuid; b3 uuid; r record; erro text; n int;
  v1 uuid := gen_random_uuid(); fim bigint := 1764800000000; ini bigint := 1764799000000;
BEGIN
  INSERT INTO auth.users (id, email) VALUES (dona, 'da@t'), (ment, 'ma@t');
  INSERT INTO creators (nome) VALUES ('A17') RETURNING id INTO ca;
  INSERT INTO membros VALUES (ca, dona, 'dona'), (ca, ment, 'mentora');
  -- s1: revisada (validado), com bruto e 2 vídeos de um job pronto (backfill já rodou: liga-se à mão aqui)
  INSERT INTO sessoes (creator_id, status, tempos, config) VALUES (ca, 'validado', jsonb_build_object('val_ini', ini, 'val_fim', fim), '{}') RETURNING id INTO s1;
  INSERT INTO brutos (creator_id, sessao_id, ordem, nome, status, tamanho_bytes) VALUES (ca, s1, 1, 'b.mov', 'enviado', 10);
  INSERT INTO jobs (creator_id, sessao_id, status) VALUES (ca, s1, 'pronto') RETURNING id INTO j0;
  INSERT INTO videos (creator_id, sessao_id, n, status, job_id) VALUES (ca, s1, 1, 'aprovado', j0), (ca, s1, 2, 'reprovado', j0);
  -- s2: sem vídeo; s3: vídeo, mas bruto apagado para liberar espaço
  INSERT INTO sessoes (creator_id, status) VALUES (ca, 'bruto') RETURNING id INTO s2;
  INSERT INTO sessoes (creator_id, status) VALUES (ca, 'validado') RETURNING id INTO s3;
  INSERT INTO brutos (creator_id, sessao_id, ordem, nome, status, tamanho_bytes, arquivo_apagado_em) VALUES (ca, s3, 1, 'c.mov', 'enviado', 10, now());
  INSERT INTO videos (creator_id, sessao_id, n, status) VALUES (ca, s3, 1, 'aprovado');

  PERFORM testes.como(ment);
  erro := testes.falha(format('SELECT reeditar_sessao(%L, %L)', s1, 'quero de novo')); ASSERT erro IS NOT NULL, 'mentora não reedita';
  RESET ROLE;

  PERFORM testes.como(dona);
  erro := testes.falha(format('SELECT reeditar_sessao(%L, %L)', s1, ' ok ')); ASSERT erro = 'motivo_curto', 'motivo curto: ' || erro;
  erro := testes.falha(format('SELECT reeditar_sessao(%L, %L)', s1, repeat('a', 501))); ASSERT erro = 'motivo_longo', 'motivo longo: ' || erro;
  erro := testes.falha(format('SELECT reeditar_sessao(%L, %L)', s2, 'quero de novo')); ASSERT erro = 'sem_edicao', 'sem edição: ' || erro;
  erro := testes.falha(format('SELECT reeditar_sessao(%L, %L)', s3, 'quero de novo')); ASSERT erro = 'bruto_apagado', 'bruto apagado: ' || erro;
  SELECT reeditar_sessao(s1, '  cortes ruins  ') INTO j1;
  RESET ROLE;

  SELECT * INTO r FROM jobs WHERE id = j1;
  ASSERT r.status = 'na_fila' AND r.motivo = 'cortes ruins' AND r.sessao_id = s1, 'job novo com motivo';
  SELECT * INTO r FROM sessoes WHERE id = s1;
  ASSERT r.status = 'gravado', 'sessão volta para gravado';
  ASSERT NOT (r.tempos ? 'val_fim') AND (r.tempos->>'val_ini')::bigint = ini, 'val_fim sai, val_ini fica';
  ASSERT r.config #> '{pausas,val}' -> -1 = jsonb_build_array(fim, NULL), 'pausa aberta desde o fim da revisão: ' || (r.config)::text;
  SELECT count(*) INTO n FROM eventos WHERE tipo = 'reeditar' AND alvo_id = s1::text AND depois->>'motivo' = 'cortes ruins';
  ASSERT n = 1, 'evento reeditar';
  SELECT count(*) INTO n FROM videos WHERE sessao_id = s1 AND job_id = j0; ASSERT n = 2, 'Edição 1 intacta';

  PERFORM testes.como(dona);
  erro := testes.falha(format('SELECT reeditar_sessao(%L, %L)', s1, 'de novo')); ASSERT erro = 'edicao_andando', 'andando: ' || erro;
  RESET ROLE;

  -- worker publica a Edição 2: vídeo leva o job
  PERFORM testes.como_servico();
  PERFORM worker_sinal('mac-z', '0.1');
  SELECT * INTO r FROM claim_job('mac-z'); ASSERT r.id = j1, 'worker pega a re-edição';
  PERFORM publicar_videos(j1, 'pronto', jsonb_build_array(jsonb_build_object('id', v1, 'n', 1, 'textos', '{}'::jsonb)), '{}');
  RESET ROLE;
  ASSERT (SELECT job_id FROM videos WHERE id = v1) = j1, 'publicar grava job_id';

  -- revisão de novo: mesmo val_ini, pausa fechada
  PERFORM testes.como(dona);
  PERFORM iniciar_revisao(s1);
  RESET ROLE;
  SELECT * INTO r FROM sessoes WHERE id = s1;
  ASSERT r.status = 'validando' AND (r.tempos->>'val_ini')::bigint = ini, 'cronômetro continua';
  ASSERT (r.config #> '{pausas,val}' -> -1 -> 1) <> 'null'::jsonb, 'pausa fechada ao reiniciar';

  -- sessão validando (sem val_fim) reeditada: pausa aberta agora
  UPDATE jobs SET status = 'pronto' WHERE id = j1;
  PERFORM testes.como(dona);
  SELECT reeditar_sessao(s1, 'outra vez sim') INTO j2;
  RESET ROLE;
  SELECT * INTO r FROM sessoes WHERE id = s1;
  ASSERT r.status = 'gravado' AND (r.config #> '{pausas,val}' -> -1 -> 1) = 'null'::jsonb, 'pausa aberta ao reeditar em validando';
END $$;

-- backfill: vídeo antigo de sessão com job pronto recebe o job mais recente
DO $$
DECLARE ca uuid; s uuid; ja uuid; jb uuid; v uuid;
BEGIN
  INSERT INTO creators (nome) VALUES ('A18') RETURNING id INTO ca;
  INSERT INTO sessoes (creator_id, status) VALUES (ca, 'validado') RETURNING id INTO s;
  INSERT INTO jobs (creator_id, sessao_id, status, created_at) VALUES (ca, s, 'pronto', now() - interval '2 day') RETURNING id INTO ja;
  INSERT INTO jobs (creator_id, sessao_id, status, created_at) VALUES (ca, s, 'pronto', now() - interval '1 day') RETURNING id INTO jb;
  INSERT INTO videos (creator_id, sessao_id, n, status) VALUES (ca, s, 1, 'pendente') RETURNING id INTO v;
  PERFORM privado.ligar_videos_aos_jobs();
  ASSERT (SELECT job_id FROM videos WHERE id = v) = jb, 'backfill usa o job pronto mais recente';
END $$;

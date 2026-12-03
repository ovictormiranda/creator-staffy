-- 08b: barrado escondido da creator; liberar, descartar e tentar de novo só para o operador.
DO $$
DECLARE
  dona uuid := 'aaaaaaaa-0000-0000-0000-0000000000b1';
  oper uuid := 'aaaaaaaa-0000-0000-0000-0000000000b2';
  ca uuid; s1 uuid; s2 uuid; j1 uuid; j2 uuid; r record; qtd int; erro text;
  vp uuid := gen_random_uuid(); vq uuid := gen_random_uuid(); vb uuid := gen_random_uuid();
  fim bigint := 1764800000000;
BEGIN
  INSERT INTO auth.users (id, email) VALUES (dona, 'db@t'), (oper, 'ob@t');
  INSERT INTO creators (nome) VALUES ('A19') RETURNING id INTO ca;
  INSERT INTO membros VALUES (ca, dona, 'dona'), (ca, oper, 'operador');
  INSERT INTO sessoes (creator_id, status, tempos, config) VALUES (ca, 'validado', jsonb_build_object('val_ini', fim - 1000, 'val_fim', fim), '{}') RETURNING id INTO s1;
  INSERT INTO brutos (creator_id, sessao_id, ordem, nome, status, tamanho_bytes) VALUES (ca, s1, 1, 'b.mov', 'enviado', 10);
  INSERT INTO jobs (creator_id, sessao_id, status) VALUES (ca, s1, 'processando') RETURNING id INTO j1;

  -- publicar com 2 pendentes e 1 barrado
  PERFORM testes.como_servico();
  qtd := publicar_videos(j1, 'precisa_ajuda', jsonb_build_array(
    jsonb_build_object('id', vp, 'n', 1), jsonb_build_object('id', vq, 'n', 2),
    jsonb_build_object('id', vb, 'n', 3, 'status', 'barrado', 'motivo', 'palavra')), '{}');
  ASSERT qtd = 3, 'publica os 3';
  erro := testes.falha(format('SELECT publicar_videos(%L, ''pronto'', %L, ''{}'')', j1,
    jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'n', 9, 'status', 'aprovado'))));
  RESET ROLE;
  ASSERT (SELECT status = 'barrado' AND motivo = 'palavra' FROM videos WHERE id = vb), 'barrado com motivo';
  ASSERT (SELECT n_videos FROM privado.avisos_job WHERE job_id = j1) = 2, 'aviso conta só os não barrados';

  -- leitura: dona não vê barrado; operador vê
  PERFORM testes.como(dona);
  SELECT count(*) INTO qtd FROM videos WHERE id = vb; ASSERT qtd = 0, 'dona não lê barrado';
  SELECT count(*) INTO qtd FROM videos WHERE sessao_id = s1; ASSERT qtd = 2, 'dona lê os outros';
  erro := testes.falha(format('UPDATE videos SET status = ''barrado'' WHERE id = %L', vp)); ASSERT erro IS NOT NULL, 'dona não barra';
  erro := testes.falha(format('SELECT revisar_video(%L, ''aprovado'', NULL, 0)', vb)); ASSERT erro IS NOT NULL, 'revisar barrado falha';
  erro := testes.falha(format('SELECT liberar_video(%L)', vb)); ASSERT erro IS NOT NULL, 'dona não libera';
  erro := testes.falha(format('SELECT descartar_video(%L, NULL)', vp)); ASSERT erro IS NOT NULL, 'dona não descarta';
  erro := testes.falha(format('SELECT tentar_de_novo(%L)', j1)); ASSERT erro IS NOT NULL, 'dona não tenta de novo';
  RESET ROLE;
  PERFORM testes.como(oper);
  SELECT count(*) INTO qtd FROM videos WHERE id = vb; ASSERT qtd = 1, 'operador lê barrado';
  erro := testes.falha(format('UPDATE videos SET status = ''pendente'' WHERE id = %L', vb)); ASSERT erro IS NOT NULL, 'status de barrado só pela função';
  erro := testes.falha(format('SELECT tentar_de_novo(%L)', j1)); ASSERT erro = 'tem_videos', 'tem vídeo dela: ' || coalesce(erro, '');
  RESET ROLE;

  -- liberar ×3 (outro barrado criado à mão) → um aviso com 3, sessão validado reabre
  UPDATE privado.avisos_job SET enviado_em = now() WHERE job_id = j1;
  INSERT INTO videos (creator_id, sessao_id, job_id, n, status) VALUES (ca, s1, j1, 4, 'barrado'), (ca, s1, j1, 5, 'barrado');
  PERFORM testes.como(oper);
  PERFORM liberar_video(vb);
  PERFORM liberar_video((SELECT id FROM videos WHERE sessao_id = s1 AND n = 4));
  PERFORM liberar_video((SELECT id FROM videos WHERE sessao_id = s1 AND n = 5));
  erro := testes.falha(format('SELECT liberar_video(%L)', vp)); ASSERT erro IS NOT NULL, 'liberar não barrado falha';
  RESET ROLE;
  SELECT * INTO r FROM privado.avisos_job WHERE job_id = j1;
  ASSERT r.tipo = 'pronto' AND r.n_videos = 3 AND r.enviado_em IS NULL, 'um aviso com 3: ' || r.n_videos;
  SELECT count(*) INTO qtd FROM eventos WHERE tipo = 'liberar'; ASSERT qtd = 3, 'evento liberar ×3';
  SELECT * INTO r FROM sessoes WHERE id = s1;
  ASSERT r.status = 'gravado' AND NOT (r.tempos ? 'val_fim') AND r.config #> '{pausas,val}' -> -1 = jsonb_build_array(fim, NULL), 'sessão reabre somando';
  ASSERT (SELECT status = 'pendente' AND motivo IS NULL FROM videos WHERE id = vb), 'liberado vira pendente';

  -- descartar
  PERFORM testes.como(oper);
  PERFORM descartar_video(vq, 'tremido');
  RESET ROLE;
  ASSERT (SELECT na_lixeira_em IS NOT NULL FROM videos WHERE id = vq), 'descartado na lixeira';
  ASSERT EXISTS (SELECT 1 FROM eventos WHERE tipo = 'descartar' AND motivo = 'tremido'), 'evento descartar';

  -- tentar de novo: job só com barrados
  INSERT INTO sessoes (creator_id, status) VALUES (ca, 'gravado') RETURNING id INTO s2;
  INSERT INTO jobs (creator_id, sessao_id, status, tentativas, etapa) VALUES (ca, s2, 'precisa_ajuda', 2, 'publicar') RETURNING id INTO j2;
  INSERT INTO videos (creator_id, sessao_id, job_id, n, status) VALUES (ca, s2, j2, 1, 'barrado');
  PERFORM testes.como(oper);
  PERFORM tentar_de_novo(j2);
  RESET ROLE;
  SELECT * INTO r FROM jobs WHERE id = j2;
  ASSERT r.status = 'na_fila' AND r.rodada = 1 AND r.tentativas = 0 AND r.etapa IS NULL, 'job volta para a fila';
  ASSERT (SELECT na_lixeira_em IS NOT NULL FROM videos WHERE job_id = j2), 'barrados para a lixeira';
END $$;

-- liberáveis: sessão com barrado fora da lixeira não é liberável
DO $$
DECLARE ca uuid; s uuid; j uuid; qtd int;
BEGIN
  INSERT INTO creators (nome) VALUES ('A20') RETURNING id INTO ca;
  INSERT INTO sessoes (creator_id, status) VALUES (ca, 'validado') RETURNING id INTO s;
  INSERT INTO brutos (creator_id, sessao_id, ordem, nome, status, tamanho_bytes) VALUES (ca, s, 1, 'c.mov', 'enviado', 10);
  INSERT INTO jobs (creator_id, sessao_id, status) VALUES (ca, s, 'pronto');
  INSERT INTO videos (creator_id, sessao_id, n, status) VALUES (ca, s, 1, 'aprovado');
  -- barrado de uma edição que pediu ajuda segura o bruto; o de uma edição pronta (regra dos 80%) não
  INSERT INTO jobs (creator_id, sessao_id, status) VALUES (ca, s, 'precisa_ajuda') RETURNING id INTO j;
  INSERT INTO videos (creator_id, sessao_id, job_id, n, status) VALUES (ca, s, j, 2, 'barrado');
  SELECT count(*) INTO qtd FROM privado.liberaveis(ca); ASSERT qtd = 0, 'barrado de edição pedindo ajuda segura o bruto';
  UPDATE jobs SET status = 'pronto' WHERE id = j;
  SELECT count(*) INTO qtd FROM privado.liberaveis(ca); ASSERT qtd = 1, 'barrado de edição pronta não segura o bruto';
END $$;

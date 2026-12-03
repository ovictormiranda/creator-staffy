-- 08a: fila do worker, retomada, falhas, publicação e avisos de job.
DO $$
DECLARE
  dona uuid := 'aaaaaaaa-0000-0000-0000-0000000000fa';
  oper uuid := 'aaaaaaaa-0000-0000-0000-0000000000fc';
  ca uuid; s1 uuid; s2 uuid; j1 uuid; j2 uuid; j uuid; r record; n int; st text; erro text;
  v1 uuid := gen_random_uuid(); v2 uuid := gen_random_uuid();
BEGIN
  INSERT INTO auth.users (id, email) VALUES (dona, 'df@t'), (oper, 'of@t');
  INSERT INTO creators (nome) VALUES ('A16') RETURNING id INTO ca;
  INSERT INTO membros VALUES (ca, dona, 'dona'), (ca, oper, 'operador');
  INSERT INTO sessoes (creator_id, status, config) VALUES (ca, 'gravado', '{"produto_nome":"Saia"}') RETURNING id INTO s1;
  INSERT INTO sessoes (creator_id, status) VALUES (ca, 'gravado') RETURNING id INTO s2;
  INSERT INTO jobs (creator_id, sessao_id, created_at) VALUES (ca, s1, now() - interval '2 min') RETURNING id INTO j1;
  INSERT INTO jobs (creator_id, sessao_id) VALUES (ca, s2) RETURNING id INTO j2;

  -- só service_role
  PERFORM testes.como(oper);
  erro := testes.falha('SELECT * FROM claim_job(''x'')'); ASSERT erro IS NOT NULL, 'app não pega job';
  erro := testes.falha(format('SELECT publicar_videos(%L, ''pronto'', ''[]'', ''{}'')', j1)); ASSERT erro IS NOT NULL, 'app não publica';
  RESET ROLE;

  PERFORM testes.como_servico();
  PERFORM worker_sinal('mac-a', '0.1'); PERFORM worker_sinal('mac-b', '0.1');
  SELECT * INTO r FROM claim_job('mac-a'); ASSERT r.id = j1 AND r.status = 'processando' AND r.tentativas = 1, 'pega o mais antigo';
  SELECT * INTO r FROM claim_job('mac-b'); ASSERT r.id = j2, 'outro worker pega outro job';
  SELECT * INTO r FROM claim_job('mac-a'); ASSERT r.id = j1 AND r.tentativas = 1, 'retoma o próprio job sem contar tentativa';
  RESET ROLE;

  -- worker sem sinal há 16 min: job volta para a fila sem contar tentativa
  UPDATE privado.workers SET sinal_em = now() - interval '16 min' WHERE id = 'mac-b';
  PERFORM testes.como_servico();
  SELECT * INTO r FROM claim_job('mac-c');
  RESET ROLE;
  ASSERT r.id = j2 AND r.worker = 'mac-c' AND r.tentativas = 1, 'job parado volta e é pego de novo sem gastar tentativa';

  PERFORM testes.como_servico();
  PERFORM job_etapa(j1, 'transcrever', '{"bloco":1}');
  RESET ROLE;
  ASSERT (SELECT etapa FROM jobs WHERE id = j1) = 'transcrever', 'etapa gravada';
  ASSERT jsonb_array_length((SELECT log FROM jobs WHERE id = j1)) = 1, 'log acrescentado';

  -- falhas: < 3 volta para a fila; definitivo vira precisa_ajuda e avisa
  PERFORM testes.como_servico();
  st := job_falhou(j2, 'rede caiu', false);
  RESET ROLE;
  ASSERT st = 'na_fila', 'falha comum volta para a fila';
  ASSERT (SELECT proxima_em > now() FROM jobs WHERE id = j2), 'espera antes de tentar de novo';
  PERFORM testes.como_servico();
  SELECT * INTO r FROM claim_job('mac-z');
  RESET ROLE;
  ASSERT r.id IS NULL, 'não pega antes da hora';
  UPDATE jobs SET tentativas = 3, status = 'processando' WHERE id = j2;
  PERFORM testes.como_servico();
  st := job_falhou(j2, 'rede caiu', false);
  RESET ROLE;
  ASSERT st = 'erro', 'terceira falha vira erro';
  ASSERT (SELECT tipo FROM privado.avisos_job WHERE job_id = j2) = 'ajuda', 'erro avisa o operador';
  PERFORM testes.como_servico();
  ASSERT job_falhou(j2, 'de novo', false) = 'erro', 'job fechado não muda';
  RESET ROLE;

  -- publicar pronto: insere, idempotente, aviso para a dona
  PERFORM testes.como_servico();
  n := publicar_videos(j1, 'pronto', jsonb_build_array(
    jsonb_build_object('id', v1, 'n', 1, 'nome', 'G1', 'fala', 'oi', 'duracao_s', 30.5, 'r2_key', 'c/x/final/a.mp4', 'capa_r2_key', 'c/x/capas/a.jpg', 'textos', '{"headline":{"hist":["h"],"i":0}}'::jsonb),
    jsonb_build_object('id', v2, 'n', 2, 'nome', 'G1b', 'fala', 'oi', 'duracao_s', 40, 'r2_key', 'k2', 'capa_r2_key', 'c2', 'textos', '{}'::jsonb)),
    '{"custo_ia_usd": 0.21}');
  ASSERT n = 2, 'dois vídeos publicados';
  n := publicar_videos(j1, 'pronto', jsonb_build_array(jsonb_build_object('id', v1, 'n', 1)), '{}');
  ASSERT n = 0, 'publicar de novo não duplica';
  RESET ROLE;
  ASSERT (SELECT count(*) FROM videos WHERE sessao_id = s1) = 2, 'vídeos na sessão';
  ASSERT (SELECT status FROM videos WHERE id = v1) = 'pendente', 'vídeo pendente';
  ASSERT (SELECT status FROM jobs WHERE id = j1) = 'pronto', 'job pronto';
  ASSERT (SELECT custo_ia_usd FROM jobs WHERE id = j1) = 0.21, 'custo gravado';

  PERFORM testes.como_servico();
  SELECT * INTO r FROM avisos_job_pendentes() WHERE job_id = j1;
  ASSERT r.tipo = 'pronto' AND r.destinatarios = ARRAY[dona] AND r.produto = 'Saia' AND r.n_videos = 2, 'aviso pronto para a dona';
  SELECT * INTO r FROM avisos_job_pendentes() WHERE job_id = j2;
  ASSERT r.tipo = 'ajuda' AND r.destinatarios = ARRAY[oper], 'aviso de ajuda para o operador';
  ASSERT marcar_aviso_job(j1), 'marca uma vez';
  ASSERT NOT marcar_aviso_job(j1), 'não marca de novo';
  ASSERT NOT EXISTS (SELECT 1 FROM avisos_job_pendentes() WHERE job_id = j1), 'some da lista';

  -- publicação parcial: precisa_ajuda publica os bons e avisa só o operador
  UPDATE jobs SET status = 'processando' WHERE id = j2;
  n := publicar_videos(j2, 'precisa_ajuda', jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'n', 1, 'r2_key', 'k')), '{"motivo":"só 1 de 4"}');
  ASSERT n = 1, 'bom publicado';
  SELECT * INTO r FROM avisos_job_pendentes() WHERE job_id = j2;
  ASSERT r.tipo = 'ajuda' AND r.motivo = 'só 1 de 4', 'só o operador é avisado';
  RESET ROLE;
  ASSERT (SELECT status FROM jobs WHERE id = j2) = 'precisa_ajuda', 'job precisa de ajuda';

  -- retomada do próprio job: no máximo 3 vezes, depois erro e aviso
  INSERT INTO jobs (creator_id, sessao_id) VALUES (ca, s2) RETURNING id INTO j;
  PERFORM testes.como_servico();
  PERFORM worker_sinal('mac-r', '0.1');
  SELECT * INTO r FROM claim_job('mac-r');
  SELECT * INTO r FROM claim_job('mac-r'); SELECT * INTO r FROM claim_job('mac-r'); SELECT * INTO r FROM claim_job('mac-r');
  ASSERT r.id = j AND r.retomadas = 3, 'retomou 3 vezes';
  SELECT * INTO r FROM claim_job('mac-r');
  RESET ROLE;
  ASSERT (SELECT status FROM jobs WHERE id = j) = 'erro', 'na quarta queda vira erro';
  ASSERT (SELECT tipo FROM privado.avisos_job WHERE job_id = j) = 'ajuda', 'e avisa o operador';

  -- progresso: só o worker grava, e só em job andando
  UPDATE jobs SET status = 'processando' WHERE id = j1;
  PERFORM testes.como_servico();
  PERFORM job_progresso(j1, '{"etapa":"montar","pct":45}');
  PERFORM job_progresso(j2, '{"etapa":"montar","pct":99}');
  RESET ROLE;
  ASSERT (SELECT progresso->>'pct' FROM jobs WHERE id = j1) = '45' AND (SELECT progresso ? 'em' FROM jobs WHERE id = j1), 'progresso gravado';
  ASSERT (SELECT progresso FROM jobs WHERE id = j2) IS NULL, 'job fechado não muda';
  PERFORM testes.como(dona);
  erro := testes.falha(format('SELECT job_progresso(%L, ''{}'')', j1)); ASSERT erro IS NOT NULL, 'app não grava progresso';
  ASSERT (SELECT progresso->>'pct' FROM jobs WHERE id = j1) = '45', 'dona lê o progresso';
  ASSERT worker_vivo() IS NOT NULL, 'app lê o sinal de vida';
  RESET ROLE;
END $$;

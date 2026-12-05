-- 09: resumo por sessão (etapas da Curadoria e dos Produtos), com o RLS de quem pede.
DO $$
DECLARE
  dona uuid := 'aaaaaaaa-0000-0000-0000-0000000000d1';
  outra uuid := 'aaaaaaaa-0000-0000-0000-0000000000d2';
  ca uuid; cb uuid; s1 uuid; s2 uuid; s3 uuid; j1 uuid; j2 uuid; jv uuid; r record; n int;
BEGIN
  INSERT INTO auth.users (id, email) VALUES (dona, 'dd@t'), (outra, 'od@t');
  INSERT INTO creators (nome) VALUES ('A21') RETURNING id INTO ca;
  INSERT INTO creators (nome) VALUES ('B21') RETURNING id INTO cb;
  INSERT INTO membros VALUES (ca, dona, 'dona'), (cb, outra, 'dona');
  INSERT INTO sessoes (creator_id, status, roteiro) VALUES (ca, 'preparando',
    '{"ganchos":[1,2,3,4,5],"feitos":{"g0":true,"g3":true,"g4":false,"c0":true,"m1b":true}}') RETURNING id INTO s1;
  INSERT INTO sessoes (creator_id, status) VALUES (ca, 'gravado') RETURNING id INTO s2;
  INSERT INTO jobs (creator_id, sessao_id, status) VALUES (ca, s2, 'processando') RETURNING id INTO j1;
  INSERT INTO sessoes (creator_id, status) VALUES (ca, 'validado') RETURNING id INTO s3;
  -- edição antiga (não conta) e a atual com 28 aprovados (25 postados), 2 reprovados, 1 barrado, 1 na lixeira
  INSERT INTO jobs (creator_id, sessao_id, status, created_at) VALUES (ca, s3, 'pronto', now() - interval '2 days') RETURNING id INTO jv;
  INSERT INTO jobs (creator_id, sessao_id, status, created_at) VALUES (ca, s3, 'pronto', now() - interval '1 day') RETURNING id INTO j2;
  INSERT INTO videos (creator_id, sessao_id, job_id, n, status) SELECT ca, s3, jv, g, 'pendente' FROM generate_series(1, 7) g;
  INSERT INTO videos (creator_id, sessao_id, job_id, n, status, postado_em) SELECT ca, s3, j2, g, 'aprovado', CASE WHEN g <= 25 THEN now() END FROM generate_series(1, 28) g;
  INSERT INTO videos (creator_id, sessao_id, job_id, n, status) VALUES (ca, s3, j2, 29, 'reprovado'), (ca, s3, j2, 30, 'reprovado'), (ca, s3, j2, 31, 'barrado');
  INSERT INTO videos (creator_id, sessao_id, job_id, n, status, na_lixeira_em) VALUES (ca, s3, j2, 32, 'pendente', now());

  PERFORM testes.como(dona);
  SELECT * INTO r FROM resumo_sessoes(ca) WHERE id = s1;
  ASSERT r.status = 'preparando' AND r.ganchos = 5 AND r.ganchos_feitos = 2 AND r.total = 0 AND NOT r.andando, 'curadoria: ' || r::text;
  SELECT * INTO r FROM resumo_sessoes(ca) WHERE id = s2;
  ASSERT r.andando AND r.total = 0 AND r.ganchos = 0, 'edição andando: ' || r::text;
  SELECT * INTO r FROM resumo_sessoes(ca) WHERE id = s3;
  ASSERT r.total = 30 AND r.pendentes = 0 AND r.aprovados = 28 AND r.postados = 25 AND NOT r.andando AND NOT r.na_lixeira, 'finalizado: ' || r::text;
  SELECT count(*) INTO n FROM resumo_sessoes(ca); ASSERT n = 3, 'três sessões';
  RESET ROLE;

  PERFORM testes.como(outra);
  SELECT count(*) INTO n FROM resumo_sessoes(ca); ASSERT n = 0, 'dona de outra creator não vê nada';
  RESET ROLE;
END $$;

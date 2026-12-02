-- Plano 07b2: preparar sem duplicar, salvar com conferência de versão (e eventos juntos), limite da IA.
DO $$
DECLARE
  dona uuid := 'aaaaaaaa-0000-0000-0000-00000000008a';
  oper uuid := 'aaaaaaaa-0000-0000-0000-00000000008c';
  ment uuid := 'aaaaaaaa-0000-0000-0000-00000000008d';
  fora uuid := 'aaaaaaaa-0000-0000-0000-00000000008f';
  ca uuid; pa uuid; grav uuid; sem uuid; s1 uuid; s2 uuid; s3 uuid; s4 uuid; s5 uuid;
  base timestamptz; r jsonb; n int; erro text; ok boolean;
BEGIN
  INSERT INTO auth.users (id, email) VALUES (dona, 'd8@t'), (oper, 'o8@t'), (ment, 'm8@t'), (fora, 'f8@t');
  INSERT INTO creators (nome) VALUES ('A8') RETURNING id INTO ca;
  INSERT INTO membros VALUES (ca, dona, 'dona'), (ca, oper, 'operador'), (ca, ment, 'mentora');
  INSERT INTO produtos (creator_id, slug, nome) VALUES (ca, 'p8', 'P8') RETURNING id INTO pa;

  -- 1. dois toques em Preparar na mesma gravação → a mesma sessão, ligada ao compromisso
  PERFORM testes.como(dona);
  INSERT INTO compromissos (creator_id, tipo, titulo, produto_id, inicio, fim)
    VALUES (ca, 'gravacao', 'Gravar', pa, '2026-12-05 12:00Z', '2026-12-05 13:00Z') RETURNING id INTO grav;
  s1 := preparar_sessao(grav, '2026-12-05 12:00Z', pa, 'normal', '{"cen":null}', '{"ganchos":[]}', '{"prep_ini":1}');
  s2 := preparar_sessao(grav, '2026-12-05 12:00Z', pa, 'normal', '{}', '{}', '{}');
  ASSERT s1 = s2, 'preparar duas vezes criou duas sessões';
  ASSERT (SELECT sessao_id FROM compromissos WHERE id = grav) = s1, 'compromisso não ficou ligado à sessão';
  ASSERT (SELECT status FROM sessoes WHERE id = s1) = 'preparando', 'sessão deveria nascer preparando';
  ASSERT (SELECT roteiro FROM sessoes WHERE id = s1) = '{"ganchos":[]}'::jsonb, 'roteiro não foi gravado';

  -- 2. série semanal: cada ocorrência tem a sua sessão
  INSERT INTO compromissos (creator_id, tipo, titulo, produto_id, inicio, fim, rrule)
    VALUES (ca, 'gravacao', 'Toda sexta', pa, '2026-12-04 12:00Z', '2026-12-04 13:00Z', 'FREQ=WEEKLY;BYDAY=FR') RETURNING id INTO sem;
  s3 := preparar_sessao(sem, '2026-12-04 12:00Z', pa, 'normal', '{}', '{}', '{}');
  s4 := preparar_sessao(sem, '2026-12-11 12:00Z', pa, 'normal', '{}', '{}', '{}');
  ASSERT s3 <> s4, 'ocorrências diferentes deveriam ter sessões diferentes';
  ASSERT preparar_sessao(sem, '2026-12-11 12:00Z', pa, 'normal', '{}', '{}', '{}') = s4, 'ocorrência preparou duas vezes';
  ASSERT (SELECT sessao_id FROM compromissos WHERE id = sem) IS NULL, 'série semanal não guarda sessão na série';
  -- sem compromisso (vídeo único): só cria
  s5 := preparar_sessao(NULL, NULL, pa, 'unico', '{"formato":"tutorial"}', '{}', '{}');
  ASSERT (SELECT tipo FROM sessoes WHERE id = s5) = 'unico', 'único deveria nascer unico';

  -- 3. operador salva com a base certa → ok, eventos com o user_id dele
  PERFORM testes.como(oper);
  SELECT updated_at INTO base FROM sessoes WHERE id = s1;
  r := salvar_sessao(s1, base, 'preparando', '{"cen":3}', '{"ganchos":[1]}', '{"prep_ini":1}',
    '[{"tipo":"editar","alvo_tipo":"sessao.ganchos","alvo_id":"x#0","antes":"a","depois":"b"}]');
  ASSERT (r->>'ok')::boolean, 'salvar com a base certa deveria passar: ' || r::text;
  ASSERT (SELECT config->>'cen' FROM sessoes WHERE id = s1) = '3', 'config não foi salvo';
  SELECT count(*) INTO n FROM eventos WHERE alvo_id = 'x#0' AND user_id = oper AND creator_id = ca AND depois = '"b"'::jsonb;
  ASSERT n = 1, 'evento do operador não foi gravado';

  -- 4. base velha → ok=false com a versão atual, sem evento novo
  r := salvar_sessao(s1, base, 'preparando', '{"cen":1}', '{}', '{}',
    '[{"tipo":"editar","alvo_tipo":"sessao.ganchos","alvo_id":"x#9","antes":"a","depois":"c"}]');
  ASSERT NOT (r->>'ok')::boolean, 'base velha deveria dar conflito';
  ASSERT r->'sessao'->'config'->>'cen' = '3', 'conflito deveria devolver a versão atual';
  ASSERT r->'sessao'->>'updated_at' IS NOT NULL, 'conflito sem updated_at';
  SELECT count(*) INTO n FROM eventos WHERE alvo_id = 'x#9'; ASSERT n = 0, 'conflito gravou evento';

  -- 5. pronto e volta; nunca gravando
  base := (r->'sessao'->>'updated_at')::timestamptz;
  r := salvar_sessao(s1, base, 'pronto', '{"cen":3}', '{}', '{}', '[]');
  ASSERT (r->>'ok')::boolean, 'preparando → pronto deveria passar';
  base := (r->>'updated_at')::timestamptz;
  erro := testes.falha(format('SELECT salvar_sessao(%L, %L, %L, %L, %L, %L, %L)', s1, base, 'bruto', '{}', '{}', '{}', '[]'));
  ASSERT erro IS NOT NULL, 'pronto → bruto deveria falhar (07c1: só pronto → gravando)';
  r := salvar_sessao(s1, base, 'preparando', '{"cen":3}', '{}', '{}', '[]');
  ASSERT (r->>'ok')::boolean, 'pronto → preparando deveria passar';

  -- 6. mentora não prepara, não salva, não pede IA
  PERFORM testes.como(ment);
  erro := testes.falha(format('SELECT preparar_sessao(%L, %L, %L, %L, %L, %L, %L)', grav, '2026-12-05 12:00Z', pa, 'normal', '{}', '{}', '{}'));
  ASSERT erro IS NOT NULL, 'mentora não deveria preparar';
  erro := testes.falha(format('SELECT preparar_sessao(NULL, NULL, %L, %L, %L, %L, %L)', pa, 'normal', '{}', '{}', '{}'));
  ASSERT erro IS NOT NULL, 'mentora não deveria criar sessão avulsa';
  SELECT updated_at INTO base FROM sessoes WHERE id = s1;
  r := salvar_sessao(s1, base, 'preparando', '{"cen":5}', '{}', '{}', '[]');
  RESET ROLE;
  ASSERT (SELECT config->>'cen' FROM sessoes WHERE id = s1) = '3', 'mentora salvou';
  PERFORM testes.como(ment);
  erro := testes.falha(format('SELECT registrar_pedido_ia(%L, %L)', ca, 'gancho'));
  ASSERT erro IS NOT NULL, 'mentora não deveria pedir IA';

  -- 7. limite: 30 pedidos por hora por pessoa
  PERFORM testes.como(dona);
  FOR n IN 1..30 LOOP
    ok := registrar_pedido_ia(ca, 'gancho');
    ASSERT ok, 'pedido ' || n || ' deveria passar';
  END LOOP;
  ASSERT NOT registrar_pedido_ia(ca, 'gancho'), 'o 31º deveria ser recusado';
  PERFORM testes.como(oper);
  ASSERT registrar_pedido_ia(ca, 'cta'), 'o limite é por pessoa';
  PERFORM testes.como(fora);
  erro := testes.falha(format('SELECT registrar_pedido_ia(%L, %L)', ca, 'gancho'));
  ASSERT erro IS NOT NULL, 'quem não é membro não registra';
  erro := testes.falha('SELECT count(*) FROM privado.ia_pedidos');
  ASSERT erro IS NOT NULL, 'ia_pedidos não deveria ser lido pelo app';
  erro := testes.falha(format('SELECT registrar_pedido_ia(%L, %L, 1000)', ca, 'gancho'));
  ASSERT erro IS NOT NULL, 'o limite não pode vir de quem chama';
  RESET ROLE;
END $$;

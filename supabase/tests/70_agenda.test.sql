-- Plano 07b1: compromissos com visibilidade por tipo, avisos por usuário, frase do dia e feed só pelo servidor.
DO $$
DECLARE
  dona uuid := 'aaaaaaaa-0000-0000-0000-00000000007a';
  oper uuid := 'aaaaaaaa-0000-0000-0000-00000000007c';
  ment uuid := 'aaaaaaaa-0000-0000-0000-00000000007d';
  ca uuid; pa uuid; treino uuid; grav uuid; g2 uuid; erro text; n int; vis text; quem uuid;
BEGIN
  INSERT INTO auth.users (id, email) VALUES (dona, 'd7@t'), (oper, 'o7@t'), (ment, 'm7@t');
  INSERT INTO creators (nome) VALUES ('A7') RETURNING id INTO ca;
  INSERT INTO membros VALUES (ca, dona, 'dona'), (ca, oper, 'operador'), (ca, ment, 'mentora');
  INSERT INTO produtos (creator_id, slug, nome) VALUES (ca, 'p7', 'P7') RETURNING id INTO pa;

  -- 1. treino da dona nasce só dela; criado_por vem da sessão
  PERFORM testes.como(dona);
  INSERT INTO compromissos (creator_id, tipo, titulo, inicio, fim, criado_por)
    VALUES (ca, 'treino', 'Treino', '2026-12-02 10:00Z', '2026-12-02 11:00Z', oper) RETURNING id, visibilidade, criado_por INTO treino, vis, quem;
  ASSERT vis = 'so_eu', 'treino deveria nascer so_eu: ' || vis;
  ASSERT quem = dona, 'criado_por deveria ser quem está logado';
  INSERT INTO compromisso_ocorrencias (creator_id, compromisso_id, inicio_original, status) VALUES (ca, treino, '2026-12-02 10:00Z', 'aconteceu');

  -- 2. operador não vê nem altera o treino, nem a ocorrência
  PERFORM testes.como(oper);
  SELECT count(*) INTO n FROM compromissos WHERE id = treino; ASSERT n = 0, 'operador vê treino so_eu';
  SELECT count(*) INTO n FROM compromisso_ocorrencias WHERE compromisso_id = treino; ASSERT n = 0, 'operador vê ocorrência so_eu';
  UPDATE compromissos SET titulo = 'x' WHERE id = treino; GET DIAGNOSTICS n = ROW_COUNT; ASSERT n = 0, 'operador alterou treino';

  -- 3. dona abre para a equipe → operador vê
  PERFORM testes.como(dona);
  UPDATE compromissos SET visibilidade = 'equipe' WHERE id = treino;
  PERFORM testes.como(oper);
  SELECT count(*) INTO n FROM compromissos WHERE id = treino; ASSERT n = 1, 'operador deveria ver treino aberto';

  -- 4. operador cria gravação → equipe; dona vê e edita; mentora lê e não escreve
  INSERT INTO compromissos (creator_id, tipo, titulo, produto_id, inicio, fim)
    VALUES (ca, 'gravacao', 'Gravar P7', pa, '2026-12-03 12:00Z', '2026-12-03 13:00Z') RETURNING id, visibilidade INTO grav, vis;
  ASSERT vis = 'equipe', 'gravação deveria nascer equipe';
  PERFORM testes.como(dona);
  UPDATE compromissos SET titulo = 'Gravar P7 (2)' WHERE id = grav; GET DIAGNOSTICS n = ROW_COUNT; ASSERT n = 1, 'dona deveria editar gravação';
  PERFORM testes.como(ment);
  SELECT count(*) INTO n FROM compromissos WHERE id = grav; ASSERT n = 1, 'mentora deveria ler gravação';
  UPDATE compromissos SET titulo = 'y' WHERE id = grav; GET DIAGNOSTICS n = ROW_COUNT; ASSERT n = 0, 'mentora alterou';
  erro := testes.falha(format($q$INSERT INTO compromissos (creator_id, tipo, titulo, inicio, fim) VALUES (%L, 'live', 'L', now(), now() + interval '1 hour')$q$, ca));
  ASSERT erro IS NOT NULL, 'mentora não deveria criar';

  -- 4b. mudar o horário da série desloca as ocorrências marcadas junto (só quem pode editar a série)
  PERFORM testes.como(dona);
  INSERT INTO compromisso_ocorrencias (creator_id, compromisso_id, inicio_original, status) VALUES (ca, grav, '2026-12-10 12:00Z', 'aconteceu');
  PERFORM deslocar_ocorrencias(grav, 3600);
  ASSERT (SELECT inicio_original FROM compromisso_ocorrencias WHERE compromisso_id = grav) = '2026-12-10 13:00Z', 'ocorrência não foi deslocada';
  PERFORM testes.como(ment);
  PERFORM deslocar_ocorrencias(grav, 3600);
  RESET ROLE;
  ASSERT (SELECT inicio_original FROM compromisso_ocorrencias WHERE compromisso_id = grav) = '2026-12-10 13:00Z', 'mentora não deveria deslocar';

  -- 5. regras de forma
  PERFORM testes.como(dona);
  erro := testes.falha(format($q$INSERT INTO compromissos (creator_id, tipo, titulo, inicio, fim) VALUES (%L, 'gravacao', 'G', now(), now() + interval '1 hour')$q$, ca));
  ASSERT erro IS NOT NULL, 'gravação sem produto deveria falhar';
  erro := testes.falha(format($q$INSERT INTO compromissos (creator_id, tipo, titulo, inicio, fim) VALUES (%L, 'live', 'L', now(), now() - interval '1 hour')$q$, ca));
  ASSERT erro IS NOT NULL, 'fim antes do início deveria falhar';
  erro := testes.falha(format($q$INSERT INTO compromissos (creator_id, tipo, titulo, inicio, fim, aviso_min) VALUES (%L, 'live', 'L', now(), now() + interval '1 hour', 7)$q$, ca));
  ASSERT erro IS NOT NULL, 'aviso de 7 min deveria falhar';
  erro := testes.falha(format($q$INSERT INTO compromissos (creator_id, tipo, titulo, inicio, fim) VALUES (%L, 'festa', 'F', now(), now() + interval '1 hour')$q$, ca));
  ASSERT erro IS NOT NULL, 'tipo desconhecido deveria falhar';
  erro := testes.falha(format('DELETE FROM compromissos WHERE id = %L', grav));
  ASSERT erro LIKE '%permission denied%', 'DELETE deveria ser negado';

  -- 6. avisos_push só as próprias linhas
  INSERT INTO avisos_push (endpoint, p256dh, auth, aparelho) VALUES ('https://push/d', 'k', 'a', 'iPhone');
  PERFORM testes.como(oper);
  SELECT count(*) INTO n FROM avisos_push; ASSERT n = 0, 'operador vê inscrição da dona';
  INSERT INTO avisos_push (endpoint, p256dh, auth) VALUES ('https://push/o', 'k', 'a');
  SELECT count(*) INTO n FROM avisos_push; ASSERT n = 1, 'operador deveria ver só a própria';

  -- 6b. o mesmo aparelho passa para quem entrou depois (a inscrição antiga não continua avisando a dona)
  PERFORM testes.como(dona);
  PERFORM inscrever_push('https://push/compartilhado', 'k1', 'a1', 'iPad');
  PERFORM testes.como(oper);
  PERFORM inscrever_push('https://push/compartilhado', 'k2', 'a2', 'iPad');
  RESET ROLE;
  ASSERT (SELECT user_id FROM avisos_push WHERE endpoint = 'https://push/compartilhado') = oper, 'aparelho deveria passar para o operador';
  ASSERT (SELECT p256dh FROM avisos_push WHERE endpoint = 'https://push/compartilhado') = 'k2', 'chaves novas';
  PERFORM testes.como(oper);

  -- 7. frases, enviados e feed: só o servidor escreve
  erro := testes.falha(format($q$INSERT INTO frases_do_dia (creator_id, dia, tipo, texto, aplicacao) VALUES (%L, '2026-12-02', 'motivacional', 't', 'a')$q$, ca));
  ASSERT erro LIKE '%permission denied%', 'app não escreve frase: ' || erro;
  erro := testes.falha(format($q$INSERT INTO privado.avisos_enviados (compromisso_id, inicio_ocorrencia) VALUES (%L, now())$q$, grav));
  ASSERT erro LIKE '%permission denied%', 'app não escreve avisos_enviados';
  erro := testes.falha('SELECT * FROM privado.agenda_feed');
  ASSERT erro LIKE '%permission denied%', 'app não lê agenda_feed';
  RESET ROLE;
  INSERT INTO frases_do_dia (creator_id, dia, tipo, texto, aplicacao) VALUES (ca, '2026-12-02', 'motivacional', 't', 'a');
  PERFORM testes.como(ment);
  SELECT count(*) INTO n FROM frases_do_dia; ASSERT n = 1, 'mentora deveria ler a frase';
  RESET ROLE;
END $$;

-- 8. funções do servidor: feed por token, troca de token e registro de aviso (só service_role)
DO $$
DECLARE u uuid := 'aaaaaaaa-0000-0000-0000-00000000007a'; c uuid; t1 text; t2 text; r record; ok1 boolean; ok2 boolean; g uuid; erro text;
BEGIN
  SELECT creator_id INTO c FROM membros WHERE user_id = u;
  ASSERT NOT has_function_privilege('authenticated', 'public.trocar_token_feed(uuid, uuid)', 'EXECUTE'), 'authenticated troca token';
  ASSERT NOT has_function_privilege('authenticated', 'public.registrar_aviso(uuid, timestamptz)', 'EXECUTE'), 'authenticated registra aviso';
  ASSERT NOT has_function_privilege('authenticated', 'public.token_feed(uuid, uuid)', 'EXECUTE'), 'authenticated lê token';
  ASSERT token_feed(u, c) IS NULL, 'sem token ainda';
  t1 := trocar_token_feed(u, c);
  ASSERT length(t1) >= 40, 'token curto';
  SELECT * INTO r FROM dono_do_feed(t1); ASSERT r.user_id = u AND r.creator_id = c, 'feed não achou o dono';
  ASSERT token_feed(u, c) = t1, 'token_feed deveria devolver o token atual';
  t2 := trocar_token_feed(u, c);
  ASSERT t1 <> t2, 'token deveria mudar';
  SELECT * INTO r FROM dono_do_feed(t1); ASSERT r.user_id IS NULL, 'token antigo ainda vale';
  SELECT id INTO g FROM compromissos WHERE tipo = 'gravacao' LIMIT 1;
  ok1 := registrar_aviso(g, '2026-12-03 12:00Z'); ok2 := registrar_aviso(g, '2026-12-03 12:00Z');
  ASSERT ok1 AND NOT ok2, 'aviso deveria registrar só uma vez';
END $$;

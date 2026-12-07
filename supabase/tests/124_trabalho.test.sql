-- 23: ponto do trabalho — a dona bate, o banco estende o bloco (até 10 min de intervalo) ou abre outro.
DO $$
DECLARE
  dona uuid := 'aaaaaaaa-0000-0000-0000-0000000004d1';
  oper uuid := 'aaaaaaaa-0000-0000-0000-0000000004d2';
  outra uuid := 'aaaaaaaa-0000-0000-0000-0000000004d3';
  ca uuid; cb uuid; p1 uuid; s1 uuid; n int; erro text;
BEGIN
  INSERT INTO auth.users (id, email) VALUES (dona, 'd124@t'), (oper, 'o124@t'), (outra, 'x124@t');
  INSERT INTO creators (nome) VALUES ('C124') RETURNING id INTO ca;
  INSERT INTO creators (nome) VALUES ('D124') RETURNING id INTO cb;
  INSERT INTO membros VALUES (ca, dona, 'dona'), (ca, oper, 'operador'), (cb, outra, 'dona');
  INSERT INTO produtos (creator_id, slug, nome, nicho) VALUES (ca, 'a-124', 'A', 'Moda') RETURNING id INTO p1;
  INSERT INTO sessoes (creator_id, produto_id, status) VALUES (ca, p1, 'preparando') RETURNING id INTO s1;

  PERFORM testes.como(dona);
  ASSERT public.bater_ponto(s1, 'curadoria'), 'dona bate';
  ASSERT public.bater_ponto(s1, 'curadoria'), 'dona bate de novo';
  RESET ROLE;
  SELECT count(*) INTO n FROM trabalho WHERE sessao_id = s1;
  ASSERT n = 1, 'dois pontos seguidos = um bloco: ' || n;
  -- 5 min depois ainda estende; 11 min depois abre outro
  UPDATE trabalho SET inicio = now() - interval '20 min', fim = now() - interval '5 min' WHERE sessao_id = s1;
  PERFORM testes.como(dona);
  PERFORM public.bater_ponto(s1, 'curadoria');
  RESET ROLE;
  SELECT count(*) INTO n FROM trabalho WHERE sessao_id = s1 AND fim = now();
  ASSERT n = 1, 'estendeu';
  UPDATE trabalho SET fim = now() - interval '11 min' WHERE sessao_id = s1;
  PERFORM testes.como(dona);
  PERFORM public.bater_ponto(s1, 'curadoria');
  -- outra etapa é outro bloco
  PERFORM public.bater_ponto(s1, 'revisao');
  RESET ROLE;
  SELECT count(*) INTO n FROM trabalho WHERE sessao_id = s1;
  ASSERT n = 3, 'abriu bloco novo e um de revisão: ' || n;

  -- operador não registra; etapa inválida não passa
  PERFORM testes.como(oper);
  ASSERT public.bater_ponto(s1, 'curadoria') = false, 'operador não soma';
  SELECT count(*) INTO n FROM trabalho WHERE sessao_id = s1;
  ASSERT n = 3, 'operador lê, mas não escreveu: ' || n;
  BEGIN INSERT INTO trabalho (creator_id, sessao_id, etapa, inicio, fim) VALUES (ca, s1, 'curadoria', now(), now()); erro := 'passou'; EXCEPTION WHEN OTHERS THEN erro := SQLERRM; END;
  ASSERT erro <> 'passou', 'escrita direta bloqueada';
  RESET ROLE;
  PERFORM testes.como(outra);
  SELECT count(*) INTO n FROM trabalho WHERE sessao_id = s1;
  ASSERT n = 0, 'outra creator não vê';
  ASSERT public.bater_ponto(s1, 'curadoria') = false, 'outra creator não bate';
  BEGIN PERFORM public.bater_ponto(s1, 'edicao'); erro := 'passou'; EXCEPTION WHEN OTHERS THEN erro := SQLERRM; END;
  RESET ROLE;
  -- sessão de teste não soma horas
  UPDATE sessoes SET is_teste = true WHERE id = s1;
  PERFORM testes.como(dona);
  ASSERT public.bater_ponto(s1, 'curadoria') = false, 'sessão de teste não soma';
  RESET ROLE;
END $$;

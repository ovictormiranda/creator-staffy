-- 24 (revisão final): avisos seguem a mesma ordem do app (vídeo vai para a amostra mais antiga em aberto), gravação
-- restaurada volta para o planejamento, "voltar" só com produto e gravação da própria creator, funções antigas seguem
-- funcionando durante o deploy.
DO $$
DECLARE
  dona uuid := 'aaaaaaaa-0000-0000-0000-0000000007d1';
  outra uuid := 'aaaaaaaa-0000-0000-0000-0000000007d2';
  ca uuid; cb uuid; p1 uuid; p2 uuid; pb uuid; s1 uuid; s2 uuid; sb uuid; a1 uuid; a2 uuid; it uuid; n int; erro text; lista text;
  agora timestamptz := (date_trunc('day', now() AT TIME ZONE 'America/Sao_Paulo') + interval '11 hours') AT TIME ZONE 'America/Sao_Paulo';
  hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  INSERT INTO auth.users (id, email) VALUES (dona, 'd127@t'), (outra, 'o127@t');
  INSERT INTO creators (nome) VALUES ('C127') RETURNING id INTO ca;
  INSERT INTO creators (nome) VALUES ('D127') RETURNING id INTO cb;
  INSERT INTO membros VALUES (ca, dona, 'dona'), (cb, outra, 'dona');
  INSERT INTO produtos (creator_id, slug, nome, nicho) VALUES (ca, 'a-127', 'Blusa', 'Moda') RETURNING id INTO p1;
  INSERT INTO produtos (creator_id, slug, nome, nicho) VALUES (ca, 'b-127', 'Saia', 'Moda') RETURNING id INTO p2;
  INSERT INTO produtos (creator_id, slug, nome, nicho) VALUES (cb, 'c-127', 'Alheio', 'Moda') RETURNING id INTO pb;

  -- A recebida há 20 dias e coberta por um vídeo do app há 15; B recebida há 9 (vence em 5), vídeo do app hoje
  INSERT INTO amostras (creator_id, produto_id, status, controle, recebido_em) VALUES (ca, p1, 'tenho', 'prazo', hoje - 20) RETURNING id INTO a1;
  INSERT INTO amostras (creator_id, produto_id, status, controle, recebido_em) VALUES (ca, p1, 'tenho', 'prazo', hoje - 9) RETURNING id INTO a2;
  INSERT INTO sessoes (creator_id, produto_id, status, is_teste) VALUES (ca, p1, 'validado', true) RETURNING id INTO s1;
  INSERT INTO videos (creator_id, sessao_id, status, postado_em) VALUES (ca, s1, 'aprovado', agora - interval '15 days'), (ca, s1, 'aprovado', agora - interval '1 hour');
  SELECT string_agg(amostra_id::text, ',') INTO lista FROM public.avisos_amostra_pendentes(agora) WHERE produto_id = p1;
  ASSERT lista IS NULL, 'B foi coberta pelo vídeo de hoje: ' || coalesce(lista, '-');
  -- sem o vídeo de hoje, B avisa (o de 15 dias atrás é da A)
  DELETE FROM videos WHERE sessao_id = s1 AND postado_em > agora - interval '2 hours';
  SELECT string_agg(amostra_id::text, ',') INTO lista FROM public.avisos_amostra_pendentes(agora) WHERE produto_id = p1;
  ASSERT lista = a2::text, 'B avisa: ' || coalesce(lista, '-');

  -- gravação restaurada da lixeira volta para o planejamento
  INSERT INTO sessoes (creator_id, produto_id, status) VALUES (ca, p2, 'preparando') RETURNING id INTO s2;
  UPDATE sessoes SET na_lixeira_em = now() WHERE id = s2;
  INSERT INTO sessoes (creator_id, produto_id, status) VALUES (ca, p2, 'preparando');   -- pega o item
  UPDATE sessoes SET na_lixeira_em = NULL WHERE id = s2;
  SELECT count(*) INTO n FROM planejamento WHERE sessao_id = s2;
  ASSERT n = 1, 'restaurada voltou para a lista';

  -- voltar: só da própria creator; produto de outra creator não entra
  PERFORM testes.como(dona);
  it := gen_random_uuid();
  PERFORM public.voltar_item_planejamento(ca, it, p2, s2);   -- s2 já tem item: volta sem a gravação
  ASSERT (SELECT sessao_id FROM planejamento WHERE id = it) IS NULL, 'gravação que já tem item não duplica';
  BEGIN PERFORM public.voltar_item_planejamento(ca, gen_random_uuid(), pb, NULL); erro := 'passou'; EXCEPTION WHEN OTHERS THEN erro := SQLERRM; END;
  ASSERT erro LIKE '%permiss%', 'produto alheio recusado: ' || erro;
  erro := testes.falha(format('INSERT INTO planejamento (creator_id, produto_id) VALUES (%L, %L)', ca, pb));
  ASSERT erro IS NOT NULL, 'insert direto com produto alheio recusado';
  erro := testes.falha(format('UPDATE planejamento SET sessao_id = NULL WHERE id = %L', it));
  ASSERT erro IS NOT NULL, 'app só muda a posição';
  -- funções antigas (o app no ar durante o deploy) continuam funcionando
  PERFORM public.ordenar_planejamento(ca, ARRAY[p2, p1]);
  ASSERT public.tirar_do_planejamento(ca, p2), 'tirar antigo tira o item mais antigo do produto';
  RESET ROLE;
END $$;

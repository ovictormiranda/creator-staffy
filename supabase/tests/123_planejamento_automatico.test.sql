-- 21b: começar uma gravação de produto fora do planejamento coloca o produto no fim da lista; teste, avulso e
-- produto que já está na lista não mudam nada.
DO $$
DECLARE
  dona uuid := 'aaaaaaaa-0000-0000-0000-0000000003d1';
  ca uuid; p1 uuid; p2 uuid; p3 uuid; n int; ordem text;
BEGIN
  INSERT INTO auth.users (id, email) VALUES (dona, 'd123@t');
  INSERT INTO creators (nome) VALUES ('C123') RETURNING id INTO ca;
  INSERT INTO membros VALUES (ca, dona, 'dona');
  INSERT INTO produtos (creator_id, slug, nome, nicho) VALUES (ca, 'a-123', 'A', 'Moda') RETURNING id INTO p1;
  INSERT INTO produtos (creator_id, slug, nome, nicho) VALUES (ca, 'b-123', 'B', 'Moda') RETURNING id INTO p2;
  INSERT INTO produtos (creator_id, slug, nome, nicho) VALUES (ca, 'c-123', 'C', 'Moda') RETURNING id INTO p3;
  INSERT INTO planejamento (creator_id, produto_id, posicao) VALUES (ca, p1, 0);

  INSERT INTO sessoes (creator_id, produto_id, status) VALUES (ca, p2, 'preparando');
  INSERT INTO sessoes (creator_id, produto_id, status) VALUES (ca, p1, 'preparando');
  INSERT INTO sessoes (creator_id, produto_id, status, is_teste) VALUES (ca, p3, 'preparando', true);
  INSERT INTO sessoes (creator_id, produto_id, tipo, status) VALUES (ca, p3, 'avulso', 'bruto');
  SELECT string_agg(produto_id::text, ',' ORDER BY posicao) INTO ordem FROM planejamento WHERE creator_id = ca;
  ASSERT ordem = p1::text || ',' || p2::text, 'B entrou no fim; teste e avulso não: ' || coalesce(ordem, '-');
END $$;

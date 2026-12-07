-- 18: banco de ganchos reais (global) e a função que junta exemplos sem repetir nem tirar os antigos do lugar.
DO $$
DECLARE n int; m int; dados jsonb;
BEGIN
  -- a migração já semeou os quatro nichos com ganchos com views
  SELECT count(*) INTO n FROM referencias WHERE tipo = 'exemplo' AND creator_id IS NULL AND deleted_at IS NULL
    AND chave IN ('Moda', 'Beleza', 'Fitness', 'Outro');
  ASSERT n = 4, 'quatro nichos: ' || n;
  SELECT count(*) INTO n FROM referencias r, jsonb_array_elements(r.dados) e
   WHERE r.tipo = 'exemplo' AND r.creator_id IS NULL AND r.chave = 'Moda' AND (e->>'v')::bigint > 0 AND e->>'t' <> '' AND e->>'g' <> '';
  ASSERT n > 50, 'Moda com ganchos e views: ' || n;
  SELECT count(*) - count(DISTINCT privado.normalizar_frase(e->>'g')) INTO n FROM referencias r, jsonb_array_elements(r.dados) e
   WHERE r.tipo = 'exemplo' AND r.creator_id IS NULL AND r.deleted_at IS NULL;
  -- (entre nichos diferentes pode repetir; dentro de cada nicho, não)
  SELECT coalesce(sum(c - d), 0) INTO n FROM (
    SELECT r.chave, count(*) c, count(DISTINCT privado.normalizar_frase(e->>'g')) d
      FROM referencias r, jsonb_array_elements(r.dados) e
     WHERE r.tipo = 'exemplo' AND r.creator_id IS NULL AND r.deleted_at IS NULL GROUP BY r.chave) x;
  ASSERT n = 0, 'sem repetição dentro do nicho: ' || n;

  -- juntar: mantém os antigos na frente, não duplica (nem com acento/caixa diferente), é idempotente
  INSERT INTO referencias (tipo, chave, dados) VALUES ('exemplo', 'TesteX',
    '[{"t":"Preço","g":"Velho um"},{"t":"Prova","g":"Olha só ESSA blusa"}]');
  n := privado.juntar_exemplos('TesteX', '[{"t":"A","g":"olha so essa blusa","v":10},{"t":"B","g":"Novo","v":5}]');
  ASSERT n = 1, 'só um novo: ' || n;
  SELECT r.dados INTO dados FROM referencias r WHERE tipo = 'exemplo' AND chave = 'TesteX' AND creator_id IS NULL;
  ASSERT jsonb_array_length(dados) = 3 AND dados->0->>'g' = 'Velho um' AND dados->2->>'g' = 'Novo', 'ordem: ' || dados::text;
  m := privado.juntar_exemplos('TesteX', '[{"t":"B","g":"Novo","v":5}]');
  ASSERT m = 0, 'idempotente';
  -- nicho que não existe ainda vira linha nova
  n := privado.juntar_exemplos('TesteY', '[{"t":"B","g":"Primeiro","v":1}]');
  SELECT count(*) INTO m FROM referencias WHERE tipo = 'exemplo' AND chave = 'TesteY' AND creator_id IS NULL;
  ASSERT n = 1 AND m = 1, 'linha nova';
END $$;

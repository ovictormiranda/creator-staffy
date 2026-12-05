-- 09: resumo por sessão para as etapas (Curadoria → Finalizado) da Curadoria do Estúdio e dos Produtos.
-- SECURITY INVOKER: o RLS de quem chama decide o que aparece. Contagens = vídeos da edição atual
-- (último job com vídeo visível; sem isso, os vídeos sem job). Visível = não apagado, fora da lixeira, não barrado.
CREATE OR REPLACE FUNCTION public.resumo_sessoes(p_creator uuid)
RETURNS TABLE (
  id uuid, produto_id uuid, status text, criada_em timestamptz, teste boolean, na_lixeira boolean, tipo text,
  andando boolean, total int, pendentes int, aprovados int, postados int, ganchos int, ganchos_feitos int
)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  WITH vis AS (
    SELECT v.sessao_id, v.job_id, v.status, v.postado_em
    FROM public.videos v
    WHERE v.creator_id = p_creator AND v.deleted_at IS NULL AND v.na_lixeira_em IS NULL AND v.status <> 'barrado'
  ),
  ult AS (
    SELECT DISTINCT ON (j.sessao_id) j.sessao_id, j.id
    FROM public.jobs j
    WHERE j.creator_id = p_creator AND j.deleted_at IS NULL AND EXISTS (SELECT 1 FROM vis WHERE vis.job_id = j.id)
    ORDER BY j.sessao_id, j.created_at DESC
  ),
  agg AS (
    SELECT vis.sessao_id,
      count(*)::int AS total,
      count(*) FILTER (WHERE vis.status = 'pendente')::int AS pendentes,
      count(*) FILTER (WHERE vis.status = 'aprovado')::int AS aprovados,
      count(*) FILTER (WHERE vis.postado_em IS NOT NULL)::int AS postados
    FROM vis LEFT JOIN ult ON ult.sessao_id = vis.sessao_id
    WHERE ult.id IS NULL OR vis.job_id = ult.id
    GROUP BY vis.sessao_id
  ),
  anda AS (
    SELECT DISTINCT j.sessao_id FROM public.jobs j
    WHERE j.creator_id = p_creator AND j.deleted_at IS NULL AND j.status IN ('na_fila', 'processando')
  )
  SELECT s.id, s.produto_id, s.status, s.created_at, s.is_teste, s.na_lixeira_em IS NOT NULL, s.tipo,
    anda.sessao_id IS NOT NULL,
    coalesce(agg.total, 0), coalesce(agg.pendentes, 0), coalesce(agg.aprovados, 0), coalesce(agg.postados, 0),
    CASE WHEN jsonb_typeof(s.roteiro -> 'ganchos') = 'array' THEN jsonb_array_length(s.roteiro -> 'ganchos') ELSE 0 END,
    (SELECT count(*)::int FROM jsonb_each(CASE WHEN jsonb_typeof(s.roteiro -> 'feitos') = 'object' THEN s.roteiro -> 'feitos' ELSE '{}'::jsonb END) f
      WHERE f.key ~ '^g[0-9]+$' AND f.value = 'true'::jsonb)
  FROM public.sessoes s
  LEFT JOIN agg ON agg.sessao_id = s.id
  LEFT JOIN anda ON anda.sessao_id = s.id
  WHERE s.creator_id = p_creator AND s.deleted_at IS NULL;
$$;

REVOKE ALL ON FUNCTION public.resumo_sessoes(uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.resumo_sessoes(uuid) TO authenticated;

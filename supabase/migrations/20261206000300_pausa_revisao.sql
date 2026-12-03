-- 07d (conferência no staging): o cronômetro da revisão pausa quando ela sai da tela, como no protótipo
-- (config.pausas.val = [[início, fim|null], ...]). Só em `validando`; idempotente (não abre duas pausas).
CREATE FUNCTION public.pausa_revisao(p_sessao uuid, p_pausar boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE s record; l jsonb; n int; agora bigint := (extract(epoch FROM now()) * 1000)::bigint; aberta boolean;
BEGIN
  SELECT id, creator_id, status, config INTO s FROM public.sessoes WHERE id = p_sessao AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND OR NOT privado.escreve_na_creator(s.creator_id) THEN
    RAISE EXCEPTION 'sessão não encontrada' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF s.status <> 'validando' THEN RETURN; END IF;
  l := coalesce(s.config #> '{pausas,val}', '[]'::jsonb);
  IF jsonb_typeof(l) <> 'array' THEN l := '[]'::jsonb; END IF;
  n := jsonb_array_length(l);
  aberta := n > 0 AND jsonb_typeof(l -> (n - 1)) = 'array' AND (l -> (n - 1) -> 1) = 'null'::jsonb;
  IF p_pausar AND NOT aberta THEN
    l := l || jsonb_build_array(jsonb_build_array(agora, NULL));
  ELSIF NOT p_pausar AND aberta THEN
    l := jsonb_set(l, ARRAY[(n - 1)::text, '1'], to_jsonb(agora));
  ELSE
    RETURN;
  END IF;
  UPDATE public.sessoes SET config = jsonb_set(s.config || jsonb_build_object('pausas', coalesce(s.config -> 'pausas', '{}'::jsonb)), '{pausas,val}', l)
    WHERE id = p_sessao;
END $$;
REVOKE ALL ON FUNCTION public.pausa_revisao(uuid, boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.pausa_revisao(uuid, boolean) TO authenticated;

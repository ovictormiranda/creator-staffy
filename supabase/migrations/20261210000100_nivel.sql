-- 08c: nível da edição no pedido (Edição PRO | Edição PRO MAX), escolhido ao mandar e ao editar de novo;
-- custo de IA do mês da creator para o operador (aviso no Mais).

ALTER TABLE public.jobs ADD COLUMN nivel text NOT NULL DEFAULT 'pro' CHECK (nivel IN ('pro', 'pro_max'));

DROP FUNCTION public.mandar_para_edicao(uuid);
CREATE FUNCTION public.mandar_para_edicao(p_sessao uuid, p_nivel text DEFAULT 'pro') RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  s record; v_job uuid;
BEGIN
  IF p_nivel IS NULL OR p_nivel NOT IN ('pro', 'pro_max') THEN
    RAISE EXCEPTION 'nivel_invalido' USING ERRCODE = 'check_violation';
  END IF;
  SELECT id, creator_id, status INTO s FROM public.sessoes WHERE id = p_sessao AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'sessão não encontrada' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT id INTO v_job FROM public.jobs
    WHERE sessao_id = p_sessao AND status IN ('na_fila', 'processando') AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 1;
  IF v_job IS NULL THEN
    IF s.status <> 'bruto' THEN
      RAISE EXCEPTION 'a sessão precisa estar com o bruto' USING ERRCODE = 'check_violation';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.brutos WHERE sessao_id = p_sessao AND status = 'enviado' AND deleted_at IS NULL AND na_lixeira_em IS NULL) THEN
      RAISE EXCEPTION 'nenhum bruto enviado' USING ERRCODE = 'check_violation';
    END IF;
    IF EXISTS (SELECT 1 FROM public.brutos WHERE sessao_id = p_sessao AND status = 'enviando' AND deleted_at IS NULL AND na_lixeira_em IS NULL) THEN
      RAISE EXCEPTION 'ainda há bruto sendo enviado' USING ERRCODE = 'check_violation';
    END IF;
    INSERT INTO public.jobs (creator_id, sessao_id, nivel) VALUES (s.creator_id, p_sessao, p_nivel) RETURNING id INTO v_job;
  END IF;
  IF s.status = 'bruto' THEN
    UPDATE public.sessoes SET status = 'gravado' WHERE id = p_sessao;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'sem permissão' USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;
  RETURN v_job;
END $$;
REVOKE ALL ON FUNCTION public.mandar_para_edicao(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.mandar_para_edicao(uuid, text) TO authenticated;

DROP FUNCTION public.reeditar_sessao(uuid, text);
CREATE FUNCTION public.reeditar_sessao(p_sessao uuid, p_motivo text, p_nivel text DEFAULT NULL) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE s record; m text := btrim(coalesce(p_motivo, '')); v_job uuid; l jsonb; n int; v_nivel text := p_nivel;
  agora bigint := (extract(epoch FROM now()) * 1000)::bigint;
BEGIN
  SELECT id, creator_id, status, tempos, config INTO s FROM public.sessoes WHERE id = p_sessao AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND OR NOT privado.escreve_na_creator(s.creator_id) THEN
    RAISE EXCEPTION 'sessão não encontrada' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF v_nivel IS NOT NULL AND v_nivel NOT IN ('pro', 'pro_max') THEN RAISE EXCEPTION 'nivel_invalido' USING ERRCODE = 'check_violation'; END IF;
  IF length(m) < 3 THEN RAISE EXCEPTION 'motivo_curto' USING ERRCODE = 'check_violation'; END IF;
  IF length(m) > 500 THEN RAISE EXCEPTION 'motivo_longo' USING ERRCODE = 'check_violation'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.videos WHERE sessao_id = p_sessao AND deleted_at IS NULL) THEN
    RAISE EXCEPTION 'sem_edicao' USING ERRCODE = 'check_violation';
  END IF;
  IF EXISTS (SELECT 1 FROM public.jobs WHERE sessao_id = p_sessao AND status IN ('na_fila', 'processando') AND deleted_at IS NULL) THEN
    RAISE EXCEPTION 'edicao_andando' USING ERRCODE = 'check_violation';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.brutos WHERE sessao_id = p_sessao AND status = 'enviado' AND deleted_at IS NULL
      AND na_lixeira_em IS NULL AND arquivo_apagado_em IS NULL) THEN
    RAISE EXCEPTION 'bruto_apagado' USING ERRCODE = 'check_violation';
  END IF;
  IF v_nivel IS NULL THEN
    v_nivel := coalesce((SELECT nivel FROM public.jobs WHERE sessao_id = p_sessao AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 1), 'pro');
  END IF;
  INSERT INTO public.jobs (creator_id, sessao_id, motivo, nivel) VALUES (s.creator_id, p_sessao, m, v_nivel) RETURNING id INTO v_job;

  l := coalesce(s.config #> '{pausas,val}', '[]'::jsonb);
  IF jsonb_typeof(l) <> 'array' THEN l := '[]'::jsonb; END IF;
  n := jsonb_array_length(l);
  IF s.tempos ? 'val_fim' THEN
    l := l || jsonb_build_array(jsonb_build_array((s.tempos->>'val_fim')::bigint, NULL));
  ELSIF s.status = 'validando' AND NOT (n > 0 AND (l -> (n - 1) -> 1) = 'null'::jsonb) THEN
    l := l || jsonb_build_array(jsonb_build_array(agora, NULL));
  END IF;
  UPDATE public.sessoes SET status = 'gravado', tempos = coalesce(s.tempos, '{}'::jsonb) - 'val_fim',
    config = jsonb_set(coalesce(s.config, '{}'::jsonb) || jsonb_build_object('pausas', coalesce(s.config -> 'pausas', '{}'::jsonb)), '{pausas,val}', l)
    WHERE id = p_sessao;

  INSERT INTO public.eventos (creator_id, user_id, tipo, alvo_tipo, alvo_id, depois, motivo)
  VALUES (s.creator_id, (SELECT auth.uid()), 'reeditar', 'sessao', p_sessao::text, jsonb_build_object('job', v_job, 'motivo', m), m);
  RETURN v_job;
END $$;
REVOKE ALL ON FUNCTION public.reeditar_sessao(uuid, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.reeditar_sessao(uuid, text, text) TO authenticated;

CREATE FUNCTION public.custo_ia_do_mes(p_creator uuid) RETURNS numeric
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT privado.opera_na_creator(p_creator) THEN
    RAISE EXCEPTION 'sem permissão' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN coalesce((SELECT sum(custo_ia_usd) FROM public.jobs WHERE creator_id = p_creator
    AND created_at >= (date_trunc('month', now() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo')), 0);
END $$;
REVOKE ALL ON FUNCTION public.custo_ia_do_mes(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.custo_ia_do_mes(uuid) TO authenticated;

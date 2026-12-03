-- 07c2: take descartado vai para a lixeira e não conta mais como bruto enviado (nem pendente) para mandar.

CREATE OR REPLACE FUNCTION public.mandar_para_edicao(p_sessao uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  s record; v_job uuid;
BEGIN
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
    INSERT INTO public.jobs (creator_id, sessao_id) VALUES (s.creator_id, p_sessao) RETURNING id INTO v_job;
  END IF;
  IF s.status = 'bruto' THEN
    UPDATE public.sessoes SET status = 'gravado' WHERE id = p_sessao;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'sem permissão' USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;
  RETURN v_job;
END $$;

-- Plano 07c1: as etapas da gravação passam pelo salvamento (com transições conferidas aqui);
-- "Mandar para edição" e "Marcar como editado" são funções do banco.

CREATE OR REPLACE FUNCTION public.salvar_sessao(p_id uuid, p_base timestamptz, p_status text, p_config jsonb, p_roteiro jsonb,
                                                p_tempos jsonb, p_eventos jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  v_creator uuid; v_versao timestamptz; atual record; v_de text;
BEGIN
  -- a regra de transição só vale para quem está na versão atual; versão velha cai no conflito (a tela reaplica)
  SELECT status INTO v_de FROM public.sessoes WHERE id = p_id AND updated_at = p_base AND deleted_at IS NULL;
  IF v_de IS NOT NULL AND v_de <> p_status AND NOT (
       (v_de = 'preparando' AND p_status = 'pronto') OR (v_de = 'pronto' AND p_status IN ('preparando', 'gravando'))
    OR (v_de = 'gravando' AND p_status IN ('preparando', 'bruto')) OR (v_de = 'bruto' AND p_status = 'gravando')) THEN
    RAISE EXCEPTION 'a sessão não vai de % para % pelo salvamento', v_de, p_status USING ERRCODE = 'check_violation';
  END IF;
  IF p_status NOT IN ('preparando', 'pronto', 'gravando', 'bruto') THEN
    RAISE EXCEPTION 'status % não se muda pelo salvamento', p_status USING ERRCODE = 'check_violation';
  END IF;
  UPDATE public.sessoes SET status = p_status, config = p_config, roteiro = p_roteiro, tempos = p_tempos
    WHERE id = p_id AND updated_at = p_base AND status IN ('preparando', 'pronto', 'gravando', 'bruto') AND deleted_at IS NULL
    RETURNING creator_id, updated_at INTO v_creator, v_versao;
  IF NOT FOUND THEN
    SELECT id, status, config, roteiro, tempos, updated_at INTO atual
      FROM public.sessoes WHERE id = p_id AND deleted_at IS NULL;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'sessão não encontrada' USING ERRCODE = 'insufficient_privilege';
    END IF;
    RETURN jsonb_build_object('ok', false, 'sessao', to_jsonb(atual));
  END IF;
  INSERT INTO public.eventos (creator_id, user_id, tipo, alvo_tipo, alvo_id, antes, depois)
    SELECT v_creator, (SELECT auth.uid()), e->>'tipo', e->>'alvo_tipo', e->>'alvo_id', e->'antes', e->'depois'
      FROM jsonb_array_elements(coalesce(p_eventos, '[]')) AS e;
  RETURN jsonb_build_object('ok', true, 'updated_at', v_versao);
END $$;

-- Mandar para edição: um pedido por sessão enquanto ele está na fila ou processando.
CREATE FUNCTION public.mandar_para_edicao(p_sessao uuid) RETURNS uuid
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
    IF NOT EXISTS (SELECT 1 FROM public.brutos WHERE sessao_id = p_sessao AND status = 'enviado' AND deleted_at IS NULL) THEN
      RAISE EXCEPTION 'nenhum bruto enviado' USING ERRCODE = 'check_violation';
    END IF;
    IF EXISTS (SELECT 1 FROM public.brutos WHERE sessao_id = p_sessao AND status = 'enviando' AND deleted_at IS NULL) THEN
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
REVOKE ALL ON FUNCTION public.mandar_para_edicao(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mandar_para_edicao(uuid) TO authenticated;

-- Até o worker (plano 08): quem edita no Mac tira o pedido da fila.
CREATE FUNCTION public.marcar_editado(p_job uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.jobs WHERE id = p_job AND creator_id IN (SELECT privado.minhas_creators_escrita())) THEN
    RAISE EXCEPTION 'sem permissão' USING ERRCODE = 'insufficient_privilege';
  END IF;
  UPDATE public.jobs SET status = 'pronto', terminado_em = now() WHERE id = p_job AND status = 'na_fila';
END $$;
REVOKE ALL ON FUNCTION public.marcar_editado(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.marcar_editado(uuid) TO authenticated;

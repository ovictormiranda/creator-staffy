-- 07c1, conferência do preview: o salvamento junta as ações de ~1 s, então finalizar + gravar chega
-- ao banco como preparando → gravando (e terminei logo depois de gravar, como pronto → bruto).
-- Compondo as transições do redutor, qualquer etapa entre as quatro alcança qualquer outra; a lista
-- de transições não protegia nada e recusava saltos legítimos. Fica a regra que importa: o salvamento
-- só mexe nas etapas preparando, pronto, gravando e bruto; gravado continua só por mandar_para_edicao.

CREATE OR REPLACE FUNCTION public.salvar_sessao(p_id uuid, p_base timestamptz, p_status text, p_config jsonb, p_roteiro jsonb,
                                                p_tempos jsonb, p_eventos jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  v_creator uuid; v_versao timestamptz; atual record;
BEGIN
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

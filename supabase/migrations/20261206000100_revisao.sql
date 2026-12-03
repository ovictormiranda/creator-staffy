-- Plano 07d: revisão dos vídeos, postado com data e liberar espaço (brutos só com o toque da dona).
-- As funções são SECURITY DEFINER porque o app não grava direto nessas colunas; cada uma confere quem pede.

CREATE FUNCTION privado.escreve_na_creator(p_creator uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p_creator IN (SELECT privado.minhas_creators_escrita())
$$;
CREATE FUNCTION privado.dona_da_creator(p_creator uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.membros WHERE creator_id = p_creator AND user_id = (SELECT auth.uid()) AND papel = 'dona')
$$;
REVOKE ALL ON FUNCTION privado.escreve_na_creator(uuid), privado.dona_da_creator(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION privado.escreve_na_creator(uuid), privado.dona_da_creator(uuid) TO authenticated, service_role;

CREATE FUNCTION privado.evento_video(p_creator uuid, p_video uuid, p_tipo text, p_antes jsonb, p_depois jsonb, p_motivo text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  INSERT INTO public.eventos (creator_id, user_id, tipo, alvo_tipo, alvo_id, antes, depois, motivo)
  VALUES (p_creator, (SELECT auth.uid()), p_tipo, 'video', p_video::text, p_antes, p_depois, p_motivo)
$$;
REVOKE ALL ON FUNCTION privado.evento_video(uuid, uuid, text, jsonb, jsonb, text) FROM public, anon, authenticated;

CREATE FUNCTION public.revisar_video(p_video uuid, p_status text, p_motivo text, p_tempo_ms int) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v record;
BEGIN
  SELECT id, creator_id, status INTO v FROM public.videos WHERE id = p_video AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND OR NOT privado.escreve_na_creator(v.creator_id) THEN
    RAISE EXCEPTION 'vídeo não encontrado' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_status NOT IN ('aprovado', 'reprovado', 'pendente') THEN
    RAISE EXCEPTION 'status inválido' USING ERRCODE = 'check_violation';
  END IF;
  IF p_status = 'reprovado' AND coalesce(btrim(p_motivo), '') = '' THEN
    RAISE EXCEPTION 'reprovar pede o motivo' USING ERRCODE = 'check_violation';
  END IF;
  UPDATE public.videos SET status = p_status, motivo = CASE WHEN p_status = 'reprovado' THEN left(p_motivo, 500) ELSE NULL END,
    tempo_revisao_ms = tempo_revisao_ms + greatest(0, least(coalesce(p_tempo_ms, 0), 3600000))
    WHERE id = p_video;
  IF v.status <> p_status THEN
    PERFORM privado.evento_video(v.creator_id, p_video, CASE p_status WHEN 'aprovado' THEN 'aprovar' WHEN 'reprovado' THEN 'reprovar' ELSE 'voltar' END,
      to_jsonb(v.status), to_jsonb(p_status), CASE WHEN p_status = 'reprovado' THEN left(p_motivo, 500) END);
  END IF;
END $$;

CREATE FUNCTION public.textos_video(p_video uuid, p_campo text, p_slot jsonb, p_evento jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v record;
BEGIN
  SELECT id, creator_id INTO v FROM public.videos WHERE id = p_video AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND OR NOT privado.escreve_na_creator(v.creator_id) THEN
    RAISE EXCEPTION 'vídeo não encontrado' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_campo NOT IN ('headline', 'legenda', 'hashtags') OR jsonb_typeof(p_slot->'hist') <> 'array' THEN
    RAISE EXCEPTION 'texto inválido' USING ERRCODE = 'check_violation';
  END IF;
  -- só o campo pedido muda: duas telas mexendo em campos diferentes não se apagam
  UPDATE public.videos SET textos = jsonb_set(textos, ARRAY[p_campo], p_slot, true) WHERE id = p_video;
  IF p_evento IS NOT NULL AND p_evento ? 'acao' THEN
    PERFORM privado.evento_video(v.creator_id, p_video, p_evento->>'acao', p_evento->'antes', jsonb_build_object('campo', p_campo, 'texto', p_evento->'depois'), NULL);
  END IF;
END $$;

CREATE FUNCTION public.postar_videos(p_videos uuid[], p_em timestamptz) RETURNS int
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v record; n int := 0;
BEGIN
  FOR v IN SELECT id, creator_id, postado_em FROM public.videos
      WHERE id = ANY (p_videos) AND deleted_at IS NULL AND status = 'aprovado' FOR UPDATE LOOP
    IF NOT privado.escreve_na_creator(v.creator_id) THEN
      RAISE EXCEPTION 'vídeo não encontrado' USING ERRCODE = 'insufficient_privilege';
    END IF;
    IF v.postado_em IS DISTINCT FROM p_em THEN
      UPDATE public.videos SET postado_em = p_em WHERE id = v.id;
      PERFORM privado.evento_video(v.creator_id, v.id, 'postado', to_jsonb(v.postado_em), to_jsonb(p_em), NULL);
      n := n + 1;
    END IF;
  END LOOP;
  RETURN n;
END $$;

CREATE FUNCTION public.iniciar_revisao(p_sessao uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE s record;
BEGIN
  SELECT id, creator_id, status, tempos INTO s FROM public.sessoes WHERE id = p_sessao AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND OR NOT privado.escreve_na_creator(s.creator_id) THEN
    RAISE EXCEPTION 'sessão não encontrada' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF s.status = 'validando' OR s.status = 'validado' THEN RETURN; END IF;
  IF s.status <> 'gravado' THEN
    RAISE EXCEPTION 'a sessão ainda não tem vídeos editados' USING ERRCODE = 'check_violation';
  END IF;
  UPDATE public.sessoes SET status = 'validando',
    tempos = s.tempos || jsonb_build_object('val_ini', (extract(epoch FROM now()) * 1000)::bigint)
    WHERE id = p_sessao;
END $$;

CREATE FUNCTION public.concluir_revisao(p_sessao uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE s record; ap int; rp int;
BEGIN
  SELECT id, creator_id, status, tempos, config INTO s FROM public.sessoes WHERE id = p_sessao AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND OR NOT privado.escreve_na_creator(s.creator_id) THEN
    RAISE EXCEPTION 'sessão não encontrada' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF s.status = 'validado' THEN RETURN; END IF;
  IF s.status <> 'validando' THEN
    RAISE EXCEPTION 'a revisão não foi iniciada' USING ERRCODE = 'check_violation';
  END IF;
  SELECT count(*) FILTER (WHERE status = 'aprovado'), count(*) FILTER (WHERE status = 'reprovado') INTO ap, rp
    FROM public.videos WHERE sessao_id = p_sessao AND deleted_at IS NULL;
  UPDATE public.sessoes SET status = 'validado',
    tempos = s.tempos || jsonb_build_object('val_fim', (extract(epoch FROM now()) * 1000)::bigint),
    config = s.config || jsonb_build_object('videos_aprovados', ap, 'videos_reprovados', rp)
    WHERE id = p_sessao;
END $$;

-- Espaço: medido uma vez por dia pela rotina (chave secret); creator_id NULL = o bucket inteiro.
CREATE TABLE public.espaco_uso (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  creator_id uuid REFERENCES public.creators (id),
  bytes bigint NOT NULL CHECK (bytes >= 0),
  medido_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX espaco_uso_medido ON public.espaco_uso (creator_id, medido_em DESC);
ALTER TABLE public.espaco_uso ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.espaco_uso TO authenticated;
GRANT ALL ON public.espaco_uso TO service_role;
CREATE POLICY espaco_le ON public.espaco_uso FOR SELECT TO authenticated
  USING (creator_id IS NULL OR creator_id IN (SELECT privado.minhas_creators()));
ALTER TABLE public.creators ADD COLUMN aviso_espaco_em timestamptz;

-- Brutos que podem ir embora: sessão revisada, sem vídeo pendente nem reprovado, edição concluída.
CREATE FUNCTION privado.liberaveis(p_creator uuid)
RETURNS TABLE (id uuid, sessao_id uuid, produto text, nome text, tamanho bigint, criado_em timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT b.id, b.sessao_id, coalesce(p.nome, s.config->>'produto_nome', 'Gravação'), b.nome, b.tamanho_bytes, b.created_at
  FROM public.brutos b
  JOIN public.sessoes s ON s.id = b.sessao_id
  LEFT JOIN public.produtos p ON p.id = s.produto_id
  WHERE b.creator_id = p_creator
    AND b.status = 'enviado' AND b.deleted_at IS NULL AND b.na_lixeira_em IS NULL
    AND s.status = 'validado' AND s.deleted_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM public.videos v WHERE v.sessao_id = s.id AND v.deleted_at IS NULL AND v.status IN ('pendente', 'reprovado'))
    AND EXISTS (SELECT 1 FROM public.jobs j WHERE j.sessao_id = s.id AND j.status = 'pronto' AND j.deleted_at IS NULL)
  ORDER BY b.tamanho_bytes DESC NULLS LAST
$$;
REVOKE ALL ON FUNCTION privado.liberaveis(uuid) FROM public, anon, authenticated;

CREATE FUNCTION public.brutos_liberaveis(p_creator uuid)
RETURNS TABLE (id uuid, sessao_id uuid, produto text, nome text, tamanho bigint, criado_em timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT * FROM privado.liberaveis(p_creator) WHERE p_creator IN (SELECT privado.minhas_creators())
$$;

-- Só para a rotina diária (service_role): donas de creators com brutos liberáveis, e quando receberam o último aviso.
CREATE FUNCTION public.donas_com_liberaveis()
RETURNS TABLE (creator_id uuid, user_id uuid, aviso_espaco_em timestamptz, bytes bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT c.id, m.user_id, c.aviso_espaco_em, (SELECT coalesce(sum(l.tamanho), 0)::bigint FROM privado.liberaveis(c.id) l)
  FROM public.creators c JOIN public.membros m ON m.creator_id = c.id AND m.papel = 'dona'
  WHERE c.deleted_at IS NULL AND EXISTS (SELECT 1 FROM privado.liberaveis(c.id))
$$;
REVOKE ALL ON FUNCTION public.donas_com_liberaveis() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.donas_com_liberaveis() TO service_role;

CREATE FUNCTION public.liberar_brutos(p_ids uuid[]) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE b record; total bigint := 0;
BEGIN
  FOR b IN SELECT id, creator_id, tamanho_bytes FROM public.brutos WHERE id = ANY (p_ids) FOR UPDATE LOOP
    IF NOT privado.dona_da_creator(b.creator_id) THEN
      RAISE EXCEPTION 'só a dona apaga brutos' USING ERRCODE = 'insufficient_privilege';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM privado.liberaveis(b.creator_id) l WHERE l.id = b.id) THEN
      RAISE EXCEPTION 'este bruto ainda não pode ser apagado' USING ERRCODE = 'check_violation';
    END IF;
    UPDATE public.brutos SET na_lixeira_em = now() WHERE id = b.id;
    total := total + coalesce(b.tamanho_bytes, 0);
  END LOOP;
  IF (SELECT count(*) FROM public.brutos WHERE id = ANY (p_ids)) <> cardinality(p_ids) THEN
    RAISE EXCEPTION 'bruto não encontrado' USING ERRCODE = 'check_violation';
  END IF;
  RETURN total;
END $$;

REVOKE ALL ON FUNCTION public.revisar_video(uuid, text, text, int), public.textos_video(uuid, text, jsonb, jsonb),
  public.postar_videos(uuid[], timestamptz), public.iniciar_revisao(uuid), public.concluir_revisao(uuid),
  public.brutos_liberaveis(uuid), public.liberar_brutos(uuid[]) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.revisar_video(uuid, text, text, int), public.textos_video(uuid, text, jsonb, jsonb),
  public.postar_videos(uuid[], timestamptz), public.iniciar_revisao(uuid), public.concluir_revisao(uuid),
  public.brutos_liberaveis(uuid), public.liberar_brutos(uuid[]) TO authenticated, service_role;

-- Plano 07b2: preparação da gravação.
-- Preparar liga uma sessão a uma gravação da agenda sem nunca duplicar (trava no compromisso);
-- salvar confere a versão (updated_at) e grava a sessão e os eventos do DNA juntos;
-- a IA tem limite por pessoa, registrado aqui.

-- updated_at com o relógio de verdade: dois salvamentos na mesma transação têm versões diferentes.
CREATE OR REPLACE FUNCTION public.tocar_updated_at() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.updated_at := clock_timestamp();
  RETURN NEW;
END $$;

-- Gravação que se repete: cada ocorrência guarda a sua sessão.
ALTER TABLE public.compromisso_ocorrencias ADD COLUMN sessao_id uuid;
ALTER TABLE public.compromisso_ocorrencias
  ADD FOREIGN KEY (creator_id, sessao_id) REFERENCES public.sessoes (creator_id, id);
CREATE UNIQUE INDEX compromissos_sessao_idx ON public.compromissos (sessao_id) WHERE sessao_id IS NOT NULL;
CREATE UNIQUE INDEX compromisso_ocorrencias_sessao_idx ON public.compromisso_ocorrencias (sessao_id) WHERE sessao_id IS NOT NULL;

-- Preparar: devolve a sessão já ligada à gravação (ou à ocorrência) ou cria e liga uma nova.
CREATE FUNCTION public.preparar_sessao(p_compromisso uuid, p_inicio_original timestamptz, p_produto uuid, p_tipo text,
                                       p_config jsonb, p_roteiro jsonb, p_tempos jsonb) RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  c record; v_creator uuid; v_produto uuid := p_produto; v_sessao uuid;
BEGIN
  IF p_compromisso IS NOT NULL THEN
    SELECT id, creator_id, produto_id, rrule, sessao_id INTO c
      FROM public.compromissos WHERE id = p_compromisso AND deleted_at IS NULL AND tipo = 'gravacao' FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'gravação não encontrada' USING ERRCODE = 'insufficient_privilege';
    END IF;
    v_creator := c.creator_id;
    v_produto := c.produto_id;
    IF c.rrule IS NULL THEN
      v_sessao := c.sessao_id;
    ELSE
      IF p_inicio_original IS NULL THEN
        RAISE EXCEPTION 'falta a ocorrência' USING ERRCODE = 'check_violation';
      END IF;
      SELECT sessao_id INTO v_sessao FROM public.compromisso_ocorrencias
        WHERE compromisso_id = p_compromisso AND inicio_original = p_inicio_original;
    END IF;
    IF v_sessao IS NOT NULL AND EXISTS (SELECT 1 FROM public.sessoes WHERE id = v_sessao AND deleted_at IS NULL) THEN
      RETURN v_sessao;
    END IF;
  ELSE
    SELECT creator_id INTO v_creator FROM public.produtos WHERE id = p_produto AND deleted_at IS NULL;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'produto não encontrado' USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;

  INSERT INTO public.sessoes (creator_id, produto_id, tipo, status, config, roteiro, tempos)
    VALUES (v_creator, v_produto, coalesce(p_tipo, 'normal'), 'preparando',
            coalesce(p_config, '{}'), coalesce(p_roteiro, '{}'), coalesce(p_tempos, '{}'))
    RETURNING id INTO v_sessao;

  IF p_compromisso IS NOT NULL THEN
    IF c.rrule IS NULL THEN
      UPDATE public.compromissos SET sessao_id = v_sessao WHERE id = p_compromisso;
    ELSE
      INSERT INTO public.compromisso_ocorrencias (creator_id, compromisso_id, inicio_original, sessao_id)
        VALUES (v_creator, p_compromisso, p_inicio_original, v_sessao)
        ON CONFLICT (compromisso_id, inicio_original) DO UPDATE SET sessao_id = EXCLUDED.sessao_id;
    END IF;
  END IF;
  RETURN v_sessao;
END $$;
REVOKE ALL ON FUNCTION public.preparar_sessao(uuid, timestamptz, uuid, text, jsonb, jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.preparar_sessao(uuid, timestamptz, uuid, text, jsonb, jsonb, jsonb) TO authenticated;

-- Salvar: só na versão que a tela tem; senão devolve a versão atual para a tela reaplicar o que falta.
CREATE FUNCTION public.salvar_sessao(p_id uuid, p_base timestamptz, p_status text, p_config jsonb, p_roteiro jsonb,
                                     p_tempos jsonb, p_eventos jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  v_creator uuid; v_versao timestamptz; atual record;
BEGIN
  IF p_status NOT IN ('preparando', 'pronto') THEN
    RAISE EXCEPTION 'status % não se muda pela preparação', p_status USING ERRCODE = 'check_violation';
  END IF;
  UPDATE public.sessoes SET status = p_status, config = p_config, roteiro = p_roteiro, tempos = p_tempos
    WHERE id = p_id AND updated_at = p_base AND status IN ('preparando', 'pronto') AND deleted_at IS NULL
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
REVOKE ALL ON FUNCTION public.salvar_sessao(uuid, timestamptz, text, jsonb, jsonb, jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.salvar_sessao(uuid, timestamptz, text, jsonb, jsonb, jsonb, jsonb) TO authenticated;

-- Limite da IA: pedidos por pessoa na última hora.
CREATE TABLE privado.ia_pedidos (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL,
  creator_id uuid NOT NULL REFERENCES public.creators (id),
  tipo text NOT NULL,
  criado_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ia_pedidos_user_idx ON privado.ia_pedidos (user_id, criado_em);
REVOKE ALL ON privado.ia_pedidos FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON privado.ia_pedidos TO service_role;

CREATE FUNCTION public.registrar_pedido_ia(p_creator uuid, p_tipo text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  quem uuid := (SELECT auth.uid()); n int; limite constant int := 30;
BEGIN
  IF quem IS NULL OR p_creator NOT IN (SELECT privado.minhas_creators_escrita()) THEN
    RAISE EXCEPTION 'sem permissão' USING ERRCODE = 'insufficient_privilege';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('ia:' || quem::text));
  SELECT count(*) INTO n FROM privado.ia_pedidos WHERE user_id = quem AND criado_em > now() - interval '1 hour';
  IF n >= limite THEN
    RETURN false;
  END IF;
  INSERT INTO privado.ia_pedidos (user_id, creator_id, tipo) VALUES (quem, p_creator, p_tipo);
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.registrar_pedido_ia(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registrar_pedido_ia(uuid, text) TO authenticated;

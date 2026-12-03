-- 07h Acervo: cada vídeo sabe de que edição (job) veio; "editar de novo" cria outra edição sem apagar a anterior.

ALTER TABLE public.videos ADD COLUMN job_id uuid REFERENCES public.jobs (id);
CREATE INDEX videos_sessao_job_idx ON public.videos (sessao_id, job_id);
ALTER TABLE public.jobs ADD COLUMN motivo text;

-- Vídeos sem edição recebem o job `pronto` mais recente da sessão (se houver); os demais ficam "Edição 1" sem job.
CREATE FUNCTION privado.ligar_videos_aos_jobs() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  UPDATE public.videos v SET job_id = (
    SELECT j.id FROM public.jobs j WHERE j.sessao_id = v.sessao_id AND j.status = 'pronto' AND j.deleted_at IS NULL
    ORDER BY j.created_at DESC LIMIT 1)
  WHERE v.job_id IS NULL
$$;
REVOKE ALL ON FUNCTION privado.ligar_videos_aos_jobs() FROM public, anon, authenticated;
SELECT privado.ligar_videos_aos_jobs();

-- Igual ao 08a, gravando a edição (job_id) em cada vídeo.
CREATE OR REPLACE FUNCTION public.publicar_videos(p_job uuid, p_status text, p_videos jsonb, p_resumo jsonb) RETURNS int
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE j record; v jsonb; n int := 0;
BEGIN
  IF p_status NOT IN ('pronto', 'precisa_ajuda') THEN
    RAISE EXCEPTION 'status inválido' USING ERRCODE = 'check_violation';
  END IF;
  SELECT id, creator_id, sessao_id, status INTO j FROM public.jobs WHERE id = p_job FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'job não encontrado' USING ERRCODE = 'no_data_found'; END IF;
  IF j.status <> 'processando' THEN RETURN 0; END IF;  -- já publicado: não publica nem avisa de novo
  FOR v IN SELECT * FROM jsonb_array_elements(coalesce(p_videos, '[]'::jsonb)) LOOP
    INSERT INTO public.videos (id, creator_id, sessao_id, job_id, n, nome, fala, duracao_s, r2_key, capa_r2_key, textos, status)
    VALUES ((v->>'id')::uuid, j.creator_id, j.sessao_id, p_job, (v->>'n')::int, v->>'nome', v->>'fala', (v->>'duracao_s')::numeric,
      v->>'r2_key', v->>'capa_r2_key', coalesce(v->'textos', '{}'::jsonb), 'pendente')
    ON CONFLICT (id) DO NOTHING;
    IF FOUND THEN n := n + 1; END IF;
  END LOOP;
  UPDATE public.jobs SET status = p_status, terminado_em = now(), etapa = NULL,
    custo_ia_usd = custo_ia_usd + coalesce((p_resumo->>'custo_ia_usd')::numeric, 0),
    log = log || jsonb_build_array(coalesce(p_resumo, '{}'::jsonb) || jsonb_build_object('etapa', 'publicado', 'em', now()))
    WHERE id = p_job;
  PERFORM privado.avisar_job(p_job, CASE p_status WHEN 'pronto' THEN 'pronto' ELSE 'ajuda' END, left(p_resumo->>'motivo', 200),
    jsonb_array_length(coalesce(p_videos, '[]'::jsonb)));
  RETURN n;
END $$;

-- "Editar de novo": nova edição da mesma sessão, com o motivo. O cronômetro da revisão soma: o tempo parado vira pausa.
CREATE FUNCTION public.reeditar_sessao(p_sessao uuid, p_motivo text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE s record; m text := btrim(coalesce(p_motivo, '')); v_job uuid; l jsonb; n int;
  agora bigint := (extract(epoch FROM now()) * 1000)::bigint;
BEGIN
  SELECT id, creator_id, status, tempos, config INTO s FROM public.sessoes WHERE id = p_sessao AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND OR NOT privado.escreve_na_creator(s.creator_id) THEN
    RAISE EXCEPTION 'sessão não encontrada' USING ERRCODE = 'insufficient_privilege';
  END IF;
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
  INSERT INTO public.jobs (creator_id, sessao_id, motivo) VALUES (s.creator_id, p_sessao, m) RETURNING id INTO v_job;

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
REVOKE ALL ON FUNCTION public.reeditar_sessao(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.reeditar_sessao(uuid, text) TO authenticated;

-- Na re-edição, a revisão recomeça de onde parou: mantém val_ini e fecha a pausa aberta.
CREATE OR REPLACE FUNCTION public.iniciar_revisao(p_sessao uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE s record; l jsonb; n int; agora bigint := (extract(epoch FROM now()) * 1000)::bigint;
BEGIN
  SELECT id, creator_id, status, tempos, config INTO s FROM public.sessoes WHERE id = p_sessao AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND OR NOT privado.escreve_na_creator(s.creator_id) THEN
    RAISE EXCEPTION 'sessão não encontrada' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF s.status = 'validando' OR s.status = 'validado' THEN RETURN; END IF;
  IF s.status <> 'gravado' THEN
    RAISE EXCEPTION 'a sessão ainda não tem vídeos editados' USING ERRCODE = 'check_violation';
  END IF;
  IF s.tempos ? 'val_ini' THEN
    l := coalesce(s.config #> '{pausas,val}', '[]'::jsonb);
    n := CASE WHEN jsonb_typeof(l) = 'array' THEN jsonb_array_length(l) ELSE 0 END;
    IF n > 0 AND (l -> (n - 1) -> 1) = 'null'::jsonb THEN
      l := jsonb_set(l, ARRAY[(n - 1)::text, '1'], to_jsonb(agora));
      UPDATE public.sessoes SET status = 'validando', config = jsonb_set(s.config, '{pausas,val}', l) WHERE id = p_sessao;
    ELSE
      UPDATE public.sessoes SET status = 'validando' WHERE id = p_sessao;
    END IF;
  ELSE
    UPDATE public.sessoes SET status = 'validando',
      tempos = s.tempos || jsonb_build_object('val_ini', agora)
      WHERE id = p_sessao;
  END IF;
END $$;

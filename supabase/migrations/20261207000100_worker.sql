-- Plano 08a: fila do worker no Mac, sinal de vida, publicação dos vídeos e avisos de job.
-- Tudo aqui é chamado pelo worker (service_role), menos worker_vivo (o app mostra "computador desligado").

CREATE TABLE privado.workers (
  id text PRIMARY KEY,
  sinal_em timestamptz NOT NULL DEFAULT now(),
  versao text
);

-- Espera entre tentativas (queda curta de rede não gasta as 3 tentativas) e retomadas depois de queda do processo.
ALTER TABLE public.jobs ADD COLUMN proxima_em timestamptz, ADD COLUMN retomadas int NOT NULL DEFAULT 0;

CREATE TABLE privado.avisos_job (
  job_id uuid PRIMARY KEY REFERENCES public.jobs (id),
  tipo text NOT NULL CHECK (tipo IN ('pronto', 'ajuda')),
  motivo text,
  n_videos int,
  criado_em timestamptz NOT NULL DEFAULT now(),
  enviado_em timestamptz
);

CREATE FUNCTION public.worker_sinal(p_worker text, p_versao text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  INSERT INTO privado.workers (id, sinal_em, versao) VALUES (p_worker, now(), p_versao)
  ON CONFLICT (id) DO UPDATE SET sinal_em = now(), versao = excluded.versao
$$;

CREATE FUNCTION public.worker_vivo() RETURNS timestamptz
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT max(sinal_em) FROM privado.workers
$$;

-- Devolve à fila (sem contar tentativa) o que estava com um worker sem sinal há mais de 15 min;
-- devolve ao próprio worker o job que ele já tinha (retomada); senão pega o mais antigo da fila.
CREATE FUNCTION public.claim_job(p_worker text) RETURNS SETOF public.jobs
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE j public.jobs;
BEGIN
  -- worker sem sinal há 15 min: o job volta para a fila sem gastar tentativa (o próximo claim soma 1 de novo)
  UPDATE public.jobs SET status = 'na_fila', worker = NULL, etapa = NULL, tentativas = greatest(0, tentativas - 1)
    WHERE status = 'processando' AND deleted_at IS NULL
      AND (worker IS NULL OR NOT EXISTS (
        SELECT 1 FROM privado.workers w WHERE w.id = jobs.worker AND w.sinal_em > now() - interval '15 minutes'));
  -- o próprio job (o processo caiu e o launchd religou): retoma, no máximo 3 vezes
  SELECT * INTO j FROM public.jobs WHERE status = 'processando' AND worker = p_worker AND deleted_at IS NULL
    ORDER BY iniciado_em LIMIT 1 FOR UPDATE;
  IF FOUND THEN
    IF j.retomadas >= 3 THEN
      UPDATE public.jobs SET status = 'erro', terminado_em = now(),
        log = log || jsonb_build_array(jsonb_build_object('etapa', 'falhou', 'motivo', 'o worker caiu 3 vezes neste pedido', 'em', now()))
        WHERE id = j.id;
      PERFORM privado.avisar_job(j.id, 'ajuda', 'o worker caiu 3 vezes neste pedido', NULL);
    ELSE
      UPDATE public.jobs SET retomadas = retomadas + 1 WHERE id = j.id RETURNING * INTO j;
      RETURN NEXT j;
      RETURN;
    END IF;
  END IF;
  SELECT * INTO j FROM public.jobs WHERE status = 'na_fila' AND deleted_at IS NULL AND (proxima_em IS NULL OR proxima_em <= now())
    ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED;
  IF NOT FOUND THEN RETURN; END IF;
  UPDATE public.jobs SET status = 'processando', worker = p_worker, iniciado_em = now(), retomadas = 0,
    tentativas = tentativas + 1, etapa = 'baixar', terminado_em = NULL, proxima_em = NULL
    WHERE id = j.id RETURNING * INTO j;
  RETURN NEXT j;
END $$;

CREATE FUNCTION public.job_etapa(p_job uuid, p_etapa text, p_log jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE l jsonb;
BEGIN
  SELECT log INTO l FROM public.jobs WHERE id = p_job FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'job não encontrado' USING ERRCODE = 'no_data_found'; END IF;
  l := coalesce(l, '[]'::jsonb) || jsonb_build_array(coalesce(p_log, '{}'::jsonb) || jsonb_build_object('etapa', p_etapa, 'em', now()));
  IF jsonb_array_length(l) > 200 THEN
    l := (SELECT jsonb_agg(x ORDER BY o) FROM jsonb_array_elements(l) WITH ORDINALITY AS t(x, o) WHERE o > jsonb_array_length(l) - 200);
  END IF;
  UPDATE public.jobs SET etapa = p_etapa, log = l WHERE id = p_job;
END $$;

CREATE FUNCTION privado.avisar_job(p_job uuid, p_tipo text, p_motivo text, p_n int) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  INSERT INTO privado.avisos_job (job_id, tipo, motivo, n_videos) VALUES (p_job, p_tipo, p_motivo, p_n)
  ON CONFLICT (job_id) DO UPDATE SET tipo = excluded.tipo, motivo = excluded.motivo, n_videos = excluded.n_videos,
    criado_em = now(), enviado_em = NULL
$$;

CREATE FUNCTION public.job_falhou(p_job uuid, p_motivo text, p_definitivo boolean) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE j record; novo text;
BEGIN
  SELECT id, status, tentativas INTO j FROM public.jobs WHERE id = p_job FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'job não encontrado' USING ERRCODE = 'no_data_found'; END IF;
  IF j.status <> 'processando' THEN RETURN j.status; END IF;  -- já fechado (ex.: publicou e a resposta se perdeu)
  novo := CASE WHEN p_definitivo THEN 'precisa_ajuda' WHEN j.tentativas < 3 THEN 'na_fila' ELSE 'erro' END;
  UPDATE public.jobs SET status = novo, worker = CASE WHEN novo = 'na_fila' THEN NULL ELSE worker END,
    terminado_em = CASE WHEN novo = 'na_fila' THEN NULL ELSE now() END,
    -- espera antes de tentar de novo: 2, 10 min (queda curta de rede não gasta as tentativas)
    proxima_em = CASE WHEN novo = 'na_fila' THEN now() + (CASE j.tentativas WHEN 1 THEN interval '2 minutes' ELSE interval '10 minutes' END) END,
    log = log || jsonb_build_array(jsonb_build_object('etapa', 'falhou', 'motivo', left(p_motivo, 500), 'em', now()))
    WHERE id = p_job;
  IF novo <> 'na_fila' THEN PERFORM privado.avisar_job(p_job, 'ajuda', left(p_motivo, 200), NULL); END IF;
  RETURN novo;
END $$;

-- Publica os vídeos aprovados nas conferências e fecha o job de uma vez (a revisão nunca vê metade).
CREATE FUNCTION public.publicar_videos(p_job uuid, p_status text, p_videos jsonb, p_resumo jsonb) RETURNS int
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
    INSERT INTO public.videos (id, creator_id, sessao_id, n, nome, fala, duracao_s, r2_key, capa_r2_key, textos, status)
    VALUES ((v->>'id')::uuid, j.creator_id, j.sessao_id, (v->>'n')::int, v->>'nome', v->>'fala', (v->>'duracao_s')::numeric,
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

-- Para o disparo de avisos do app (cliente admin): o que falta mandar e para quem.
CREATE FUNCTION public.avisos_job_pendentes() RETURNS TABLE (
  job_id uuid, tipo text, sessao_id uuid, creator_id uuid, produto text, n_videos int, motivo text, destinatarios uuid[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT a.job_id, a.tipo, j.sessao_id, j.creator_id,
    coalesce(p.nome, s.config->>'produto_nome', 'Gravação'),
    coalesce(a.n_videos, 0),
    a.motivo,
    coalesce((SELECT array_agg(m.user_id) FROM public.membros m
      WHERE m.creator_id = j.creator_id AND m.papel = CASE a.tipo WHEN 'pronto' THEN 'dona' ELSE 'operador' END), '{}')
  FROM privado.avisos_job a
  JOIN public.jobs j ON j.id = a.job_id
  JOIN public.sessoes s ON s.id = j.sessao_id
  LEFT JOIN public.produtos p ON p.id = s.produto_id
  WHERE a.enviado_em IS NULL AND a.criado_em > now() - interval '2 days'
  ORDER BY a.criado_em
$$;

CREATE FUNCTION public.marcar_aviso_job(p_job uuid) RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  WITH m AS (UPDATE privado.avisos_job SET enviado_em = now() WHERE job_id = p_job AND enviado_em IS NULL RETURNING 1)
  SELECT EXISTS (SELECT 1 FROM m)
$$;

REVOKE ALL ON FUNCTION public.worker_sinal(text, text), public.claim_job(text), public.job_etapa(uuid, text, jsonb),
  public.job_falhou(uuid, text, boolean), public.publicar_videos(uuid, text, jsonb, jsonb),
  public.avisos_job_pendentes(), public.marcar_aviso_job(uuid), public.worker_vivo() FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION privado.avisar_job(uuid, text, text, int) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.worker_sinal(text, text), public.claim_job(text), public.job_etapa(uuid, text, jsonb),
  public.job_falhou(uuid, text, boolean), public.publicar_videos(uuid, text, jsonb, jsonb),
  public.avisos_job_pendentes(), public.marcar_aviso_job(uuid), public.worker_vivo() TO service_role;
GRANT EXECUTE ON FUNCTION public.worker_vivo() TO authenticated;

-- Plano B do operador (editar à mão no Mac) também vale para o que a edição automática não resolveu.
CREATE OR REPLACE FUNCTION public.marcar_editado(p_job uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.jobs WHERE id = p_job AND creator_id IN (SELECT privado.minhas_creators_escrita())) THEN
    RAISE EXCEPTION 'sem permissão' USING ERRCODE = 'insufficient_privilege';
  END IF;
  UPDATE public.jobs SET status = 'pronto', terminado_em = now(), etapa = NULL
    WHERE id = p_job AND status IN ('na_fila', 'precisa_ajuda', 'erro');
END $$;

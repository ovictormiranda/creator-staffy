-- 08b: vídeo barrado (publicado, escondido da creator) e as ações do operador: liberar, descartar, tentar de novo.

ALTER TABLE public.videos DROP CONSTRAINT videos_status_check;
ALTER TABLE public.videos ADD CONSTRAINT videos_status_check CHECK (status IN ('pendente', 'aprovado', 'reprovado', 'barrado'));
ALTER TABLE public.jobs ADD COLUMN rodada int NOT NULL DEFAULT 0;

CREATE FUNCTION privado.opera_na_creator(p_creator uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.membros m WHERE m.creator_id = p_creator AND m.user_id = (SELECT auth.uid()) AND m.papel = 'operador')
$$;
REVOKE ALL ON FUNCTION privado.opera_na_creator(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION privado.opera_na_creator(uuid) TO authenticated, service_role;

-- barrado só aparece para o operador (soma com a política "ler" da creator)
CREATE POLICY barrado_so_operador ON public.videos AS RESTRICTIVE FOR SELECT TO authenticated
  USING (status <> 'barrado' OR privado.opera_na_creator(creator_id));

-- pelo app ninguém muda status de/para barrado: só liberar_video (que roda como dono das funções)
CREATE FUNCTION privado.barrado_so_pela_funcao() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF current_user = 'authenticated' AND NEW.status IS DISTINCT FROM OLD.status AND (OLD.status = 'barrado' OR NEW.status = 'barrado') THEN
    RAISE EXCEPTION 'status de vídeo barrado só muda pelo operador' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER barrado_so_pela_funcao BEFORE UPDATE ON public.videos FOR EACH ROW EXECUTE FUNCTION privado.barrado_so_pela_funcao();

-- revisar: barrado não se revisa
CREATE OR REPLACE FUNCTION public.revisar_video(p_video uuid, p_status text, p_motivo text, p_tempo_ms int) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v record;
BEGIN
  SELECT id, creator_id, status INTO v FROM public.videos WHERE id = p_video AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND OR NOT privado.escreve_na_creator(v.creator_id) THEN
    RAISE EXCEPTION 'vídeo não encontrado' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF v.status = 'barrado' THEN
    RAISE EXCEPTION 'vídeo barrado não se revisa' USING ERRCODE = 'check_violation';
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

-- publicar: cada vídeo pode vir barrado (com o motivo); o aviso conta só os outros
CREATE OR REPLACE FUNCTION public.publicar_videos(p_job uuid, p_status text, p_videos jsonb, p_resumo jsonb) RETURNS int
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE j record; v jsonb; n int := 0; st text;
BEGIN
  IF p_status NOT IN ('pronto', 'precisa_ajuda') THEN
    RAISE EXCEPTION 'status inválido' USING ERRCODE = 'check_violation';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(p_videos, '[]'::jsonb)) x WHERE coalesce(x->>'status', 'pendente') NOT IN ('pendente', 'barrado')) THEN
    RAISE EXCEPTION 'status de vídeo inválido' USING ERRCODE = 'check_violation';
  END IF;
  SELECT id, creator_id, sessao_id, status INTO j FROM public.jobs WHERE id = p_job FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'job não encontrado' USING ERRCODE = 'no_data_found'; END IF;
  IF j.status <> 'processando' THEN RETURN 0; END IF;  -- já publicado: não publica nem avisa de novo
  FOR v IN SELECT * FROM jsonb_array_elements(coalesce(p_videos, '[]'::jsonb)) LOOP
    st := coalesce(v->>'status', 'pendente');
    INSERT INTO public.videos (id, creator_id, sessao_id, job_id, n, nome, fala, duracao_s, r2_key, capa_r2_key, textos, status, motivo)
    VALUES ((v->>'id')::uuid, j.creator_id, j.sessao_id, p_job, (v->>'n')::int, v->>'nome', v->>'fala', (v->>'duracao_s')::numeric,
      v->>'r2_key', v->>'capa_r2_key', coalesce(v->'textos', '{}'::jsonb), st, CASE WHEN st = 'barrado' THEN left(v->>'motivo', 500) END)
    ON CONFLICT (id) DO NOTHING;
    IF FOUND THEN n := n + 1; END IF;
  END LOOP;
  UPDATE public.jobs SET status = p_status, terminado_em = now(), etapa = NULL,
    custo_ia_usd = custo_ia_usd + coalesce((p_resumo->>'custo_ia_usd')::numeric, 0),
    log = log || jsonb_build_array(coalesce(p_resumo, '{}'::jsonb) || jsonb_build_object('etapa', 'publicado', 'em', now()))
    WHERE id = p_job;
  PERFORM privado.avisar_job(p_job, CASE p_status WHEN 'pronto' THEN 'pronto' ELSE 'ajuda' END, left(p_resumo->>'motivo', 200),
    (SELECT count(*)::int FROM jsonb_array_elements(coalesce(p_videos, '[]'::jsonb)) x WHERE coalesce(x->>'status', 'pendente') <> 'barrado'));
  RETURN n;
END $$;

-- sessão já revisada volta a ter vídeo para revisar: o tempo parado vira pausa (igual ao reeditar_sessao)
CREATE FUNCTION privado.reabrir_revisao(p_sessao uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE s record; l jsonb;
BEGIN
  SELECT status, tempos, config INTO s FROM public.sessoes WHERE id = p_sessao FOR UPDATE;
  IF s.status <> 'validado' THEN RETURN; END IF;
  l := coalesce(s.config #> '{pausas,val}', '[]'::jsonb);
  IF jsonb_typeof(l) <> 'array' THEN l := '[]'::jsonb; END IF;
  IF s.tempos ? 'val_fim' THEN l := l || jsonb_build_array(jsonb_build_array((s.tempos->>'val_fim')::bigint, NULL)); END IF;
  UPDATE public.sessoes SET status = 'gravado', tempos = coalesce(s.tempos, '{}'::jsonb) - 'val_fim',
    config = jsonb_set(coalesce(s.config, '{}'::jsonb) || jsonb_build_object('pausas', coalesce(s.config -> 'pausas', '{}'::jsonb)), '{pausas,val}', l)
    WHERE id = p_sessao;
END $$;
REVOKE ALL ON FUNCTION privado.reabrir_revisao(uuid) FROM public, anon, authenticated;

CREATE FUNCTION public.liberar_video(p_video uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v record; a record; n int := 1;
BEGIN
  SELECT id, creator_id, sessao_id, job_id, status, motivo INTO v FROM public.videos WHERE id = p_video AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND OR NOT privado.opera_na_creator(v.creator_id) THEN
    RAISE EXCEPTION 'vídeo não encontrado' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF v.status <> 'barrado' THEN RAISE EXCEPTION 'nao_barrado' USING ERRCODE = 'check_violation'; END IF;
  UPDATE public.videos SET status = 'pendente', motivo = NULL WHERE id = p_video;
  PERFORM privado.evento_video(v.creator_id, p_video, 'liberar', to_jsonb('barrado'::text), to_jsonb('pendente'::text), v.motivo);
  PERFORM privado.reabrir_revisao(v.sessao_id);
  IF v.job_id IS NOT NULL THEN
    SELECT tipo, n_videos, enviado_em INTO a FROM privado.avisos_job WHERE job_id = v.job_id;
    IF FOUND AND a.enviado_em IS NULL AND a.tipo = 'pronto' THEN n := coalesce(a.n_videos, 0) + 1; END IF;
    PERFORM privado.avisar_job(v.job_id, 'pronto', NULL, n);
  END IF;
END $$;

CREATE FUNCTION public.descartar_video(p_video uuid, p_motivo text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v record;
BEGIN
  SELECT id, creator_id, status INTO v FROM public.videos WHERE id = p_video AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND OR NOT privado.opera_na_creator(v.creator_id) THEN
    RAISE EXCEPTION 'vídeo não encontrado' USING ERRCODE = 'insufficient_privilege';
  END IF;
  UPDATE public.videos SET na_lixeira_em = coalesce(na_lixeira_em, now()) WHERE id = p_video;
  PERFORM privado.evento_video(v.creator_id, p_video, 'descartar', to_jsonb(v.status), NULL, left(nullif(btrim(coalesce(p_motivo, '')), ''), 300));
END $$;

CREATE FUNCTION public.tentar_de_novo(p_job uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE j record;
BEGIN
  SELECT id, creator_id, status INTO j FROM public.jobs WHERE id = p_job AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND OR NOT privado.opera_na_creator(j.creator_id) THEN
    RAISE EXCEPTION 'pedido não encontrado' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF j.status NOT IN ('erro', 'precisa_ajuda') THEN RAISE EXCEPTION 'nao_parado' USING ERRCODE = 'check_violation'; END IF;
  IF EXISTS (SELECT 1 FROM public.videos WHERE job_id = p_job AND deleted_at IS NULL AND na_lixeira_em IS NULL AND status <> 'barrado') THEN
    RAISE EXCEPTION 'tem_videos' USING ERRCODE = 'check_violation';
  END IF;
  UPDATE public.videos SET na_lixeira_em = now() WHERE job_id = p_job AND status = 'barrado' AND na_lixeira_em IS NULL;
  UPDATE public.jobs SET status = 'na_fila', tentativas = 0, retomadas = 0, etapa = NULL, progresso = NULL, worker = NULL,
    iniciado_em = NULL, terminado_em = NULL, proxima_em = now(), rodada = rodada + 1,
    log = log || jsonb_build_array(jsonb_build_object('etapa', 'tentar_de_novo', 'em', now()))
    WHERE id = p_job;
END $$;

REVOKE ALL ON FUNCTION public.liberar_video(uuid), public.descartar_video(uuid, text), public.tentar_de_novo(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.liberar_video(uuid), public.descartar_video(uuid, text), public.tentar_de_novo(uuid) TO authenticated;

-- espaço: vídeo barrado ainda sem decisão segura o bruto
CREATE OR REPLACE FUNCTION privado.liberaveis(p_creator uuid)
RETURNS TABLE (id uuid, sessao_id uuid, produto text, nome text, tamanho bigint, criado_em timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT b.id, b.sessao_id, coalesce(p.nome, s.config->>'produto_nome', 'Gravação'), b.nome, b.tamanho_bytes, b.created_at
  FROM public.brutos b
  JOIN public.sessoes s ON s.id = b.sessao_id
  LEFT JOIN public.produtos p ON p.id = s.produto_id
  WHERE b.creator_id = p_creator
    AND b.status = 'enviado' AND b.deleted_at IS NULL AND b.na_lixeira_em IS NULL
    AND s.status = 'validado' AND s.deleted_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM public.videos v WHERE v.sessao_id = s.id AND v.deleted_at IS NULL AND v.na_lixeira_em IS NULL
                    AND v.status IN ('pendente', 'reprovado'))
    -- barrado só segura enquanto a edição dele pede ajuda; o de uma edição pronta (regra dos 80%) não prende o espaço
    AND NOT EXISTS (SELECT 1 FROM public.videos v JOIN public.jobs jb ON jb.id = v.job_id
                    WHERE v.sessao_id = s.id AND v.deleted_at IS NULL AND v.na_lixeira_em IS NULL AND v.status = 'barrado'
                      AND jb.status <> 'pronto')
    AND EXISTS (SELECT 1 FROM public.jobs j WHERE j.sessao_id = s.id AND j.status = 'pronto' AND j.deleted_at IS NULL)
  ORDER BY b.tamanho_bytes DESC NULLS LAST
$$;
REVOKE ALL ON FUNCTION privado.liberaveis(uuid) FROM public, anon, authenticated;

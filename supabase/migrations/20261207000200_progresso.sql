-- 08a: progresso da edição para a barra na sessão ({etapa, feito, total, pct, previsto_s, em}).
ALTER TABLE public.jobs ADD COLUMN progresso jsonb;

CREATE FUNCTION public.job_progresso(p_job uuid, p_progresso jsonb) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  UPDATE public.jobs SET progresso = coalesce(p_progresso, '{}'::jsonb) || jsonb_build_object('em', now())
    WHERE id = p_job AND status = 'processando'
$$;
REVOKE ALL ON FUNCTION public.job_progresso(uuid, jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.job_progresso(uuid, jsonb) TO service_role;

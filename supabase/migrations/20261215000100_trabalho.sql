-- 23: horas trabalhadas. A página da gravação bate o ponto a cada minuto enquanto a dona trabalha; o banco junta os
-- pontos em blocos (intervalo de até 10 min continua o bloco). Só leitura para o app; escrita só pelo bater_ponto.
CREATE TABLE public.trabalho (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  creator_id uuid NOT NULL REFERENCES public.creators (id),
  sessao_id uuid NOT NULL REFERENCES public.sessoes (id),
  etapa text NOT NULL CHECK (etapa IN ('curadoria', 'gravacao', 'revisao')),
  inicio timestamptz NOT NULL,
  fim timestamptz NOT NULL,
  CHECK (fim >= inicio)
);
CREATE INDEX trabalho_creator_fim_idx ON public.trabalho (creator_id, fim);
CREATE INDEX trabalho_sessao_idx ON public.trabalho (sessao_id, etapa, fim DESC);
ALTER TABLE public.trabalho ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.trabalho TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.trabalho TO service_role;
CREATE POLICY trabalho_ler ON public.trabalho FOR SELECT TO authenticated
  USING (creator_id IN (SELECT privado.minhas_creators()));

-- true = contou; false = quem bateu não é a dona (operador e mentora não somam horas).
CREATE FUNCTION public.bater_ponto(p_sessao uuid, p_etapa text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE c uuid; ultimo bigint;
BEGIN
  IF p_etapa NOT IN ('curadoria', 'gravacao', 'revisao') THEN
    RAISE EXCEPTION 'etapa inválida' USING ERRCODE = '22023';
  END IF;
  SELECT creator_id INTO c FROM public.sessoes WHERE id = p_sessao AND deleted_at IS NULL AND NOT is_teste;
  IF c IS NULL OR NOT privado.dona_da_creator(c) THEN RETURN false; END IF;
  -- duas abas batendo juntas não abrem dois blocos
  PERFORM pg_advisory_xact_lock(hashtext(p_sessao::text || p_etapa));
  SELECT id INTO ultimo FROM public.trabalho
   WHERE sessao_id = p_sessao AND etapa = p_etapa AND fim >= now() - interval '10 minutes'
   ORDER BY fim DESC LIMIT 1 FOR UPDATE;
  IF ultimo IS NOT NULL THEN
    UPDATE public.trabalho SET fim = greatest(fim, now()) WHERE id = ultimo;
  ELSE
    INSERT INTO public.trabalho (creator_id, sessao_id, etapa, inicio, fim)
    VALUES (c, p_sessao, p_etapa, now() - interval '1 minute', now());
  END IF;
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.bater_ponto(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.bater_ponto(uuid, text) TO authenticated;

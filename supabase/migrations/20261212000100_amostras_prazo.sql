-- 16: controle de amostras — prazo de 14 dias do TikTok a partir do recebimento, entregas (vídeo/live) e avisos
-- de 5, 3 e 0 dias às 10h de Brasília. Uma amostra = um produto (cada leva vira um produto novo).

------------------------------------------------------------------ amostras
ALTER TABLE public.amostras
  ADD COLUMN controle text NOT NULL DEFAULT 'antigo' CHECK (controle IN ('prazo', 'aguardando', 'antigo')),
  ADD COLUMN recebido_em date,
  ADD COLUMN prazo_dias int NOT NULL DEFAULT 14 CHECK (prazo_dias BETWEEN 1 AND 90),
  ADD CONSTRAINT amostras_prazo_com_data CHECK (controle <> 'prazo' OR recebido_em IS NOT NULL);

-- o que já existe: tenho/quero = antigo (sem alerta de surpresa); pedi = ainda não recebi
UPDATE public.amostras SET controle = 'aguardando' WHERE status = 'pedi';

-- uma amostra ativa por produto (fica a mais nova)
UPDATE public.amostras a SET deleted_at = now()
WHERE a.deleted_at IS NULL AND EXISTS (
  SELECT 1 FROM public.amostras b
  WHERE b.creator_id = a.creator_id AND b.produto_id = a.produto_id AND b.deleted_at IS NULL
    AND (b.created_at, b.id) > (a.created_at, a.id));
CREATE UNIQUE INDEX amostras_um_por_produto ON public.amostras (creator_id, produto_id) WHERE deleted_at IS NULL;

------------------------------------------------------------------ entregas
CREATE TABLE public.amostra_entregas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES public.creators (id),
  produto_id uuid NOT NULL,
  tipo text NOT NULL CHECK (tipo IN ('video', 'live')),
  feito_em date NOT NULL,
  criado_por uuid DEFAULT auth.uid() REFERENCES auth.users (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  FOREIGN KEY (creator_id, produto_id) REFERENCES public.produtos (creator_id, id)
);
CREATE INDEX amostra_entregas_produto_idx ON public.amostra_entregas (creator_id, produto_id);
ALTER TABLE public.amostra_entregas ENABLE ROW LEVEL SECURITY;
CREATE POLICY ler ON public.amostra_entregas FOR SELECT TO authenticated
  USING (creator_id IN (SELECT privado.minhas_creators()));
CREATE POLICY incluir ON public.amostra_entregas FOR INSERT TO authenticated
  WITH CHECK (creator_id IN (SELECT privado.minhas_creators_escrita()));
CREATE POLICY alterar ON public.amostra_entregas FOR UPDATE TO authenticated
  USING (creator_id IN (SELECT privado.minhas_creators_escrita()))
  WITH CHECK (creator_id IN (SELECT privado.minhas_creators_escrita()));
GRANT SELECT ON public.amostra_entregas TO authenticated;
GRANT INSERT (creator_id, produto_id, tipo, feito_em) ON public.amostra_entregas TO authenticated;
GRANT UPDATE (deleted_at) ON public.amostra_entregas TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.amostra_entregas TO service_role;

------------------------------------------------------------------ situação (o app grava por aqui)
CREATE FUNCTION public.definir_amostra(p_produto uuid, p_controle text, p_recebido date DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  c uuid;
  hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  IF p_controle NOT IN ('prazo', 'aguardando', 'antigo') THEN
    RAISE EXCEPTION 'controle inválido' USING ERRCODE = '22023';
  END IF;
  IF p_controle = 'prazo' AND (p_recebido IS NULL OR p_recebido > hoje) THEN
    RAISE EXCEPTION 'data inválida' USING ERRCODE = '22023';
  END IF;
  SELECT creator_id INTO c FROM public.produtos
  WHERE id = p_produto AND creator_id IN (SELECT privado.minhas_creators_escrita());
  IF c IS NULL THEN
    RAISE EXCEPTION 'sem permissão' USING ERRCODE = 'insufficient_privilege';
  END IF;
  UPDATE public.amostras
  SET controle = p_controle,
      recebido_em = CASE WHEN p_controle = 'prazo' THEN p_recebido ELSE recebido_em END, -- toque errado não apaga a data
      status = CASE WHEN p_controle = 'aguardando' THEN 'pedi' ELSE 'tenho' END,
      updated_at = now()
  WHERE creator_id = c AND produto_id = p_produto AND deleted_at IS NULL;
  IF NOT FOUND THEN
    INSERT INTO public.amostras (creator_id, produto_id, status, controle, recebido_em)
    VALUES (c, p_produto, CASE WHEN p_controle = 'aguardando' THEN 'pedi' ELSE 'tenho' END, p_controle,
            CASE WHEN p_controle = 'prazo' THEN p_recebido END);
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.definir_amostra(uuid, text, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.definir_amostra(uuid, text, date) TO authenticated;

------------------------------------------------------------------ avisos
CREATE TABLE privado.avisos_amostra (
  amostra_id uuid NOT NULL REFERENCES public.amostras (id),
  marco int NOT NULL CHECK (marco IN (5, 3, 0)),
  enviado_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (amostra_id, marco)
);
REVOKE ALL ON privado.avisos_amostra FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.avisos_amostra_pendentes(p_agora timestamptz DEFAULT now()) RETURNS TABLE (
  amostra_id uuid, produto_id uuid, produto text, marco int, vence_em date, destinatarios uuid[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH local AS (SELECT (p_agora AT TIME ZONE 'America/Sao_Paulo') AS t),
  hoje AS (SELECT t::date AS dia, extract(hour FROM t) AS hora FROM local),
  devidas AS (
    SELECT a.id, a.creator_id, a.produto_id, p.nome, (a.recebido_em + a.prazo_dias) AS vence,
           (a.recebido_em + a.prazo_dias) - h.dia AS faltam, a.recebido_em
    FROM public.amostras a
    JOIN public.produtos p ON p.id = a.produto_id AND p.creator_id = a.creator_id AND p.deleted_at IS NULL
    CROSS JOIN hoje h
    WHERE a.deleted_at IS NULL AND a.controle = 'prazo' AND h.hora >= 10
      AND (a.recebido_em + a.prazo_dias) - h.dia IN (5, 3, 0)
  )
  SELECT d.id, d.produto_id, d.nome, d.faltam, d.vence,
    coalesce((SELECT array_agg(m.user_id ORDER BY m.user_id) FROM public.membros m
      WHERE m.creator_id = d.creator_id AND m.papel IN ('dona', 'operador')), '{}')
  FROM devidas d
  WHERE NOT EXISTS (SELECT 1 FROM privado.avisos_amostra x WHERE x.amostra_id = d.id AND x.marco = d.faltam)
    AND NOT EXISTS (SELECT 1 FROM public.amostra_entregas e
      WHERE e.creator_id = d.creator_id AND e.produto_id = d.produto_id AND e.deleted_at IS NULL
        AND e.feito_em >= d.recebido_em)
    AND NOT EXISTS (SELECT 1 FROM public.videos v JOIN public.sessoes s ON s.id = v.sessao_id
      WHERE s.creator_id = d.creator_id AND s.produto_id = d.produto_id AND v.deleted_at IS NULL
        AND v.postado_em IS NOT NULL AND (v.postado_em AT TIME ZONE 'America/Sao_Paulo')::date >= d.recebido_em)
  ORDER BY d.vence, d.nome
$$;

CREATE FUNCTION public.marcar_aviso_amostra(p_amostra uuid, p_marco int) RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  WITH m AS (INSERT INTO privado.avisos_amostra (amostra_id, marco) VALUES (p_amostra, p_marco)
             ON CONFLICT DO NOTHING RETURNING 1)
  SELECT EXISTS (SELECT 1 FROM m)
$$;

REVOKE ALL ON FUNCTION public.avisos_amostra_pendentes(timestamptz), public.marcar_aviso_amostra(uuid, int)
  FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.avisos_amostra_pendentes(timestamptz), public.marcar_aviso_amostra(uuid, int)
  TO service_role;

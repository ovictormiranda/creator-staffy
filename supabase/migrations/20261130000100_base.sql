-- Creator Staffy, fase 1: schema base.
-- Modelo híbrido: colunas relacionais para chaves, status, datas e filtros; JSONB para as estruturas
-- aninhadas do protótipo (roteiro com versões, textos com versões). Exclusão sempre lógica (deleted_at).

CREATE FUNCTION public.tocar_updated_at() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;

-- Quem é a creator e quem acessa os dados dela.
CREATE TABLE public.creators (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  handle text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  is_teste boolean NOT NULL DEFAULT false
);

CREATE TABLE public.membros (
  creator_id uuid NOT NULL REFERENCES public.creators (id),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  papel text NOT NULL CHECK (papel IN ('dona', 'mentora', 'operador')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (creator_id, user_id)
);
CREATE INDEX membros_user_idx ON public.membros (user_id);

-- Catálogo, amostras, roteiros e agenda.
CREATE TABLE public.produtos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES public.creators (id),
  slug text NOT NULL,
  nome text NOT NULL,
  nicho text,
  dados jsonb NOT NULL DEFAULT '{}',
  curadoria_profunda boolean NOT NULL DEFAULT false,
  legado_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  is_teste boolean NOT NULL DEFAULT false,
  UNIQUE (creator_id, slug),
  UNIQUE (creator_id, legado_id)
);

CREATE TABLE public.amostras (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES public.creators (id),
  produto_id uuid NOT NULL REFERENCES public.produtos (id),
  status text NOT NULL CHECK (status IN ('tenho', 'pedi', 'quero')),
  dados jsonb NOT NULL DEFAULT '{}',
  legado_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  is_teste boolean NOT NULL DEFAULT false,
  UNIQUE (creator_id, legado_id)
);

CREATE TABLE public.roteiros (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES public.creators (id),
  produto_id uuid REFERENCES public.produtos (id),
  origem text,
  -- ganchos, módulos, CTAs, formatos, referências e contexto, no formato do protótipo ({hist, i} por item)
  conteudo jsonb NOT NULL DEFAULT '{}',
  legado_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  is_teste boolean NOT NULL DEFAULT false,
  UNIQUE (creator_id, legado_id)
);

CREATE TABLE public.agenda (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES public.creators (id),
  dia date NOT NULL,
  itens jsonb NOT NULL DEFAULT '[]',
  legado_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  is_teste boolean NOT NULL DEFAULT false,
  UNIQUE (creator_id, dia),
  UNIQUE (creator_id, legado_id)
);

-- Produção: sessão de gravação, brutos enviados, pedidos de processamento e vídeos gerados.
CREATE TABLE public.sessoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES public.creators (id),
  produto_id uuid REFERENCES public.produtos (id),
  tipo text NOT NULL DEFAULT 'normal' CHECK (tipo IN ('normal', 'unico', 'avulso')),
  status text NOT NULL,
  -- cenários, modo, corpo, nvid, gextra, pedido, beats
  config jsonb NOT NULL DEFAULT '{}',
  -- ganchos, módulos, CTAs, mod_sel, feitos (cópia do roteiro usada nesta sessão)
  roteiro jsonb NOT NULL DEFAULT '{}',
  -- pares *_ini/*_fim dos cronômetros
  tempos jsonb NOT NULL DEFAULT '{}',
  legado_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  is_teste boolean NOT NULL DEFAULT false,
  UNIQUE (creator_id, legado_id)
);

CREATE TABLE public.brutos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES public.creators (id),
  sessao_id uuid NOT NULL REFERENCES public.sessoes (id),
  ordem int NOT NULL DEFAULT 1,
  r2_key text,
  nome text,
  tamanho_bytes bigint,
  duracao_s numeric,
  status text NOT NULL DEFAULT 'enviando' CHECK (status IN ('enviando', 'enviado', 'falhou')),
  meta jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  is_teste boolean NOT NULL DEFAULT false
);

CREATE TABLE public.jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES public.creators (id),
  sessao_id uuid NOT NULL REFERENCES public.sessoes (id),
  status text NOT NULL DEFAULT 'na_fila'
    CHECK (status IN ('na_fila', 'processando', 'pronto', 'precisa_ajuda', 'erro')),
  etapa text,
  tentativas int NOT NULL DEFAULT 0,
  log jsonb NOT NULL DEFAULT '[]',
  custo_ia_usd numeric NOT NULL DEFAULT 0,
  worker text,
  iniciado_em timestamptz,
  terminado_em timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  is_teste boolean NOT NULL DEFAULT false
);

CREATE TABLE public.videos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES public.creators (id),
  sessao_id uuid NOT NULL REFERENCES public.sessoes (id),
  n int,
  nome text,
  fala text,
  duracao_s numeric,
  r2_key text,
  capa_r2_key text,
  -- headline, legenda e hashtags no formato {hist, i, alts}
  textos jsonb NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'aprovado', 'reprovado')),
  motivo text,
  tempo_revisao_ms int NOT NULL DEFAULT 0,
  arquivado boolean NOT NULL DEFAULT false,
  baixado_em timestamptz,
  legado_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  is_teste boolean NOT NULL DEFAULT false,
  UNIQUE (creator_id, legado_id)
);

-- DNA: histórico só de inclusão de cada edição, aprovação e reprovação; e os documentos versionados.
CREATE TABLE public.eventos (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  creator_id uuid NOT NULL REFERENCES public.creators (id),
  user_id uuid REFERENCES auth.users (id),
  tipo text NOT NULL,
  alvo_tipo text,
  alvo_id text,
  antes jsonb,
  depois jsonb,
  motivo text,
  criado_em timestamptz NOT NULL DEFAULT now(),
  legado_id text,
  is_teste boolean NOT NULL DEFAULT false,
  UNIQUE (creator_id, legado_id)
);

CREATE TABLE public.dna_docs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES public.creators (id),
  tipo text NOT NULL CHECK (tipo IN ('perfil', 'caderno')),
  versao int NOT NULL,
  conteudo text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  is_teste boolean NOT NULL DEFAULT false,
  UNIQUE (creator_id, tipo, versao)
);

-- Curadoria: referências globais (creator_id nulo) ou de uma creator.
CREATE TABLE public.referencias (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid REFERENCES public.creators (id),
  tipo text NOT NULL CHECK (tipo IN ('video', 'catalogo', 'creator', 'insight', 'template', 'cta',
                                     'modulo_base', 'formato', 'exemplo')),
  chave text NOT NULL,
  dados jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  is_teste boolean NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX referencias_chave_idx ON public.referencias
  (coalesce(creator_id, '00000000-0000-0000-0000-000000000000'::uuid), tipo, chave);

-- updated_at automático
DO $$
DECLARE t text;
BEGIN
  FOR t IN SELECT table_name FROM information_schema.columns
           WHERE table_schema = 'public' AND column_name = 'updated_at' LOOP
    EXECUTE format('CREATE TRIGGER tocar_updated_at BEFORE UPDATE ON public.%I
                    FOR EACH ROW EXECUTE FUNCTION public.tocar_updated_at()', t);
  END LOOP;
END $$;

-- Índices de acesso por creator e por sessão
CREATE INDEX produtos_creator_idx ON public.produtos (creator_id);
CREATE INDEX amostras_creator_idx ON public.amostras (creator_id);
CREATE INDEX roteiros_creator_idx ON public.roteiros (creator_id);
CREATE INDEX sessoes_creator_idx ON public.sessoes (creator_id);
CREATE INDEX brutos_sessao_idx ON public.brutos (sessao_id);
CREATE INDEX brutos_creator_idx ON public.brutos (creator_id);
CREATE INDEX jobs_sessao_idx ON public.jobs (sessao_id);
CREATE INDEX jobs_creator_idx ON public.jobs (creator_id);
CREATE INDEX jobs_status_idx ON public.jobs (status);
CREATE INDEX videos_sessao_idx ON public.videos (sessao_id);
CREATE INDEX videos_creator_idx ON public.videos (creator_id);
CREATE INDEX eventos_creator_idx ON public.eventos (creator_id, criado_em);
CREATE INDEX dna_docs_creator_idx ON public.dna_docs (creator_id);
CREATE INDEX referencias_creator_idx ON public.referencias (creator_id);

-- RLS ligado em todas as tabelas; as políticas vêm na próxima migração (sem política = ninguém acessa).
ALTER TABLE public.creators ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.membros ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.produtos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.amostras ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roteiros ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agenda ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.brutos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.videos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.eventos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dna_docs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referencias ENABLE ROW LEVEL SECURITY;

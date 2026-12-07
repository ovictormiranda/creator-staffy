export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      avisos_push: {
        Row: {
          id: string
          user_id: string
          endpoint: string
          p256dh: string
          auth: string
          aparelho: string | null
          ativo: boolean
          criado_em: string
          ultima_falha: string | null
        }
        Insert: {
          id?: string
          user_id?: string
          endpoint: string
          p256dh: string
          auth: string
          aparelho?: string | null
          ativo?: boolean
          criado_em?: string
          ultima_falha?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          endpoint?: string
          p256dh?: string
          auth?: string
          aparelho?: string | null
          ativo?: boolean
          criado_em?: string
          ultima_falha?: string | null
        }
        Relationships: []
      }
      compromisso_ocorrencias: {
        Row: {
          id: string
          creator_id: string
          compromisso_id: string
          inicio_original: string
          novo_inicio: string | null
          novo_fim: string | null
          status: string | null
          sessao_id: string | null
          marcado_em: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          creator_id: string
          compromisso_id: string
          inicio_original: string
          novo_inicio?: string | null
          novo_fim?: string | null
          status?: string | null
          sessao_id?: string | null
          marcado_em?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          creator_id?: string
          compromisso_id?: string
          inicio_original?: string
          novo_inicio?: string | null
          novo_fim?: string | null
          status?: string | null
          sessao_id?: string | null
          marcado_em?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      compromissos: {
        Row: {
          id: string
          creator_id: string
          criado_por: string | null
          tipo: string
          titulo: string
          produto_id: string | null
          sessao_id: string | null
          dia_inteiro: boolean
          inicio: string
          fim: string
          rrule: string | null
          visibilidade: string
          aviso_min: number | null
          observacao: string | null
          created_at: string
          updated_at: string
          deleted_at: string | null
        }
        Insert: {
          id?: string
          creator_id: string
          criado_por?: string | null
          tipo: string
          titulo: string
          produto_id?: string | null
          sessao_id?: string | null
          dia_inteiro?: boolean
          inicio: string
          fim: string
          rrule?: string | null
          visibilidade?: string
          aviso_min?: number | null
          observacao?: string | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Update: {
          id?: string
          creator_id?: string
          criado_por?: string | null
          tipo?: string
          titulo?: string
          produto_id?: string | null
          sessao_id?: string | null
          dia_inteiro?: boolean
          inicio?: string
          fim?: string
          rrule?: string | null
          visibilidade?: string
          aviso_min?: number | null
          observacao?: string | null
          created_at?: string
          updated_at?: string
          deleted_at?: string | null
        }
        Relationships: []
      }
      frases_do_dia: {
        Row: {
          creator_id: string
          dia: string
          tipo: string
          texto: string
          referencia: string | null
          aplicacao: string
          criado_em: string
        }
        Insert: {
          creator_id: string
          dia: string
          tipo: string
          texto: string
          referencia?: string | null
          aplicacao: string
          criado_em?: string
        }
        Update: {
          creator_id?: string
          dia?: string
          tipo?: string
          texto?: string
          referencia?: string | null
          aplicacao?: string
          criado_em?: string
        }
        Relationships: []
      }
      agenda: {
        Row: {
          created_at: string
          creator_id: string
          deleted_at: string | null
          dia: string
          id: string
          is_teste: boolean
          itens: Json
          legado_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          creator_id: string
          deleted_at?: string | null
          dia: string
          id?: string
          is_teste?: boolean
          itens?: Json
          legado_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          creator_id?: string
          deleted_at?: string | null
          dia?: string
          id?: string
          is_teste?: boolean
          itens?: Json
          legado_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agenda_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "creators"
            referencedColumns: ["id"]
          },
        ]
      }
      amostra_entregas: {
        Row: { id: string; creator_id: string; produto_id: string; tipo: string; feito_em: string; criado_por: string | null; created_at: string; deleted_at: string | null; amostra_id: string | null }
        Insert: { id?: string; creator_id: string; produto_id: string; tipo: string; feito_em: string; criado_por?: string | null; created_at?: string; deleted_at?: string | null; amostra_id?: string | null }
        Update: { id?: string; creator_id?: string; produto_id?: string; tipo?: string; feito_em?: string; criado_por?: string | null; created_at?: string; deleted_at?: string | null; amostra_id?: string | null }
        Relationships: []
      }
      amostras: {
        Row: {
          created_at: string
          creator_id: string
          dados: Json
          deleted_at: string | null
          id: string
          is_teste: boolean
          legado_id: string | null
          produto_id: string
          status: string
          controle: string
          recebido_em: string | null
          prazo_dias: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          creator_id: string
          dados?: Json
          deleted_at?: string | null
          id?: string
          is_teste?: boolean
          legado_id?: string | null
          produto_id: string
          status: string
          controle?: string
          recebido_em?: string | null
          prazo_dias?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          creator_id?: string
          dados?: Json
          deleted_at?: string | null
          id?: string
          is_teste?: boolean
          legado_id?: string | null
          produto_id?: string
          status?: string
          controle?: string
          recebido_em?: string | null
          prazo_dias?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "amostras_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "creators"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "amostras_creator_id_produto_id_fkey"
            columns: ["creator_id", "produto_id"]
            isOneToOne: false
            referencedRelation: "produtos"
            referencedColumns: ["creator_id", "id"]
          },
        ]
      }
      brutos: {
        Row: {
          arquivo_apagado_em: string | null
          na_lixeira_em: string | null
          upload_id: string | null
          created_at: string
          creator_id: string
          deleted_at: string | null
          duracao_s: number | null
          id: string
          is_teste: boolean
          meta: Json
          nome: string | null
          ordem: number
          r2_key: string | null
          sessao_id: string
          status: string
          tamanho_bytes: number | null
          updated_at: string
        }
        Insert: {
          arquivo_apagado_em?: string | null
          na_lixeira_em?: string | null
          upload_id?: string | null
          created_at?: string
          creator_id: string
          deleted_at?: string | null
          duracao_s?: number | null
          id?: string
          is_teste?: boolean
          meta?: Json
          nome?: string | null
          ordem?: number
          r2_key?: string | null
          sessao_id: string
          status?: string
          tamanho_bytes?: number | null
          updated_at?: string
        }
        Update: {
          arquivo_apagado_em?: string | null
          na_lixeira_em?: string | null
          upload_id?: string | null
          created_at?: string
          creator_id?: string
          deleted_at?: string | null
          duracao_s?: number | null
          id?: string
          is_teste?: boolean
          meta?: Json
          nome?: string | null
          ordem?: number
          r2_key?: string | null
          sessao_id?: string
          status?: string
          tamanho_bytes?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "brutos_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "creators"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "brutos_creator_id_sessao_id_fkey"
            columns: ["creator_id", "sessao_id"]
            isOneToOne: false
            referencedRelation: "sessoes"
            referencedColumns: ["creator_id", "id"]
          },
        ]
      }
      creators: {
        Row: {
          aviso_espaco_em: string | null
          created_at: string
          deleted_at: string | null
          handle: string | null
          id: string
          is_teste: boolean
          nome: string
          updated_at: string
        }
        Insert: {
          aviso_espaco_em?: string | null
          created_at?: string
          deleted_at?: string | null
          handle?: string | null
          id?: string
          is_teste?: boolean
          nome: string
          updated_at?: string
        }
        Update: {
          aviso_espaco_em?: string | null
          created_at?: string
          deleted_at?: string | null
          handle?: string | null
          id?: string
          is_teste?: boolean
          nome?: string
          updated_at?: string
        }
        Relationships: []
      }
      dna_docs: {
        Row: {
          conteudo: string
          created_at: string
          creator_id: string
          deleted_at: string | null
          id: string
          is_teste: boolean
          tipo: string
          updated_at: string
          versao: number
        }
        Insert: {
          conteudo: string
          created_at?: string
          creator_id: string
          deleted_at?: string | null
          id?: string
          is_teste?: boolean
          tipo: string
          updated_at?: string
          versao: number
        }
        Update: {
          conteudo?: string
          created_at?: string
          creator_id?: string
          deleted_at?: string | null
          id?: string
          is_teste?: boolean
          tipo?: string
          updated_at?: string
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "dna_docs_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "creators"
            referencedColumns: ["id"]
          },
        ]
      }
      espaco_uso: {
        Row: { bytes: number; creator_id: string | null; id: number; medido_em: string }
        Insert: { bytes: number; creator_id?: string | null; id?: never; medido_em?: string }
        Update: { bytes?: number; creator_id?: string | null; id?: never; medido_em?: string }
        Relationships: []
      }
      eventos: {
        Row: {
          alvo_id: string | null
          alvo_tipo: string | null
          antes: Json | null
          creator_id: string
          criado_em: string
          depois: Json | null
          id: number
          is_teste: boolean
          legado_id: string | null
          motivo: string | null
          tipo: string
          user_id: string | null
        }
        Insert: {
          alvo_id?: string | null
          alvo_tipo?: string | null
          antes?: Json | null
          creator_id: string
          criado_em?: string
          depois?: Json | null
          id?: never
          is_teste?: boolean
          legado_id?: string | null
          motivo?: string | null
          tipo: string
          user_id?: string | null
        }
        Update: {
          alvo_id?: string | null
          alvo_tipo?: string | null
          antes?: Json | null
          creator_id?: string
          criado_em?: string
          depois?: Json | null
          id?: never
          is_teste?: boolean
          legado_id?: string | null
          motivo?: string | null
          tipo?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "eventos_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "creators"
            referencedColumns: ["id"]
          },
        ]
      }
      jobs: {
        Row: {
          rodada: number
          motivo: string | null
          created_at: string
          creator_id: string
          custo_ia_usd: number
          nivel: string
          deleted_at: string | null
          etapa: string | null
          id: string
          iniciado_em: string | null
          is_teste: boolean
          log: Json
          proxima_em: string | null
          progresso: Json | null
          retomadas: number
          sessao_id: string
          status: string
          tentativas: number
          terminado_em: string | null
          updated_at: string
          worker: string | null
        }
        Insert: {
          rodada?: number
          motivo?: string | null
          created_at?: string
          creator_id: string
          custo_ia_usd?: number
          nivel?: string
          deleted_at?: string | null
          etapa?: string | null
          id?: string
          iniciado_em?: string | null
          is_teste?: boolean
          log?: Json
          sessao_id: string
          status?: string
          tentativas?: number
          terminado_em?: string | null
          updated_at?: string
          worker?: string | null
        }
        Update: {
          rodada?: number
          motivo?: string | null
          created_at?: string
          creator_id?: string
          custo_ia_usd?: number
          nivel?: string
          deleted_at?: string | null
          etapa?: string | null
          id?: string
          iniciado_em?: string | null
          is_teste?: boolean
          log?: Json
          sessao_id?: string
          status?: string
          tentativas?: number
          terminado_em?: string | null
          updated_at?: string
          worker?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "jobs_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "creators"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "jobs_creator_id_sessao_id_fkey"
            columns: ["creator_id", "sessao_id"]
            isOneToOne: false
            referencedRelation: "sessoes"
            referencedColumns: ["creator_id", "id"]
          },
        ]
      }
      membros: {
        Row: {
          created_at: string
          creator_id: string
          papel: string
          user_id: string
        }
        Insert: {
          created_at?: string
          creator_id: string
          papel: string
          user_id: string
        }
        Update: {
          created_at?: string
          creator_id?: string
          papel?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "membros_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "creators"
            referencedColumns: ["id"]
          },
        ]
      }
      planejamento: {
        Row: { id: string; creator_id: string; produto_id: string; posicao: number; adicionado_em: string; sessao_id: string | null }
        Insert: { id?: string; creator_id: string; produto_id: string; posicao?: number; adicionado_em?: string; sessao_id?: string | null }
        Update: { id?: string; creator_id?: string; produto_id?: string; posicao?: number; adicionado_em?: string; sessao_id?: string | null }
        Relationships: []
      }
      produtos: {
        Row: {
          created_at: string
          creator_id: string
          curadoria_profunda: boolean
          dados: Json
          deleted_at: string | null
          id: string
          is_teste: boolean
          legado_id: string | null
          na_lixeira_em: string | null
          nicho: string | null
          nome: string
          slug: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          creator_id: string
          curadoria_profunda?: boolean
          dados?: Json
          deleted_at?: string | null
          id?: string
          is_teste?: boolean
          legado_id?: string | null
          nicho?: string | null
          nome: string
          slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          creator_id?: string
          curadoria_profunda?: boolean
          dados?: Json
          deleted_at?: string | null
          id?: string
          is_teste?: boolean
          legado_id?: string | null
          nicho?: string | null
          nome?: string
          slug?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "produtos_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "creators"
            referencedColumns: ["id"]
          },
        ]
      }
      referencias: {
        Row: {
          chave: string
          created_at: string
          creator_id: string | null
          dados: Json
          deleted_at: string | null
          id: string
          is_teste: boolean
          tipo: string
          updated_at: string
        }
        Insert: {
          chave: string
          created_at?: string
          creator_id?: string | null
          dados?: Json
          deleted_at?: string | null
          id?: string
          is_teste?: boolean
          tipo: string
          updated_at?: string
        }
        Update: {
          chave?: string
          created_at?: string
          creator_id?: string | null
          dados?: Json
          deleted_at?: string | null
          id?: string
          is_teste?: boolean
          tipo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "referencias_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "creators"
            referencedColumns: ["id"]
          },
        ]
      }
      roteiros: {
        Row: {
          conteudo: Json
          created_at: string
          creator_id: string
          deleted_at: string | null
          id: string
          is_teste: boolean
          legado_id: string | null
          origem: string | null
          produto_id: string | null
          updated_at: string
        }
        Insert: {
          conteudo?: Json
          created_at?: string
          creator_id: string
          deleted_at?: string | null
          id?: string
          is_teste?: boolean
          legado_id?: string | null
          origem?: string | null
          produto_id?: string | null
          updated_at?: string
        }
        Update: {
          conteudo?: Json
          created_at?: string
          creator_id?: string
          deleted_at?: string | null
          id?: string
          is_teste?: boolean
          legado_id?: string | null
          origem?: string | null
          produto_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "roteiros_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "creators"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "roteiros_creator_id_produto_id_fkey"
            columns: ["creator_id", "produto_id"]
            isOneToOne: false
            referencedRelation: "produtos"
            referencedColumns: ["creator_id", "id"]
          },
        ]
      }
      sessoes: {
        Row: {
          na_lixeira_em: string | null
          config: Json
          created_at: string
          creator_id: string
          deleted_at: string | null
          id: string
          is_teste: boolean
          legado_id: string | null
          produto_id: string | null
          roteiro: Json
          status: string
          tempos: Json
          tipo: string
          updated_at: string
        }
        Insert: {
          na_lixeira_em?: string | null
          config?: Json
          created_at?: string
          creator_id: string
          deleted_at?: string | null
          id?: string
          is_teste?: boolean
          legado_id?: string | null
          produto_id?: string | null
          roteiro?: Json
          status: string
          tempos?: Json
          tipo?: string
          updated_at?: string
        }
        Update: {
          na_lixeira_em?: string | null
          config?: Json
          created_at?: string
          creator_id?: string
          deleted_at?: string | null
          id?: string
          is_teste?: boolean
          legado_id?: string | null
          produto_id?: string | null
          roteiro?: Json
          status?: string
          tempos?: Json
          tipo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sessoes_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "creators"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sessoes_creator_id_produto_id_fkey"
            columns: ["creator_id", "produto_id"]
            isOneToOne: false
            referencedRelation: "produtos"
            referencedColumns: ["creator_id", "id"]
          },
        ]
      }
      testes_aparelho: {
        Row: {
          aparelho: string
          aparelho_id: string
          creator_id: string
          criado_em: string
          id: string
          resultado: Json
          user_id: string
        }
        Insert: {
          aparelho: string
          aparelho_id: string
          creator_id: string
          criado_em?: string
          id?: string
          resultado: Json
          user_id?: string
        }
        Update: {
          aparelho?: string
          aparelho_id?: string
          creator_id?: string
          criado_em?: string
          id?: string
          resultado?: Json
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "testes_aparelho_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "creators"
            referencedColumns: ["id"]
          },
        ]
      }
      trabalho: {
        Row: { id: number; creator_id: string; sessao_id: string; etapa: string; inicio: string; fim: string }
        Insert: { id?: never; creator_id: string; sessao_id: string; etapa: string; inicio: string; fim: string }
        Update: { id?: never; creator_id?: string; sessao_id?: string; etapa?: string; inicio?: string; fim?: string }
        Relationships: []
      }
      videos: {
        Row: {
          job_id: string | null
          arquivo_apagado_em: string | null
          na_lixeira_em: string | null
          postado_em: string | null
          arquivado: boolean
          baixado_em: string | null
          capa_r2_key: string | null
          created_at: string
          creator_id: string
          deleted_at: string | null
          duracao_s: number | null
          fala: string | null
          id: string
          is_teste: boolean
          legado_id: string | null
          motivo: string | null
          n: number | null
          nome: string | null
          r2_key: string | null
          sessao_id: string
          status: string
          tempo_revisao_ms: number
          textos: Json
          updated_at: string
        }
        Insert: {
          job_id?: string | null
          arquivo_apagado_em?: string | null
          na_lixeira_em?: string | null
          postado_em?: string | null
          arquivado?: boolean
          baixado_em?: string | null
          capa_r2_key?: string | null
          created_at?: string
          creator_id: string
          deleted_at?: string | null
          duracao_s?: number | null
          fala?: string | null
          id?: string
          is_teste?: boolean
          legado_id?: string | null
          motivo?: string | null
          n?: number | null
          nome?: string | null
          r2_key?: string | null
          sessao_id: string
          status?: string
          tempo_revisao_ms?: number
          textos?: Json
          updated_at?: string
        }
        Update: {
          job_id?: string | null
          arquivo_apagado_em?: string | null
          na_lixeira_em?: string | null
          postado_em?: string | null
          arquivado?: boolean
          baixado_em?: string | null
          capa_r2_key?: string | null
          created_at?: string
          creator_id?: string
          deleted_at?: string | null
          duracao_s?: number | null
          fala?: string | null
          id?: string
          is_teste?: boolean
          legado_id?: string | null
          motivo?: string | null
          n?: number | null
          nome?: string | null
          r2_key?: string | null
          sessao_id?: string
          status?: string
          tempo_revisao_ms?: number
          textos?: Json
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "videos_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "creators"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "videos_creator_id_sessao_id_fkey"
            columns: ["creator_id", "sessao_id"]
            isOneToOne: false
            referencedRelation: "sessoes"
            referencedColumns: ["creator_id", "id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      preparar_sessao: {
        Args: { p_compromisso: string | null; p_inicio_original: string | null; p_produto: string; p_tipo: string; p_config: Json; p_roteiro: Json; p_tempos: Json }
        Returns: string
      }
      salvar_sessao: {
        Args: { p_id: string; p_base: string; p_status: string; p_config: Json; p_roteiro: Json; p_tempos: Json; p_eventos: Json }
        Returns: Json
      }
      mandar_para_edicao: {
        Args: { p_sessao: string; p_nivel?: string }
        Returns: string
      }
      revisar_video: {
        Args: { p_video: string; p_status: string; p_motivo: string | null; p_tempo_ms: number }
        Returns: undefined
      }
      textos_video: {
        Args: { p_video: string; p_campo: string; p_slot: Json; p_evento: Json | null }
        Returns: undefined
      }
      postar_videos: {
        Args: { p_videos: string[]; p_em: string | null }
        Returns: number
      }
      reeditar_sessao: {
        Args: { p_sessao: string; p_motivo: string; p_nivel?: string | null }
        Returns: string
      }
      custo_ia_do_mes: {
        Args: { p_creator: string }
        Returns: number
      }
      resumo_sessoes: {
        Args: { p_creator: string }
        Returns: {
          id: string
          produto_id: string | null
          status: string
          criada_em: string
          teste: boolean
          na_lixeira: boolean
          tipo: string
          andando: boolean
          total: number
          pendentes: number
          aprovados: number
          postados: number
          ganchos: number
          ganchos_feitos: number
        }[]
      }
      liberar_video: {
        Args: { p_video: string }
        Returns: undefined
      }
      descartar_video: {
        Args: { p_video: string; p_motivo: string | null }
        Returns: undefined
      }
      tentar_de_novo: {
        Args: { p_job: string }
        Returns: undefined
      }
      iniciar_revisao: {
        Args: { p_sessao: string }
        Returns: undefined
      }
      concluir_revisao: {
        Args: { p_sessao: string }
        Returns: undefined
      }
      brutos_liberaveis: {
        Args: { p_creator: string }
        Returns: { id: string; sessao_id: string; produto: string; nome: string; tamanho: number; criado_em: string }[]
      }
      worker_vivo: {
        Args: Record<PropertyKey, never>
        Returns: string | null
      }
      avisos_job_pendentes: {
        Args: Record<PropertyKey, never>
        Returns: { job_id: string; tipo: string; sessao_id: string; creator_id: string; produto: string; n_videos: number; motivo: string | null; destinatarios: string[] }[]
      }
      marcar_aviso_job: {
        Args: { p_job: string }
        Returns: boolean
      }
      excluir_produto: { Args: { p_produto: string }; Returns: string }
      excluir_sessao: { Args: { p_sessao: string }; Returns: string }
      restaurar: { Args: { p_tipo: string; p_id: string }; Returns: boolean }
      lixeira: { Args: { p_creator: string }; Returns: { tipo: string; id: string; nome: string; excluido_em: string }[] }
      ordenar_planejamento_itens: { Args: { p_creator: string; p_itens: string[] }; Returns: undefined }
      tirar_item_planejamento: { Args: { p_creator: string; p_item: string }; Returns: boolean }
      nova_amostra: { Args: { p_produto: string; p_controle: string; p_recebido?: string | null }; Returns: string }
      mudar_amostra: { Args: { p_amostra: string; p_controle: string; p_recebido?: string | null }; Returns: undefined }
      remover_amostra: { Args: { p_amostra: string }; Returns: undefined }
      voltar_item_planejamento: { Args: { p_creator: string; p_item: string; p_produto: string; p_sessao: string | null }; Returns: undefined }
      bater_ponto: { Args: { p_sessao: string; p_etapa: string }; Returns: boolean }
      definir_amostra: {
        Args: { p_produto: string; p_controle: string; p_recebido?: string | null }
        Returns: undefined
      }
      avisos_amostra_pendentes: {
        Args: { p_agora?: string }
        Returns: { amostra_id: string; produto_id: string; produto: string; marco: number; vence_em: string; destinatarios: string[] }[]
      }
      marcar_aviso_amostra: {
        Args: { p_amostra: string; p_marco: number }
        Returns: boolean
      }
      pausa_revisao: {
        Args: { p_sessao: string; p_pausar: boolean }
        Returns: undefined
      }
      donas_com_liberaveis: {
        Args: Record<PropertyKey, never>
        Returns: { creator_id: string; user_id: string; aviso_espaco_em: string | null; bytes: number }[]
      }
      liberar_brutos: {
        Args: { p_ids: string[] }
        Returns: number
      }
      marcar_editado: {
        Args: { p_job: string }
        Returns: undefined
      }
      registrar_pedido_ia: {
        Args: { p_creator: string; p_tipo: string }
        Returns: boolean
      }
      arquivos_para_apagar: {
        Args: { p_antes: string }
        Returns: { chaves: string[]; id: string; tabela: string }[]
      }
      deslocar_ocorrencias: {
        Args: { p_compromisso: string; p_segundos: number }
        Returns: undefined
      }
      inscrever_push: {
        Args: { p_aparelho: string | null; p_auth: string; p_endpoint: string; p_p256dh: string }
        Returns: undefined
      }
      dono_do_feed: {
        Args: { p_token: string }
        Returns: { creator_id: string; user_id: string }[]
      }
      registrar_aviso: {
        Args: { p_compromisso: string; p_inicio: string }
        Returns: boolean
      }
      token_feed: {
        Args: { p_creator: string; p_user: string }
        Returns: string | null
      }
      trocar_token_feed: {
        Args: { p_creator: string; p_user: string }
        Returns: string
      }
      marcar_arquivo_apagado: {
        Args: { p_id: string; p_tabela: string }
        Returns: undefined
      }
      registrar_tentativa_login: {
        Args: { p_chave: string; p_janela_segundos: number; p_limite: number }
        Returns: boolean
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const

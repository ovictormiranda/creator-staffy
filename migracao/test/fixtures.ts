// Fontes sintéticas no mesmo formato das reais (nada da Vanessa no git).
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fazerBackup } from "../src/backup.ts";

const SCHEMA_SQLITE = `
CREATE TABLE produtos(pid TEXT PRIMARY KEY, nome TEXT, apelido TEXT, nicho TEXT, status TEXT, preco TEXT, obs TEXT);
CREATE TABLE videos(id TEXT PRIMARY KEY, pid TEXT, criado_em TEXT, duracao_s REAL, legenda TEXT, hashtags TEXT,
  views INT, curtidas INT, comentarios INT, compart INT, salvos INT, transcricao TEXT, gancho TEXT, cta TEXT,
  tipo_gancho TEXT, formato TEXT, falado INT, coletado_em TEXT, fonte TEXT);
CREATE TABLE gmv(video_id TEXT, titulo TEXT, periodo_ini TEXT, periodo_fim TEXT, gmv REAL, itens INT, views_app INT, fonte TEXT, PRIMARY KEY(video_id,titulo,periodo_ini,periodo_fim));
CREATE TABLE comentarios(cid TEXT PRIMARY KEY, video_id TEXT, autor_hash TEXT, texto TEXT, curtidas INT, criado_em TEXT,
  n_respostas INT, ela_respondeu INT, tema TEXT, pergunta INT, usado_em TEXT, coletado_em TEXT);
CREATE TABLE respostas_roteiro(id INTEGER PRIMARY KEY AUTOINCREMENT, cid TEXT, pid TEXT, tipo TEXT, fala TEXT, criado_em TEXT, status TEXT);
CREATE TABLE agenda(dia INT, ordem INT, pid TEXT, produto TEXT, video_ref TEXT, categoria TEXT, obs TEXT);
`;

const versao = (texto: string) => ({ hist: [{ origem: "roteiro", texto }], i: 0 });
const textos = (t: string) => ({ hist: [t], i: 0, alts: [`${t} alt`] });

export function nuvemFixture() {
  const doc = (data: Record<string, unknown>) => ({ id: data.id, data });
  return {
    formato: "creatoros-backup-nuvem/1",
    total_documentos: 11,
    colecoes: {
      sessoes: [
        doc({
          id: "s1", produto_id: "blusa-feminina", produto_nome: "Blusa feminina", status: "validado",
          criado_em: 1795485472800, atualizado_em: 1795576027684, prep_ini: 1795485472800, prep_fim: 1795485882719,
          ganchos: [versao("Gancho 'aspas' e $$ cifrão")], ctas: [versao("CTA")], modulos: [{ texto: "M1", orig: "M1", obrig: false }],
          mod_sel: [0], feitos: { c1: true }, modo: "normal", nvid: 30,
          edicoes: [
            { acao: "trocar", kind: "ganchos", slot: 0, antes: "A", depois: "B", ts: 1795485644659 },
            { acao: "ia", kind: "ganchos", slot: 0, antes: "B", depois: "C 😍\nlinha", ts: 1795485682737 },
          ],
        }),
        doc({
          id: "s2", produto_id: "999", produto_nome: "Produto dela", status: "preparando",
          criado_em: 1795486216589, atualizado_em: 1795576028593, ganchos: [], ctas: [], modulos: [], edicoes: [],
        }),
      ],
      posts: [
        doc({
          id: "s1_01", sessao: "s1", n: 1, nome: "G1", fala: "fala 1", duracao_s: 30.6, arquivo: "blusa-01",
          video: { id: "v1", url: "/_blob/aaa" }, headline: textos("H1"), legenda: textos("L1"), hashtags: textos("#a"),
          status: "aprovado", tempo_ms: 286670, criado_em: 1795577400000, atualizado_em: 1795744560223,
          edicoes: [
            { campo: "headline", antes: "H0", depois: "H1", ts: 1795700000000 },
            { campo: "legenda", antes: "L0", depois: "L1", ts: 1795700001000 },
          ],
        }),
        doc({ id: "s1_02", sessao: "s1", n: 2, nome: "G2", fala: "fala 2", duracao_s: 12, arquivo: "blusa-02", video: { id: "v2", url: "/_blob/bbb" }, headline: textos("H2"), legenda: textos("L2"), hashtags: textos("#b"), status: "pendente", tempo_ms: 0, criado_em: 1795577400000, edicoes: [] }),
        doc({ id: "s2_01", sessao: "s2", n: 1, nome: "G3", fala: "fala 3", duracao_s: 20, arquivo: "x-01", video: { id: "v3", url: "/_blob/ccc" }, headline: textos("H3"), legenda: textos("L3"), hashtags: textos("#c"), status: "aprovado", tempo_ms: 5, criado_em: 1795577400000, edicoes: [] }),
      ],
      producao: [doc({ id: "s1", sessao: "s1", status: "pronto", n_videos: 2, arquivado: true, videos: { "blusa-01": "/_blob/aaa" }, capas: {} })],
      roteiros: [doc({ id: "999", nome: "Produto dela", nicho: "Moda", origem: "ia", ganchos: [versao("G dela")], ctas: [], modulos: [], criado_em: 1795400000000, atualizado_em: 1795400000000 })],
      agenda: [doc({ id: "d_2026-11-24", dia: "2026-11-24", itens: [{ id: "i1", pid: "blusa-feminina" }], atualizado_em: 1795549324815 })],
      amostras: [
        doc({ id: "blusa-feminina", status: "tenho", feitos: 1, titulo: "Blusa feminina", atualizado_em: 1795487671356 }),
        doc({ id: "111", status: "tenho", feitos: 0, titulo: "Calça do TikTok", atualizado_em: 1795487671356 }),
      ],
    },
  };
}

export function curadoriaFixture() {
  return {
    produtos: [
      { id: "blusa-feminina", nome: "Blusa feminina", nicho: "Moda", ganchos: [{ texto: "G curado" }], curadoria: true },
      { id: "vestido", nome: "Vestido", nicho: "Moda", ganchos: [], curadoria: false },
      { id: "999", nome: "Produto dela (curado)", nicho: "Moda", ganchos: [{ texto: "perde para a nuvem" }] },
    ],
    videos: [{ o: "@a", c: "Moda", n: 1 }, { o: "@b", c: "Moda", n: 2 }],
    catalogo: [{ id: "c1", t: "Catálogo 1" }],
    creators: [{ h: "@a", nome: "A" }],
    insights: { aprendizados: [], gerais: [] },
    templates: [{ tipo: "Prova", texto: "T1" }],
    ctax: ["CTA 1", "CTA 2"],
    modulos_base: { Moda: ["m"] },
    curtos_base: { Moda: ["c"] },
    formatos: { tryon: { nome: "Try-on" } },
    exemplos: { Moda: ["e"] },
  };
}

/** Monta uma pasta "creatoros" sintética e devolve o backup feito dela. */
export async function backupFixture(opcoes: { perfil?: string; semPost?: string } = {}) {
  const raiz = mkdtempSync(join(tmpdir(), "mig-fix-"));
  const creatoros = join(raiz, "creatoros");
  const perfis = join(creatoros, "perfis", "creator-principal");
  mkdirSync(join(perfis, "desempenho"), { recursive: true });
  mkdirSync(join(creatoros, "dados"), { recursive: true });
  const html = `<html><body><script type="application/json" id="cos-data">${JSON.stringify(curadoriaFixture())}</script><script>const DATA = JSON.parse(document.getElementById('cos-data').textContent);</script></body></html>`;
  writeFileSync(join(creatoros, "CreatorOS Estúdio.html"), html);
  writeFileSync(join(perfis, "perfil.md"), opcoes.perfil ?? "# Perfil\nTom leve.");
  writeFileSync(join(perfis, "caderno-de-aprendizados.md"), "# Caderno\n- aprende");
  writeFileSync(join(perfis, "desempenho", "analise_nov.md"), "# Análise");
  writeFileSync(join(perfis, "desempenho", "gmv.tsv"), "video\tgmv\n1\t10");

  const db = new DatabaseSync(join(creatoros, "dados", "creatoros.db"));
  db.exec(SCHEMA_SQLITE);
  db.exec(`INSERT INTO produtos VALUES ('111','Calça','calça','Moda',NULL,'R$ 50',NULL), ('222','Bolsa',NULL,'Moda',NULL,NULL,NULL);
    INSERT INTO videos (id,pid,criado_em,duracao_s,legenda,views,falado,fonte) VALUES
      ('7001','111','2026-11-02 10:00:00',30,'leg ''1''',100,1,'tiktok'), ('7002',NULL,'2026-11-03',15,'leg 2',50,0,'tiktok');
    INSERT INTO gmv VALUES ('7001','Calça','2026-11-01','2026-11-24',123.45,3,900,'painel');
    INSERT INTO comentarios VALUES ('c1','7001','hash1','Qual o tamanho?',2,'2026-11-04 09:00:00',1,1,'tamanho',1,NULL,'2026-11-25'),
      ('c2','7001','hash2','Amei',0,'2026-11-04',0,0,'elogio',0,NULL,'2026-11-25');
    INSERT INTO respostas_roteiro (cid,pid,tipo,fala,criado_em,status) VALUES ('c1','111','resposta','Uso o P','2026-11-05','usada');
    INSERT INTO agenda VALUES (1,1,'111','Calça',NULL,'Moda',NULL), (1,2,'222','Bolsa',NULL,'Moda','obs');`);
  db.close();

  const nuvem = nuvemFixture();
  if (opcoes.semPost) {
    nuvem.colecoes.posts = nuvem.colecoes.posts.filter((p) => p.id !== opcoes.semPost);
  }
  const arquivoNuvem = join(raiz, "nuvem.json");
  writeFileSync(arquivoNuvem, JSON.stringify(nuvem));
  return fazerBackup({ creatoros, backupNuvem: arquivoNuvem }, join(raiz, "dados"), new Date());
}

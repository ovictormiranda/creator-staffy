// Cópia literal das funções do protótipo (creatoros/produto/app/app.js), só para os testes "dourados":
// as regras portadas para TypeScript precisam dar exatamente o mesmo resultado. Não editar à mão;
// gerado a partir das linhas indicadas. save/render/toast/now/uid viram stubs.
/* eslint-disable */
module.exports = function prototipo(ctx) {
  const P = ctx.P || {},
    DATA = ctx.DATA || {};
  const toasts = [];
  const save = () => {},
    render = () => {},
    toast = (t) => toasts.push(t);
  const now = () => (ctx.relogio ? ctx.relogio() : ctx.agora || 0);
  const scrollTo = () => {};
  let seq = 0;
  const uid = () => "s" + seq++;
  // app.js:10-12
  const NG = 15,
    NM = 8,
    NM_MAX = 15,
    NC = 4;
  const CORPO = {
    12: {
      n: "1 a 2 módulos",
      min: 1,
      max: 2,
      mb: 15,
      dur: "20–30 s",
      vmax: 60,
      mods: 4,
    },
    23: {
      n: "2 a 3 módulos",
      min: 2,
      max: 3,
      mb: 20,
      dur: "28–38 s",
      vmax: 44,
      mods: 5,
    },
    34: {
      n: "3 a 4 módulos",
      min: 3,
      max: 4,
      mb: 26,
      dur: "35–50 s",
      vmax: 34,
      mods: 6,
    },
  };
  const corpoDe = (s) => CORPO[s.corpo || "12"];
  const nvidDe = (s) =>
    s.nvid || ((s.ganchos || []).length + (s.gextra || []).length) * 2;
  const ngDe = (s) => Math.ceil(nvidDe(s) / 2);
  // app.js:79-84
  function novaSessaoUnica(pid, fk, ag) {
    const p = P[pid],
      f = (p.formatos || []).find((x) => x.k === fk),
      F = DATA.formatos[fk];
    const s = {
      id: uid(),
      tipo: "unico",
      formato: fk,
      formato_nome: F.nome,
      produto_id: pid,
      produto_nome: (p.apelido || p.nome) + " · " + F.nome,
      agenda: ag || null,
      status: "preparando",
      criado_em: now(),
      prep_ini: now(),
      prep_fim: null,
      rec_ini: null,
      rec_fim: null,
      bruto_min: null,
      val_ini: null,
      val_fim: null,
      videos_aprovados: null,
      beats: f.roteiro.map((b) => ({ ...b, orig: b.o_que })),
      ganchos: [],
      ctas: [],
      modulos: [],
      mod_sel: [],
      feitos: {},
      edicoes: [],
      cen_req: false,
      cen: 1,
      modo: "mesmo",
    };
    save(s, true);
    return s;
  }
  // app.js:85-99
  function novaSessao(pid, ag) {
    const p = P[pid];
    const gs = p.ganchos.slice(0, NG).map((g) => ({ hist: [{ ...g }], i: 0 }));
    const cs = p.ctas
      .slice(0, NC)
      .map((t) => ({ hist: [{ texto: t, origem: "roteiro" }], i: 0 }));
    const mods = p.modulos.map((m, i) => ({
      texto: m.texto,
      obrig: !!m.obrig,
      orig: m.texto,
    }));
    const ob = mods.findIndex((m) => m.obrig);
    const sel = [];
    for (let i = 0; i < mods.length && sel.length < NM - (ob >= 0 ? 1 : 0); i++)
      if (i !== ob) sel.push(i);
    if (ob >= 0) sel.push(ob);
    const s = {
      id: uid(),
      produto_id: pid,
      produto_nome: p.apelido || p.nome,
      agenda: ag || null,
      status: "preparando",
      criado_em: now(),
      prep_ini: now(),
      prep_fim: null,
      rec_ini: null,
      rec_fim: null,
      bruto_min: null,
      val_ini: null,
      val_fim: null,
      videos_aprovados: null,
      ganchos: gs,
      ctas: cs,
      modulos: mods,
      mod_sel: sel,
      feitos: {},
      edicoes: [],
      cen_req: true,
      cen: null,
      modo: null,
      corpo: "12",
      nvid: 30,
    };
    save(s, true);
    return s;
  }
  const curItem = (slot) => slot.hist[slot.i];
  function usados(s, kind) {
    const set = new Set();
    for (const sl of s[kind]) for (const it of sl.hist) set.add(it.texto);
    return set;
  }
  function pool(s, kind) {
    const p = P[s.produto_id];
    if (kind === "ganchos")
      return [
        ...p.ganchos.map((g) => ({ ...g })),
        ...p.ganchos_alt.map((g) => ({ ...g })),
      ];
    return [...p.ctas, ...p.ctas_alt].map((t) => ({
      texto: t,
      origem: "banco",
    }));
  }
  function logEd(s, o) {
    s.edicoes.push({ ts: now(), ...o });
  }

  // app.js:113-119
  function trocar(s, kind, k) {
    const sl = s[kind][k];
    if (sl.i < sl.hist.length - 1) {
      sl.i++;
      save(s);
      render();
      return;
    }
    const u = usados(s, kind);
    const nx = pool(s, kind).find((it) => !u.has(it.texto));
    if (!nx) {
      toast("Acabaram as opções do banco. Use ✨ Gerar com IA.");
      return;
    }
    sl.hist.push(nx);
    sl.i = sl.hist.length - 1;
    logEd(s, {
      acao: "trocar",
      kind,
      slot: k,
      antes: sl.hist[sl.i - 1].texto,
      depois: nx.texto,
    });
    save(s);
    render();
  }
  function anterior(s, kind, k) {
    const sl = s[kind][k];
    if (sl.i > 0) {
      sl.i--;
      save(s);
      render();
    }
  }
  // app.js:133-133
  function toggleMod(s, i) {
    const m = s.modulos[i];
    if (m.obrig) return;
    const at = s.mod_sel.indexOf(i);
    if (at >= 0) s.mod_sel.splice(at, 1);
    else {
      if (s.mod_sel.length >= NM_MAX) {
        toast("Máximo de " + NM_MAX + " módulos. Tira um antes.");
        return;
      }
      s.mod_sel.push(i);
    }
    save(s);
    render();
  }
  // app.js:163-170
  function mHist(m) {
    if (!m.hist) {
      m.hist = [{ texto: m.texto, origem: m.origem || "roteiro" }];
      m.i = 0;
    }
    return m;
  }
  function mSet(m, i) {
    m.i = i;
    m.texto = m.hist[i].texto;
  }
  function mPool(s) {
    const p = P[s.produto_id];
    const base = (DATA.modulos_base[p.nicho] || []).filter(
      (t) => !/obrigatório/i.test(t),
    );
    return [...p.modulos.filter((m) => !m.obrig).map((m) => m.texto), ...base];
  }
  function mTrocar(s, i) {
    const m = mHist(s.modulos[i]);
    if (m.i < m.hist.length - 1) {
      mSet(m, m.i + 1);
      save(s);
      render();
      return;
    }
    const usados = new Set(
      s.modulos.flatMap((x) =>
        x.hist ? x.hist.map((h) => h.texto) : [x.texto],
      ),
    );
    const nx = mPool(s).find((t) => !usados.has(t));
    if (!nx) {
      toast("Sem mais opções prontas. Use ✨ IA ou edite.");
      return;
    }
    m.hist.push({ texto: nx, origem: "banco" });
    const antes = m.texto;
    mSet(m, m.hist.length - 1);
    logEd(s, { acao: "trocar", kind: "modulos", slot: i, antes, depois: nx });
    save(s);
    render();
  }
  function mAnterior(s, i) {
    const m = mHist(s.modulos[i]);
    if (m.i > 0) {
      mSet(m, m.i - 1);
      save(s);
      render();
    }
  }
  // app.js:177-216
  function planoAntigo(s) {
    const g = s.ganchos.map((sl, i) => ({
      k: "g" + i,
      n: "G" + (i + 1),
      it: curItem(sl),
    }));
    const ob = s.mod_sel
      .filter((i) => s.modulos[i].obrig)
      .map((i) => ({ k: "m" + i, n: "Tamanhos", it: s.modulos[i] }));
    const ms = s.mod_sel
      .filter((i) => !s.modulos[i].obrig)
      .map((i, j) => ({ k: "m" + i, n: "M" + (j + 1), it: s.modulos[i] }));
    const c = s.ctas.map((sl, i) => ({
      k: "c" + i,
      n: "CTA" + (i + 1),
      it: curItem(sl),
    }));
    const cu = []; /* curtos sem fala fora do escopo (27/11) */
    const tam = ob.length ? ob : [];
    const a1 = Math.ceil(ms.length / 3),
      a2 = a1 + Math.ceil((ms.length - a1) / 2);
    return [
      {
        nome: "Canto A",
        g: g.slice(0, 5),
        m: [...ms.slice(0, a1), ...tam],
        c: c.slice(0, 2),
        u: cu.slice(0, 2),
      },
      {
        nome: "Canto B",
        g: g.slice(5, 10),
        m: [...ms.slice(a1, a2), ...tam.map((x) => ({ ...x, k: x.k + "b" }))],
        c: c.slice(2, 3),
        u: cu.slice(2, 4),
      },
      {
        nome: "Canto C",
        g: g.slice(10, 15),
        m: [...ms.slice(a2), ...tam.map((x) => ({ ...x, k: x.k + "c" }))],
        c: c.slice(3, 4),
        u: cu.slice(4),
      },
    ];
  }
  const MODOS = {
    aleatorio: ["Aleatório", "cada corte pode trocar de cenário"],
    troca: ["1 troca", "gancho num cenário; corpo e CTA juntos em outro"],
    mesmo: ["Mesmo cenário", "o vídeo inteiro num cenário só"],
    misturar: ["Misturar", "um pouco de cada modo"],
  };
  function gExtras(s) {
    return (s.gextra || []).map((x, i) => ({
      k: "x" + i,
      n: "G+" + (i + 1),
      it: x,
    }));
  }
  function plano(s) {
    if (s.tipo === "unico")
      return [
        {
          nome: s.formato_nome,
          g: [],
          m: [],
          c: [],
          u: [],
          cenas: s.beats.map((b, i) => ({
            k: "b" + i,
            n: i + 1 + ". " + b.cena,
            it: { texto: b.o_que, acao: b.seg ? "~" + b.seg + " s" : "" },
          })),
        },
      ];
    if (!s.cen) {
      const pa = planoAntigo(s);
      pa[0].g = [...pa[0].g, ...gExtras(s)];
      return pa;
    }
    const N = s.cen;
    const g = s.ganchos.map((sl, i) => ({
      k: "g" + i,
      n: "G" + (i + 1),
      it: curItem(sl),
    }));
    const tam = s.mod_sel
      .filter((i) => s.modulos[i].obrig)
      .map((i) => ({ k: "m" + i, n: "Tamanhos", it: s.modulos[i] }));
    const ms = s.mod_sel
      .filter((i) => !s.modulos[i].obrig)
      .map((i, j) => ({ k: "m" + i, n: "M" + (j + 1), it: s.modulos[i] }));
    const c = s.ctas.map((sl, i) => ({
      k: "c" + i,
      n: "CTA" + (i + 1),
      it: curItem(sl),
    }));
    const cu = []; /* curtos sem fala fora do escopo (27/11) */
    // plano flexível: ganchos divididos; corpo + CTAs gravados em TODOS os cenários (libera os 3 modos de montagem)
    const kM =
      N <= 2
        ? ms.length
        : Math.min(
            ms.length,
            Math.max(corpoDe(s).mods, Math.ceil((ms.length * 2) / N)),
          );
    const kC = N <= 2 ? c.length : Math.min(c.length, 2);
    const out = [];
    let gi = 0;
    for (let j = 0; j < N; j++) {
      const ng = Math.floor(g.length / N) + (j < g.length % N ? 1 : 0);
      const suf = j ? "@" + j : "";
      const tag = (x) => ({ ...x, k: x.k + suf });
      const mj = [];
      for (let t = 0; t < kM; t++)
        mj.push(ms[(j * Math.ceil(ms.length / N) + t) % ms.length]);
      const cj = [];
      for (let t = 0; t < kC; t++) cj.push(c[(j * kC + t) % c.length]);
      out.push({
        nome: "Cenário " + (j + 1),
        fala: "CENÁRIO " + (j + 1),
        g: [...g.slice(gi, gi + ng), ...(j === 0 ? gExtras(s) : [])],
        m: [...mj.filter(Boolean), ...tam].map(tag),
        c: cj.map(tag),
        u: cu.filter((_, i) => i % N === j),
      });
      gi += ng;
    }
    return out;
  }
  const nTakes = (s) =>
    plano(s).reduce((a, c) => a + c.g.length + c.m.length + c.c.length, 0);
  // app.js:262-262
  function ajustaG(s) {
    const alvo = Math.max(1, ngDe(s) - (s.gextra || []).length);
    while (s.ganchos.length > alvo) s.ganchos.pop();
    if (s.ganchos.length < alvo) {
      const us = usados(s, "ganchos");
      for (const g of pool(s, "ganchos")) {
        if (s.ganchos.length >= alvo) break;
        if (us.has(g.texto)) continue;
        us.add(g.texto);
        s.ganchos.push({ hist: [{ ...g }], i: 0 });
      }
    }
    if (s.ganchos.length < alvo) {
      while (s.ganchos.length < alvo)
        s.ganchos.push({
          hist: [
            {
              tipo: "Novo",
              texto: "[escreva o gancho]",
              headline: "",
              acao: "",
              origem: "escrito",
            },
          ],
          i: 0,
        });
      toast(
        "Acabaram os ganchos prontos: escreva ou use ✨ IA nos que ficaram em branco.",
      );
    }
  }
  // app.js:25-26
  const ET = {
    prep: ["prep_ini", "prep_fim"],
    rec: ["rec_ini", "rec_fim"],
    val: ["val_ini", "val_fim"],
  };
  function etMs(s, e) {
    const [a, b] = ET[e];
    if (!s || !s[a]) return null;
    const fim = s[b] || now();
    let t = fim - s[a];
    for (const [p0, p1] of (s.pausas && s.pausas[e]) || [])
      t -= Math.max(0, Math.min(p1 || fim, fim) - p0);
    return Math.max(0, t);
  }
  // app.js:141
  function finalizarPrep(s) {
    if (s.tipo === "unico") {
      s.prep_fim = now();
      s.status = "pronto";
      save(s, true);
      render();
      scrollTo(0, 0);
      return;
    }
    {
      const C = corpoDe(s),
        nms = s.mod_sel.filter((i) => !s.modulos[i].obrig).length;
      if (nms < C.mods) {
        toast(
          "Com " +
            C.n +
            ", escolha pelo menos " +
            C.mods +
            " módulos de corpo (além do tamanho). Agora: " +
            nms +
            ".",
        );
        return;
      }
    }
    if (s.cen_req && !s.cen) {
      toast("Escolha quantos cenários você vai gravar.");
      return;
    }
    if (s.mod_sel.length < NM) {
      toast(
        "Escolhe pelo menos " + NM + " módulos (tem " + s.mod_sel.length + ").",
      );
      return;
    }
    if (s.mod_sel.length > NM_MAX) {
      toast("Máximo de " + NM_MAX + " módulos.");
      return;
    }
    s.prep_fim = now();
    s.status = "pronto";
    save(s, true);
    render();
    scrollTo(0, 0);
  }
  // app.js:142-151
  function iniciarGravacao(s) {
    if (s.rec_ini && s.rec_fim) {
      s.pausas = s.pausas || {};
      (s.pausas.rec = s.pausas.rec || []).push([s.rec_fim, now()]);
      s.rec_fim = null;
    } // voltou da preparação: a gravação continua de onde parou
    else s.rec_ini = now();
    s.status = "gravando";
    save(s, true);
    render();
    scrollTo(0, 0);
  }
  function voltarPrep(s) {
    // volta pra preparação; o tempo fora dela não conta (vira pausa)
    s.pausas = s.pausas || {};
    if (s.status === "gravando") {
      const l = s.pausas.rec || [];
      if (l.length && !l[l.length - 1][1]) l[l.length - 1][1] = now();
      s.rec_fim = now();
    }
    if (s.prep_fim) {
      (s.pausas.prep = s.pausas.prep || []).push([s.prep_fim, now()]);
    }
    s.prep_fim = null;
    s.status = "preparando";
    save(s, true);
    render();
    scrollTo(0, 0);
  }
  function voltarGravacaoDoBruto(s) {
    s.pausas = s.pausas || {};
    if (s.rec_fim) (s.pausas.rec = s.pausas.rec || []).push([s.rec_fim, now()]);
    s.rec_fim = null;
    s.status = "gravando";
    save(s, true);
    render();
  }
  return {
    finalizarPrep,
    ET,
    etMs,
    iniciarGravacao,
    voltarPrep,
    voltarGravacaoDoBruto,
    NG,
    NM,
    NM_MAX,
    NC,
    CORPO,
    MODOS,
    corpoDe,
    nvidDe,
    ngDe,
    curItem,
    planoAntigo,
    plano,
    nTakes,
    gExtras,
    novaSessao,
    novaSessaoUnica,
    usados,
    pool,
    trocar,
    anterior,
    toggleMod,
    mHist,
    mSet,
    mPool,
    mTrocar,
    mAnterior,
    ajustaG,
    toasts,
  };
};

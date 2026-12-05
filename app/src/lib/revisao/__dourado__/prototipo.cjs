// Cópia literal das funções de revisão do protótipo (creatoros/produto/app/app.js), só para os testes
// "dourados". Não editar à mão; gerado a partir das linhas indicadas. save/render/toast/now viram stubs.
/* eslint-disable */
module.exports = function prototipo(ctx) {
  const PROD = ctx.PROD || {},
    POSTS = ctx.POSTS || [];
  const toasts = [];
  const savePost = () => {},
    save = () => {},
    render = () => {},
    toast = (t) => toasts.push(t);
  const now = () => 0;
  let editing = null;
  const postsDe = () => POSTS;
  const trocarAtivo = () => {};
  // app.js:497-499
  function fTrocar(p, c) {
    const f = p[c];
    if (f.i < f.hist.length - 1) {
      f.i++;
      savePost(p);
      render();
      return;
    }
    const pool =
      f.alts && f.alts.length
        ? f.alts
        : ((PROD[p.sessao] || {}).pool || {})[c] || [];
    const nx = pool.find((x) => !f.hist.includes(x));
    if (!nx) {
      toast("Sem mais opções prontas. Use ✨ IA ou edite.");
      return;
    }
    f.hist.push(nx);
    f.i = f.hist.length - 1;
    p.edicoes.push({
      ts: now(),
      campo: c,
      acao: "trocar",
      antes: f.hist[f.i - 1],
      depois: nx,
    });
    savePost(p);
    render();
  }
  function fAnterior(p, c) {
    const f = p[c];
    if (f.i > 0) {
      f.i--;
      savePost(p);
      render();
    }
  }
  function fSalvar(p, c, v) {
    const f = p[c],
      old = f.hist[f.i];
    editing = null;
    if (v && v !== old) {
      f.hist = f.hist.slice(0, f.i + 1);
      f.hist.push(v);
      f.i = f.hist.length - 1;
      p.edicoes.push({
        ts: now(),
        campo: c,
        acao: "editar",
        antes: old,
        depois: v,
      });
      savePost(p, true);
    }
    render();
  }
  // app.js:580
  function irProx(s, idx) {
    const ps = postsDe(s.id),
      nx = ps.find(
        (x, i) =>
          i > idx && x.status !== "aprovado" && x.status !== "reprovado",
      );
    if (nx) {
      s.post_atual = nx.id;
      trocarAtivo(s, nx.id);
      save(s);
    }
  }
  return { fTrocar, fAnterior, fSalvar, irProx, toasts };
};

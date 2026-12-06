// 17: varredura de UX — roda dentro de uma tela do app (navegador, logado) e acusa o que é mecânico:
// texto que vaza do contêiner, rolagem horizontal da página, toque < 44 px (abaixo de 1200 px), imagem sem alt,
// botão/link sem nome. Uso no navegador: cole medirPagina e chame medirPagina().

const TOQUE = 44;
const TOLERANCIA = 1;
const DESKTOP = 1200;

/** Regras sobre medidas já coletadas (pura, testável). */
export function classificar(medidas, larguraTela) {
  const out = [];
  for (const m of medidas) {
    if (m.oculto) continue;
    const vaza = (m.scrollWidth ?? 0) > (m.clientWidth ?? 0) + TOLERANCIA;
    if (m.tipo === "pagina") {
      if (vaza) out.push({ regra: "rola", seletor: m.seletor, detalhe: `${m.scrollWidth} > ${m.clientWidth}` });
      continue;
    }
    if (m.tipo === "img") {
      if (m.alt === null || m.alt === undefined) out.push({ regra: "sem-alt", seletor: m.seletor, detalhe: "" });
      continue;
    }
    if (m.rolavelProprio) continue;
    if (vaza) out.push({ regra: "vaza", seletor: m.seletor, detalhe: `${m.texto ?? m.nome ?? ""}`.slice(0, 60) });
    if (m.tipo === "botao" || m.tipo === "link") {
      if (!`${m.nome ?? ""}`.trim()) out.push({ regra: "sem-nome", seletor: m.seletor, detalhe: "" });
      if (!m.inline && larguraTela < DESKTOP && (m.altura < TOQUE || m.largura < TOQUE)) {
        out.push({ regra: "toque", seletor: m.seletor, detalhe: `${Math.round(m.largura)}×${Math.round(m.altura)} ${m.nome ?? ""}`.slice(0, 60) });
      }
    }
  }
  return out;
}

/** Roda no navegador: mede o document e devolve os achados. Autocontida (pode ser colada sozinha com classificar). */
export function medirPagina() {
  const seletorDe = (el) => {
    const id = el.id ? `#${el.id}` : "";
    const cls = typeof el.className === "string" && el.className.trim() ? "." + el.className.trim().split(/\s+/).slice(0, 2).join(".") : "";
    return `${el.tagName.toLowerCase()}${id}${cls}`;
  };
  const oculto = (el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return r.width === 0 || r.height === 0 || cs.display === "none" || cs.visibility === "hidden" || el.closest("[hidden],[aria-hidden='true']") !== null;
  };
  const nomeDe = (el) => (el.getAttribute("aria-label") || el.innerText || el.getAttribute("title") || "").trim();
  const medidas = [];
  const doc = document.documentElement;
  medidas.push({ tipo: "pagina", seletor: "html", scrollWidth: doc.scrollWidth, clientWidth: doc.clientWidth });
  for (const el of document.querySelectorAll("button, [role=button], a")) {
    const r = el.getBoundingClientRect();
    const inline = el.tagName === "A" && !el.className && getComputedStyle(el).display === "inline";
    medidas.push({ tipo: el.tagName === "A" && !el.classList.contains("cs-btn") ? "link" : "botao", seletor: seletorDe(el), nome: nomeDe(el), inline, oculto: oculto(el), largura: r.width, altura: r.height, scrollWidth: el.scrollWidth, clientWidth: el.clientWidth, texto: el.innerText });
  }
  for (const el of document.querySelectorAll(".cs-chip, .selo-amostra, .produtos-filtro, h1, h2, h3, p, label")) {
    const cs = getComputedStyle(el);
    const rolavel = /(auto|scroll)/.test(cs.overflowX);
    medidas.push({ tipo: "texto", seletor: seletorDe(el), oculto: oculto(el), rolavelProprio: rolavel, scrollWidth: el.scrollWidth, clientWidth: el.clientWidth, texto: el.innerText });
  }
  for (const el of document.querySelectorAll(".produtos-filtros, [data-rolavel]")) {
    medidas.push({ tipo: "texto", seletor: seletorDe(el), rolavelProprio: true, scrollWidth: el.scrollWidth, clientWidth: el.clientWidth });
  }
  for (const el of document.querySelectorAll("img")) {
    medidas.push({ tipo: "img", seletor: seletorDe(el), alt: el.getAttribute("alt"), oculto: oculto(el) });
  }
  return classificar(medidas, window.innerWidth);
}

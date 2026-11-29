import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render, type RenderResult } from "@testing-library/react";
import * as React from "react";
import * as ReactDOM from "react-dom";
import { renderToStaticMarkup } from "react-dom/server";

type Namespace = Record<string, unknown>;
let cache: Namespace | undefined;

/** Executa o bundle original do design system com o React do app e devolve window.CreatorStaffy. */
export function loadOriginal(): Namespace {
  if (cache) return cache;
  const codigo = readFileSync(
    join(__dirname, "..", "src", "design-system", "references", "bundle.js"),
    "utf8",
  );
  const janela: Record<string, unknown> = { React, ReactDOM, CreatorStaffy: undefined };
  // O original usa o React global em 3 pontos (React.Fragment); no navegador ele existe.
  new Function("window", "React", codigo)(janela, React);
  cache = janela.CreatorStaffy as Namespace;
  return cache;
}

function original(nome: string): React.ComponentType<object> {
  const componente = loadOriginal()[nome];
  if (!componente) throw new Error(`O original não exporta ${nome}`);
  return componente as React.ComponentType<object>;
}

const ATRIBUTOS_DE_ID = new Set([
  "id",
  "for",
  "aria-labelledby",
  "aria-describedby",
  "aria-controls",
  "aria-owns",
  "list",
  "name",
]);

/** Serializa o HTML com os atributos em ordem alfabética, para comparar só o conteúdo. */
export function normalizeHtml(html: string): string {
  const molde = document.createElement("template");
  molde.innerHTML = html;
  // ids gerados variam (contador do original × useId do React): troca por id0, id1… na ordem.
  const ids = new Map<string, string>();
  const trocarId = (valor: string) =>
    valor
      .split(/\s+/)
      .map((v) => {
        if (!ids.has(v)) ids.set(v, `id${ids.size}`);
        return ids.get(v);
      })
      .join(" ");
  const serializar = (no: Node): string => {
    if (no.nodeType === Node.TEXT_NODE) return no.textContent ?? "";
    if (no.nodeType !== Node.ELEMENT_NODE) return "";
    const el = no as Element;
    const atributos = [...el.attributes]
      .map((a) => `${a.name}="${ATRIBUTOS_DE_ID.has(a.name) ? trocarId(a.value) : a.value}"`)
      .sort()
      .join(" ");
    const filhos = [...el.childNodes].map(serializar).join("");
    const tag = el.tagName.toLowerCase();
    return `<${tag}${atributos ? " " + atributos : ""}>${filhos}</${tag}>`;
  };
  return [...molde.content.childNodes].map(serializar).join("");
}

export function expectSameMarkup<P extends object>(
  nome: string,
  nosso: React.ComponentType<P>,
  props: P,
): void {
  const esperado = renderToStaticMarkup(React.createElement(original(nome), props));
  const obtido = renderToStaticMarkup(React.createElement(nosso, props));
  expect(normalizeHtml(obtido)).toBe(normalizeHtml(esperado));
}

/** Renderiza original e porte em contêineres separados, para repetir as mesmas interações. */
export function renderBoth<P extends object>(
  nome: string,
  nosso: React.ComponentType<P>,
  props: P,
): { original: RenderResult; nosso: RenderResult } {
  // Cada um no seu contêiner, e as consultas (getBy…) limitadas a ele.
  const isolado = (el: React.ReactElement) => {
    const caixa = document.body.appendChild(document.createElement("div"));
    return render(el, { container: caixa, baseElement: caixa });
  };
  return {
    original: isolado(React.createElement(original(nome), props)),
    nosso: isolado(React.createElement(nosso, props)),
  };
}

export function expectSameDom(a: Element, b: Element): void {
  expect(normalizeHtml(b.innerHTML)).toBe(normalizeHtml(a.innerHTML));
}

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadOriginal } from "./ds-oracle";

const PASTA = join(__dirname, "..", "src", "design-system", "references", "components");
let cache: Map<unknown, object[]> | undefined;

/**
 * Roda o script de cada preview.html original com um React que grava as props passadas
 * a cada componente do design system. Também renderiza a árvore, para pegar os usos
 * dentro dos componentes de demonstração do próprio preview.
 */
function gravarTodos(): Map<unknown, object[]> {
  if (cache) return cache;
  const ns = loadOriginal();
  const tipos = new Set(Object.values(ns));
  const casos = new Map<unknown, object[]>();
  const createElement = (tipo: unknown, props: Record<string, unknown> | null, ...filhos: unknown[]) => {
    if (tipos.has(tipo)) {
      const resto = { ...(props ?? {}) };
      delete resto.key;
      delete resto.ref;
      const comFilhos = filhos.length
        ? { ...resto, children: filhos.length === 1 ? filhos[0] : filhos }
        : resto;
      casos.set(tipo, [...(casos.get(tipo) ?? []), comFilhos]);
    }
    return (React.createElement as (...a: unknown[]) => unknown)(tipo, props, ...filhos);
  };
  const ReactGravador = { ...React, createElement };

  for (const pasta of readdirSync(PASTA)) {
    let html: string;
    try {
      html = readFileSync(join(PASTA, pasta, "preview.html"), "utf8");
    } catch {
      continue;
    }
    const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join("\n");
    if (!script) continue;
    const arvores: unknown[] = [];
    const ReactDOM = { createRoot: () => ({ render: (a: unknown) => arvores.push(a) }) };
    const documento = { getElementById: () => ({}) };
    new Function("window", "React", "ReactDOM", "document", script)(
      { CreatorStaffy: ns },
      ReactGravador,
      ReactDOM,
      documento,
    );
    for (const arvore of arvores) renderToStaticMarkup(arvore as React.ReactElement);
  }
  cache = casos;
  return casos;
}

/** Props distintas usadas com o componente `nome` em todos os previews originais. */
export function previewCases(nome: string): object[] {
  const tipo = loadOriginal()[nome];
  const todos = gravarTodos().get(tipo) ?? [];
  const vistos = new Set<string>();
  return todos.filter((props) => {
    const chave = renderToStaticMarkup(React.createElement(tipo as React.ComponentType, props));
    if (vistos.has(chave)) return false;
    vistos.add(chave);
    return true;
  });
}

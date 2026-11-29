import { renderToStaticMarkup } from "react-dom/server";
import { expectSameMarkup, loadOriginal } from "../../../test/ds-oracle";
import { previewCases } from "../../../test/ds-previews";
import { ActionBar } from "./ActionBar";
import { Avatar } from "./Avatar";
import { Button } from "./Button";
import { Card } from "./Card";
import { Chip } from "./Chip";
import { Icon } from "./Icon";
import { IconButton } from "./IconButton";
import { SourceTag } from "./SourceTag";
import { StepBadge } from "./StepBadge";

const PORTADOS = { Icon, Button, IconButton, Chip, StepBadge, Avatar, Card, SourceTag, ActionBar };

describe.each(Object.entries(PORTADOS))("%s", (nome, Componente) => {
  it("tem o mesmo HTML do original em todos os casos dos previews", () => {
    const casos = previewCases(nome);
    expect(casos.length).toBeGreaterThan(0);
    for (const props of casos) expectSameMarkup(nome, Componente as never, props as never);
  });
});

describe("casos extras", () => {
  it("Icon.names é a mesma lista do original", () => {
    expect(Icon.names).toEqual((loadOriginal().Icon as { names: string[] }).names);
  });

  it("IconButton com contador acima de 99 e tamanho auto", () => {
    for (const props of [
      { icon: "bell", label: "Avisos", count: 120 },
      { icon: "bell", label: "Avisos", count: 3, size: "auto", variant: "ghost" },
      { icon: "bell", label: "Avisos", size: "lg", disabled: true },
    ]) expectSameMarkup("IconButton", IconButton as never, props as never);
  });

  it("Card com as, tons, hero e subcomponentes", () => {
    expectSameMarkup("Card", Card as never, { as: "section", tone: "ink", hero: true, children: "x" } as never);
    const Orig = loadOriginal().Card as { Title: React.FC<{ children: string }>; Text: React.FC<{ children: string }> };
    expect(renderToStaticMarkup(<Card.Title>T</Card.Title>)).toBe(renderToStaticMarkup(<Orig.Title>T</Orig.Title>));
    expect(renderToStaticMarkup(<Card.Text>T</Card.Text>)).toBe(renderToStaticMarkup(<Orig.Text>T</Orig.Text>));
  });

  it("SourceTag aceita acento e valor desconhecido", () => {
    for (const props of [{ source: "Comentário" }, { source: "xyz" }, { source: "ia", inUse: true }, {}]) {
      expectSameMarkup("SourceTag", SourceTag as never, props as never);
    }
  });

  it("Avatar com iniciais e nome visível", () => {
    for (const props of [{ name: "Vanessa Lopes" }, { name: "ana", size: "lg", showName: true }, { name: "X", initials: "VL" }]) {
      expectSameMarkup("Avatar", Avatar as never, props as never);
    }
  });
});

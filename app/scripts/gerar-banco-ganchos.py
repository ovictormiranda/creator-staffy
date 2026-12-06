#!/usr/bin/env python3
"""18: gera a migração do banco de ganchos reais a partir da planilha de inspirações (aba "Banco de ganchos").

Uso:
  python3 app/scripts/gerar-banco-ganchos.py <inspiracoes_creators.xlsx> <saida.sql>
  python3 app/scripts/gerar-banco-ganchos.py <inspiracoes_creators.xlsx> <saida.json> --json

A planilha é só lida (pasta creatoros). Itens: {t: tipo, g: gancho falado, h: headline, v: views, c: @creator, l: link}.
"""
import json
import re
import sys
import unicodedata

import openpyxl

NICHO = {"Moda/acessórios": "Moda", "Beleza/maquiagem": "Beleza", "Fitness": "Fitness", "Outros": "Outro"}


def normalizar(t: str) -> str:
    t = unicodedata.normalize("NFD", (t or "").lower())
    t = "".join(c for c in t if unicodedata.category(c) != "Mn")
    return re.sub(r"\s+", " ", t).strip()


def ler(xlsx: str) -> dict:
    ws = openpyxl.load_workbook(xlsx, read_only=True)["Banco de ganchos"]
    linhas = list(ws.iter_rows(values_only=True))
    cab = [str(c) for c in linhas[0]]
    col = {n: cab.index(n) for n in ["Nicho", "Tipo", "Headline", "Gancho falado", "Views", "Creator", "Vídeo"]}
    por = {}
    for r in linhas[1:]:
        g = (r[col["Gancho falado"]] or "").strip()
        t = (r[col["Tipo"]] or "").strip()
        if not g or not t:
            continue
        nicho = NICHO.get((r[col["Nicho"]] or "").strip(), "Outro")
        item = {"t": t, "g": g, "v": int(float(r[col["Views"]] or 0))}
        h = (r[col["Headline"]] or "").strip()
        if h:
            item["h"] = h
        if r[col["Creator"]]:
            item["c"] = str(r[col["Creator"]]).strip()
        if r[col["Vídeo"]]:
            item["l"] = str(r[col["Vídeo"]]).strip()
        por.setdefault(nicho, []).append(item)
    out = {}
    for nicho, itens in por.items():
        vistos, unicos = set(), []
        for i in sorted(itens, key=lambda x: -x["v"]):
            k = normalizar(i["g"])
            if k not in vistos:
                vistos.add(k)
                unicos.append(i)
        out[nicho] = unicos
    return out


def sql(por: dict) -> str:
    partes = [
        "-- 18: banco de ganchos reais (479 da planilha de inspirações, com views), gerado por",
        "-- app/scripts/gerar-banco-ganchos.py. Entra como exemplo global por nicho, depois dos exemplos que já existem.",
        "",
        "CREATE OR REPLACE FUNCTION privado.normalizar_frase(t text) RETURNS text",
        "LANGUAGE sql IMMUTABLE SET search_path = '' AS $$",
        "  SELECT btrim(regexp_replace(translate(lower(coalesce(t, '')),",
        "    'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'), '\\s+', ' ', 'g'))",
        "$$;",
        "",
        "-- Junta itens {t,g,…} ao exemplo global do nicho sem repetir g (normalizado) e sem mexer na ordem dos antigos.",
        "CREATE OR REPLACE FUNCTION privado.juntar_exemplos(p_nicho text, p_itens jsonb) RETURNS int",
        "LANGUAGE plpgsql SET search_path = '' AS $$",
        "DECLARE atual jsonb; novos jsonb;",
        "BEGIN",
        "  SELECT r.dados INTO atual FROM public.referencias r",
        "   WHERE r.creator_id IS NULL AND r.tipo = 'exemplo' AND r.chave = p_nicho AND r.deleted_at IS NULL;",
        "  atual := CASE WHEN jsonb_typeof(atual) = 'array' THEN atual ELSE '[]'::jsonb END;",
        "  SELECT coalesce(jsonb_agg(i.item ORDER BY i.ord), '[]'::jsonb) INTO novos",
        "    FROM (SELECT DISTINCT ON (privado.normalizar_frase(e.item->>'g')) e.item, e.ord",
        "            FROM jsonb_array_elements(p_itens) WITH ORDINALITY AS e(item, ord)",
        "           WHERE privado.normalizar_frase(e.item->>'g') <> ''",
        "             AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(atual) a",
        "                              WHERE privado.normalizar_frase(a->>'g') = privado.normalizar_frase(e.item->>'g'))",
        "           ORDER BY privado.normalizar_frase(e.item->>'g'), e.ord) i;",
        "  INSERT INTO public.referencias (creator_id, tipo, chave, dados)",
        "  VALUES (NULL, 'exemplo', p_nicho, atual || novos)",
        "  ON CONFLICT ((coalesce(creator_id, '00000000-0000-0000-0000-000000000000'::uuid)), tipo, chave)",
        "  DO UPDATE SET dados = EXCLUDED.dados, deleted_at = NULL, updated_at = now();",
        "  RETURN jsonb_array_length(novos);",
        "END $$;",
        "REVOKE ALL ON FUNCTION privado.juntar_exemplos(text, jsonb) FROM PUBLIC;",
        "",
    ]
    for nicho in sorted(por):
        doc = json.dumps(por[nicho], ensure_ascii=False).replace("'", "''")
        partes.append(f"SELECT privado.juntar_exemplos('{nicho}', '{doc}'::jsonb);")
    return "\n".join(partes) + "\n"


def main() -> None:
    xlsx, saida = sys.argv[1], sys.argv[2]
    por = ler(xlsx)
    with open(saida, "w", encoding="utf-8") as f:
        if "--json" in sys.argv:
            json.dump(por, f, ensure_ascii=False, indent=1)
        else:
            f.write(sql(por))
    print({k: len(v) for k, v in por.items()}, "total", sum(len(v) for v in por.values()))


if __name__ == "__main__":
    main()

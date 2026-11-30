import robots from "./robots";
import sitemap from "./sitemap";

beforeEach(() => vi.stubEnv("NEXT_PUBLIC_SITE_URL", ""));
afterEach(() => vi.unstubAllEnvs());

it("robots libera o site e bloqueia as áreas privadas", () => {
  const r = robots();
  const regra = Array.isArray(r.rules) ? r.rules[0] : r.rules;
  expect(regra.allow).toBe("/");
  expect(regra.disallow).toEqual(["/app", "/entrar", "/design-system", "/auth/", "/api/"]);
  expect(r.sitemap).toBe("https://creatorstaffy.com.br/sitemap.xml");
});

it("sitemap tem só as quatro páginas públicas", () => {
  expect(sitemap().map((e) => e.url)).toEqual([
    "https://creatorstaffy.com.br/",
    "https://creatorstaffy.com.br/contato",
    "https://creatorstaffy.com.br/privacidade",
    "https://creatorstaffy.com.br/termos",
  ]);
});

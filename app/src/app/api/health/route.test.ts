// @vitest-environment node
import { GET } from "@/app/api/health/route";

it("responde 200 com ok e a versão", async () => {
  const resposta = GET();
  expect(resposta.status).toBe(200);
  const corpo = await resposta.json();
  expect(corpo.ok).toBe(true);
  expect(typeof corpo.versao).toBe("string");
});

it("usa os 7 primeiros caracteres do commit do Vercel", async () => {
  vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "abcdef1234567");
  const corpo = await GET().json();
  expect(corpo.versao).toBe("abcdef1");
  vi.unstubAllEnvs();
});

it("sem commit informa dev", async () => {
  vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "");
  expect((await GET().json()).versao).toBe("dev");
  vi.unstubAllEnvs();
});

it("informa o ambiente do Vercel", async () => {
  vi.stubEnv("VERCEL_ENV", "preview");
  expect((await GET().json()).ambiente).toBe("preview");
  vi.unstubAllEnvs();
});

it("fora do Vercel o ambiente é local", async () => {
  vi.stubEnv("VERCEL_ENV", "");
  expect((await GET().json()).ambiente).toBe("local");
  vi.unstubAllEnvs();
});

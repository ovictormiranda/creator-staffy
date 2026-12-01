import { createHash } from "node:crypto";
import type { Logger } from "pino";
import { z } from "zod";
import { esquemaCodigo, esquemaEmail } from "./esquemas";

export interface DepsVerificacao {
  /** Confere o código no Supabase e grava a sessão; devolve o erro do Supabase ou null. */
  verificar(email: string, codigo: string): Promise<{ code?: string } | null>;
  /** Registra a tentativa; false = limite atingido. */
  permitir(chave: string, limite: number, janelaSegundos: number): Promise<boolean>;
  /** Confere o token do Turnstile no Cloudflare (siteverify). */
  validarCaptcha(token: string, ip: string): Promise<boolean>;
  log: Pick<Logger, "info" | "warn" | "error">;
}

const JANELA = 600;
const LIMITE_IP = 20;
// Estrito por e-mail + IP (quem erra de outro lugar não tranca a creator); folgado só por e-mail (teto geral).
const LIMITE_EMAIL_IP = 5;
const LIMITE_EMAIL = 30;
const corpoValido = z.object({
  email: esquemaEmail,
  codigo: esquemaCodigo,
  captchaToken: z.string().min(1).max(4096),
});

const json = (status: number, corpo: unknown) => Response.json(corpo, { status });

function ipDe(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "desconhecido";
}

/**
 * POST /entrar/verificar: confere o código de 8 dígitos no servidor (os cookies da sessão saem por Set-Cookie,
 * sem o limite de 7 dias do Safari para cookies gravados por JavaScript). Só aceita pedidos do próprio site,
 * em JSON, dentro dos limites por IP e por e-mail. Nunca registra e-mail nem código no log.
 */
export async function tratarVerificacao(req: Request, deps: DepsVerificacao): Promise<Response> {
  const origem = req.headers.get("origin");
  if (!origem || origem !== new URL(req.url).origin) return json(403, { erro: "origem" });
  if (!req.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return json(415, { erro: "formato" });

  let dados: z.infer<typeof corpoValido>;
  try {
    const lido = corpoValido.safeParse(await req.json());
    if (!lido.success) return json(400, { erro: "dados_invalidos" });
    dados = lido.data;
  } catch {
    return json(400, { erro: "dados_invalidos" });
  }

  try {
    const ip = ipDe(req);
    // Captcha primeiro: robô não gasta os limites (nem os do Supabase, que veem o IP do Vercel).
    if (!(await deps.validarCaptcha(dados.captchaToken, ip))) {
      deps.log.warn({ evento: "login_captcha_recusado" });
      return json(403, { erro: "captcha" });
    }
    const hash = createHash("sha256").update(dados.email).digest("hex");
    const limites: [string, number, string][] = [
      [`ip:${ip}`, LIMITE_IP, "ip"],
      [`emailip:${hash}:${ip}`, LIMITE_EMAIL_IP, "email_ip"],
      [`email:${hash}`, LIMITE_EMAIL, "email"],
    ];
    // Os três ao mesmo tempo: cada ida ao banco custa uma viagem de rede.
    const resultados = await Promise.all(limites.map(([chave, limite]) => deps.permitir(chave, limite, JANELA)));
    const barrado = resultados.findIndex((ok) => !ok);
    if (barrado >= 0) {
      deps.log.warn({ evento: "login_limite", por: limites[barrado][2] });
      return json(429, { erro: "muitas_tentativas" });
    }
    const erro = await deps.verificar(dados.email, dados.codigo);
    if (erro) {
      deps.log.info({ evento: "login_codigo_recusado", code: erro.code ?? "desconhecido" });
      return json(401, { erro: erro.code ?? "codigo_recusado" });
    }
    deps.log.info({ evento: "login_ok" });
    return json(200, { ok: true });
  } catch (e) {
    deps.log.error({ evento: "login_falha", tipo: e instanceof Error ? e.name : typeof e });
    return json(500, { erro: "interno" });
  }
}

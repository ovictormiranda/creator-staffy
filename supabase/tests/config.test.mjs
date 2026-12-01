// Confere a configuração do login em config.jsonc e o modelo do e-mail com o código.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { parse } from "jsonc-parser";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const config = parse(readFileSync(join(RAIZ, "config.jsonc"), "utf8"));
const auth = config.auth;

assert.equal(auth.enable_signup, false, "cadastro aberto deve estar desligado");
assert.equal(auth.enable_anonymous_sign_ins, false, "login anônimo desligado");
assert.equal(auth.site_url, "https://creatorstaffy.com.br", "o domínio próprio é o endereço do site");
assert.ok(auth.additional_redirect_urls.includes("https://mirandalabs.vercel.app"), "o endereço antigo continua aceito");
assert.ok(auth.additional_redirect_urls.includes("http://localhost:3000"));
assert.equal(auth.email.enabled, true);
assert.equal(auth.email.otp_length, 8, "código de 8 dígitos (decisão do Victor: inviabiliza adivinhar o código chamando o Supabase direto)");
assert.equal(auth.email.otp_expiry, 600, "código vale 10 minutos");
assert.equal(auth.email.max_frequency, "60s", "no máximo um código por minuto");

// O modelo próprio só é aceito com SMTP próprio (plano grátis): os dois andam juntos.
const modelo = auth.email.template?.magic_link;
assert.equal(Boolean(modelo), Boolean(auth.email.smtp?.enabled), "modelo do e-mail e SMTP próprio andam juntos");
if (modelo) assert.equal(modelo.subject, "Seu código do Creator Staffy");
const html = readFileSync(join(RAIZ, "templates", "codigo.html"), "utf8");
assert.match(html, /\{\{ \.Token \}\}/, "o e-mail precisa mostrar o código");
assert.doesNotMatch(html, /ConfirmationURL/, "o e-mail não deve ter link de login");
assert.match(html, /vale por 10 minutos/);

const smtp = auth.email.smtp;
assert.ok(smtp?.enabled, "e-mail sai pelo Resend (SMTP próprio)");
assert.equal(smtp.host, "smtp.resend.com");
assert.equal(smtp.port, 465);
assert.equal(smtp.user, "resend");
assert.equal(smtp.pass, "env(RESEND_API_KEY)", "a senha do SMTP deve vir de env(), nunca do arquivo");
assert.equal(smtp.admin_email, "acesso@creatorstaffy.com.br");
assert.equal(smtp.sender_name, "Creator Staffy");
assert.equal(auth.rate_limit.email_sent, 30, "limite por hora acima dos 2 do e-mail padrão do Supabase");
assert.equal(auth.captcha?.enabled, true, "captcha obrigatório no pedido do código");
assert.equal(auth.captcha.provider, "turnstile");
assert.equal(auth.captcha.secret, "env(TURNSTILE_SECRET_KEY)", "a chave secreta do captcha vem de env()");
console.log("✓ config.jsonc (login por código)");
assert.equal(config.storage.vector.enabled, false, "buckets vetoriais desligados");
assert.equal(auth.mfa.totp.enroll_enabled, true, "não desligar a verificação em duas etapas do projeto");
console.log("✓ config.jsonc (mfa e storage)");

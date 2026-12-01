"use client";

import { useEffect, useRef, useState } from "react";
import { Button, TextField } from "@/design-system";
import { interpretarErro, type ErroDeLogin } from "@/lib/auth/erros";
import { esquemaCodigo, esquemaEmail } from "@/lib/auth/esquemas";
import { criarClienteNavegador } from "@/lib/supabase/browser";
import { Turnstile, type TurnstileRef } from "./Turnstile";

interface ClienteOtp {
  auth: {
    signInWithOtp(args: {
      email: string;
      options: { shouldCreateUser: false; captchaToken: string };
    }): Promise<{ error: ErroDeLogin | null }>;
  };
}

interface Props {
  volta: string;
  siteKey: string;
  /** Só para teste; por padrão, o cliente Supabase do navegador. */
  cliente?: ClienteOtp;
  /** Só para teste; por padrão, POST /entrar/verificar. */
  enviarCodigo?: (email: string, codigo: string, captchaToken: string) => Promise<Response>;
}

const ENVIADO = "Se esse e-mail tiver acesso, enviamos um código de 8 dígitos.";
const ESPERA = 60;

const enviarCodigoPadrao = (email: string, codigo: string, captchaToken: string) =>
  fetch("/entrar/verificar", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, codigo, captchaToken }),
  });

/** Login em dois passos: e-mail (com captcha) e código de 8 dígitos. */
export function FormularioEntrar({ volta, siteKey, cliente, enviarCodigo = enviarCodigoPadrao }: Props) {
  const [etapa, setEtapa] = useState<"email" | "codigo">("email");
  const [email, setEmail] = useState("");
  const [emailEnviado, setEmailEnviado] = useState("");
  const [codigo, setCodigo] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [erroCampo, setErroCampo] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [fimEspera, setFimEspera] = useState(0);
  const [agora, setAgora] = useState(0);
  const [reenviando, setReenviando] = useState(false);
  const [falhasCaptcha, setFalhasCaptcha] = useState(0);
  const travado = useRef(false);
  const captcha = useRef<TurnstileRef>(null);

  // Contagem pelo relógio (não por tique), para não atrasar se o aparelho pausar a aba.
  useEffect(() => {
    if (!fimEspera) return;
    const t = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(t);
  }, [fimEspera]);
  const segundos = fimEspera ? Math.max(0, Math.ceil((fimEspera - agora) / 1000)) : 0;

  const clienteOtp = () => cliente ?? (criarClienteNavegador() as unknown as ClienteOtp);

  async function pedirCodigo(alvo: string, captchaToken: string) {
    if (travado.current) return;
    travado.current = true;
    setOcupado(true);
    setErro(null);
    try {
      const { error } = await clienteOtp().auth.signInWithOtp({
        email: alvo,
        options: { shouldCreateUser: false, captchaToken },
      });
      const r = interpretarErro(error, "envio");
      if (r.tipo === "seguir") {
        setEmailEnviado(alvo);
        setEtapa("codigo");
        const inicio = Date.now();
        setAgora(inicio);
        setFimEspera(inicio + ESPERA * 1000);
      } else {
        setErro(r.mensagem);
      }
    } catch {
      setErro("Sem conexão. Confira a internet e tente de novo.");
    } finally {
      // O token do captcha vale para um pedido só.
      setToken(null);
      captcha.current?.reiniciar();
      travado.current = false;
      setOcupado(false);
    }
  }

  function aoEnviarEmail(e: React.FormEvent) {
    e.preventDefault();
    const lido = esquemaEmail.safeParse(email);
    if (!lido.success) {
      setErroCampo("Digite um e-mail válido.");
      return;
    }
    setErroCampo(null);
    if (token) void pedirCodigo(lido.data, token);
  }

  async function aoEntrar(e: React.FormEvent) {
    e.preventDefault();
    const lido = esquemaCodigo.safeParse(codigo);
    if (!lido.success) {
      setErroCampo("O código tem 8 dígitos.");
      return;
    }
    if (travado.current || !token) return;
    travado.current = true;
    setErroCampo(null);
    setErro(null);
    setOcupado(true);
    try {
      const resposta = await enviarCodigo(emailEnviado, lido.data, token);
      if (resposta.ok) {
        window.location.assign(volta);
        return; // continua ocupado até a página trocar
      }
      const corpo = (await resposta.json().catch(() => ({}))) as { erro?: string };
      const r = interpretarErro({ code: corpo.erro, status: resposta.status }, "codigo");
      if (r.tipo === "erro") setErro(r.mensagem);
    } catch {
      setErro("Sem conexão. Confira a internet e tente de novo.");
    }
    // O token do captcha vale para um pedido só.
    setToken(null);
    captcha.current?.reiniciar();
    travado.current = false;
    setOcupado(false);
  }

  function aoToken(t: string) {
    setToken(t);
    setFalhasCaptcha(0);
    if (reenviando) {
      setReenviando(false);
      void pedirCodigo(emailEnviado, t);
    }
  }

  function reenviar() {
    setErro(null);
    setReenviando(true);
    setToken(null);
    captcha.current?.reiniciar();
  }

  function outroEmail() {
    setEtapa("email");
    setCodigo("");
    setErro(null);
    setErroCampo(null);
    setFimEspera(0);
    setReenviando(false);
  }

  // A mensagem fica logo abaixo do campo, perto de onde a pessoa está olhando.
  const alerta = erro ? (
    <p className="body-sm" role="alert" style={{ color: "var(--danger)" }}>
      {erro}
    </p>
  ) : null;

  return (
    <div style={{ display: "grid", gap: "var(--space-4)" }}>
      {etapa === "email" ? (
        <form onSubmit={aoEnviarEmail} noValidate style={{ display: "grid", gap: "var(--space-4)" }}>
          <TextField
            label="E-mail"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={erroCampo ?? undefined}
          />
          {alerta}
          <Button type="submit" variant="accent" size="auto" block disabled={!token || ocupado}>
            Enviar código
          </Button>
        </form>
      ) : (
        <form onSubmit={aoEntrar} noValidate style={{ display: "grid", gap: "var(--space-4)" }}>
          <p className="body" role="status">
            {ENVIADO}
          </p>
          <TextField
            label="Código"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={12}
            value={codigo}
            onChange={(e) => setCodigo(e.target.value)}
            error={erroCampo ?? undefined}
          />
          {alerta}
          <Button type="submit" variant="accent" size="auto" block disabled={ocupado || !token}>
            Entrar
          </Button>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}>
            <Button variant="secondary" size="auto" onClick={reenviar} disabled={segundos > 0 || ocupado || reenviando}>
              {segundos > 0 ? `Reenviar em ${segundos} s` : "Reenviar código"}
            </Button>
            <Button variant="ghost" size="auto" onClick={outroEmail}>
              Usar outro e-mail
            </Button>
          </div>
          <p className="body-sm" style={{ color: "var(--text-2)" }}>
            Não chegou? Olhe a caixa de spam. Se precisar de ajuda, escreva para{" "}
            <a href="mailto:suporte@creatorstaffy.com.br" style={{ textDecoration: "underline" }}>
              suporte@creatorstaffy.com.br
            </a>
            .
          </p>
        </form>
      )}
      <Turnstile
        ref={captcha}
        siteKey={siteKey}
        onToken={aoToken}
        onExpirar={() => setToken(null)}
        onFalha={(tipo) => {
          if (tipo === "script") setErro("Não foi possível carregar a verificação. Recarregue a página.");
          else setFalhasCaptcha((n) => n + 1);
        }}
      />
      {falhasCaptcha > 0 ? (
        <div style={{ display: "grid", gap: "var(--space-2)", justifyItems: "start" }}>
          <p className="body-sm" role="alert" style={{ color: "var(--danger)" }}>
            {falhasCaptcha >= 3
              ? "A verificação de segurança não passou. Toque em Tentar de novo ou abra em outro navegador, como o Safari."
              : "A verificação de segurança não passou. Toque em Tentar de novo."}
          </p>
          <Button variant="secondary" size="auto" onClick={() => captcha.current?.reiniciar()}>
            Tentar de novo
          </Button>
        </div>
      ) : null}
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { Button, Card } from "@/design-system";

type Estado = "carregando" | "sem_suporte" | "instalar" | "bloqueado" | "desligado" | "ligado";

const chave = (b64: string) => {
  const p = (b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(p), (c) => c.charCodeAt(0));
};
const ehIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const instalado = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** Liga os avisos neste aparelho. No iPhone, só com o app adicionado à tela de início (iOS 16.4+). */
export function Avisos() {
  const [estado, setEstado] = useState<Estado>("carregando");
  const [erro, setErro] = useState("");

  useEffect(() => {
    void (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        setEstado(ehIos() && !instalado() ? "instalar" : "sem_suporte");
        return;
      }
      if (Notification.permission === "denied") return setEstado("bloqueado");
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = await reg?.pushManager.getSubscription();
      setEstado(sub ? "ligado" : "desligado");
    })();
  }, []);

  async function ligar() {
    setErro("");
    try {
      const permissao = await Notification.requestPermission();
      if (permissao !== "granted") return setEstado(permissao === "denied" ? "bloqueado" : "desligado");
      const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chave(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "") });
      const r = await fetch("/api/avisos/inscrever", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...sub.toJSON(), aparelho: ehIos() ? "iPhone ou iPad" : navigator.platform || null }),
      });
      if (!r.ok) throw new Error("inscrição");
      setEstado("ligado");
    } catch {
      setErro("Não deu para ligar os avisos. Tente de novo.");
    }
  }

  async function desligar() {
    const reg = await navigator.serviceWorker.getRegistration("/");
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await fetch("/api/avisos/cancelar", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) });
      await sub.unsubscribe();
    }
    setEstado("desligado");
  }

  const textos: Record<Estado, string> = {
    carregando: "Conferindo este aparelho…",
    sem_suporte: "Este navegador não recebe avisos. No iPhone, use o Safari e adicione o app à tela de início.",
    instalar: "Para receber avisos no iPhone: toque em Compartilhar e depois em Adicionar à Tela de Início. Abra o app por lá e volte aqui.",
    bloqueado: "Os avisos estão bloqueados para este site. Libere nos ajustes do aparelho e volte aqui.",
    desligado: "Ligue para receber os avisos dos compromissos em que você marcou Me avisar.",
    ligado: "Este aparelho recebe os avisos que você pedir em cada compromisso.",
  };
  return (
    <Card>
      <h2 className="h3">Avisos no celular</h2>
      <p className="body-sm" style={{ color: "var(--text-2)", margin: "var(--space-2) 0 var(--space-3)" }}>
        {textos[estado]}
      </p>
      {estado === "desligado" ? (
        <Button size="auto" variant="primary" icon="bell" onClick={ligar}>
          Ligar avisos neste aparelho
        </Button>
      ) : estado === "ligado" ? (
        <Button size="auto" onClick={desligar}>
          Desligar neste aparelho
        </Button>
      ) : null}
      {erro ? (
        <p className="body-sm" role="alert" style={{ color: "var(--danger)" }}>
          {erro}
        </p>
      ) : null}
    </Card>
  );
}

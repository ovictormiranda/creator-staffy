import { redirect } from "next/navigation";

/** 07h: a aba Vídeos virou Acervo; o endereço antigo (avisos e atalhos já salvos) cai nos Editados. */
export default function VideosPage() {
  redirect("/app/acervo?parte=editados");
}

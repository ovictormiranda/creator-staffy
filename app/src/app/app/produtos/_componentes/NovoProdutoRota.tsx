"use client";

import { useRouter } from "next/navigation";
import { NovoProduto } from "./NovoProduto";

export function NovoProdutoRota({
  produtos,
}: {
  produtos: { id: string; nome: string }[];
}) {
  const router = useRouter();
  return <NovoProduto produtos={produtos} ir={(r) => router.push(r)} />;
}

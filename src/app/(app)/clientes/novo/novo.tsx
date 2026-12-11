"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { FormularioCliente } from "../formulario";

/** Depois de cadastrar, volta para onde veio (?voltar=/vender) levando o cliente escolhido. */
export function NovoCliente() {
  const router = useRouter();
  const voltar = useSearchParams().get("voltar");
  const destino = (id: string) => (voltar && voltar.startsWith("/") && !voltar.startsWith("//") ? `${voltar}${voltar.includes("?") ? "&" : "?"}cliente=${id}` : `/clientes/${id}`);
  return <FormularioCliente cliente={null} aoSalvar={(c) => router.replace(destino(c.id))} aoCancelar={() => router.back()} />;
}

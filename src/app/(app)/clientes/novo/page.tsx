import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { NovoCliente } from "./novo";
import { Cabecalho } from "@/components/cabecalho";
import { contextoComEmpresa } from "@/lib/contexto";
import { pode } from "@/lib/dominio";

export const metadata: Metadata = { title: "Novo cliente" };

export default async function PaginaNovoCliente() {
  const ctx = await contextoComEmpresa();
  if (!pode.editarClientes(ctx)) redirect("/clientes");
  return (
    <div className="max-w-2xl">
      <Cabecalho titulo="Novo cliente" voltar={{ href: "/clientes", rotulo: "Clientes" }} />
      <Suspense>
        <NovoCliente />
      </Suspense>
    </div>
  );
}

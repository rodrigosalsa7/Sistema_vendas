"use client";

import { useRouter } from "next/navigation";
import { FormularioProduto } from "../formulario";

export function NovoProduto(props: { empresaId: string; categorias: string[]; verCusto: boolean }) {
  const router = useRouter();
  return <FormularioProduto produto={null} fotoUrl={null} {...props} aoSalvar={(p) => router.replace(`/produtos/${p.id}`)} aoCancelar={() => router.back()} />;
}

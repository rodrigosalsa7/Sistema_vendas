"use client";

import { useRouter } from "next/navigation";
import { FormularioProduto, type ProdutoFormulario } from "../formulario";

export function EditarProduto(props: { produto: ProdutoFormulario; empresaId: string; fotoUrl: string | null; categorias: string[]; verCusto: boolean }) {
  const router = useRouter();
  return <FormularioProduto {...props} aoSalvar={() => router.refresh()} />;
}

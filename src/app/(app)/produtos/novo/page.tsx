import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { NovoProduto } from "./novo";
import { Cabecalho } from "@/components/cabecalho";
import { contextoComEmpresa } from "@/lib/contexto";
import { pode } from "@/lib/dominio";
import { supabaseServidor } from "@/lib/supabase/server";
import { categoriasDe } from "../dados";

export const metadata: Metadata = { title: "Novo produto" };

export default async function PaginaNovoProduto() {
  const ctx = await contextoComEmpresa();
  if (!pode.editarProdutos(ctx)) redirect("/produtos");
  const supabase = await supabaseServidor();
  const categorias = await categoriasDe(supabase, ctx.empresa.id);
  return (
    <div className="max-w-2xl">
      <Cabecalho titulo="Novo produto" descricao="O código é gerado sozinho se você deixar em branco." voltar={{ href: "/produtos", rotulo: "Produtos" }} />
      <NovoProduto empresaId={ctx.empresa.id} categorias={categorias} verCusto={pode.verCusto(ctx)} />
    </div>
  );
}

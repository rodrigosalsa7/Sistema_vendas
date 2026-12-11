import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { produtosParaCatalogo } from "../dados";
import { EditorCatalogo } from "../editor";
import { Cabecalho } from "@/components/cabecalho";
import { contextoComEmpresa } from "@/lib/contexto";
import { pode } from "@/lib/dominio";
import { supabaseServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Novo catálogo" };

export default async function NovoCatalogo() {
  const ctx = await contextoComEmpresa();
  if (!pode.editarCatalogos(ctx)) redirect("/catalogos");
  const supabase = await supabaseServidor();
  const produtos = await produtosParaCatalogo(supabase, ctx.empresa.id);
  return (
    <div className="max-w-6xl">
      <Cabecalho titulo="Novo catálogo" descricao="Escolha os produtos. O PDF sai com fotos, nomes e preços, pronto para mandar no WhatsApp." voltar={{ href: "/catalogos", rotulo: "Catálogos" }} />
      <EditorCatalogo catalogo={null} produtos={produtos} />
    </div>
  );
}

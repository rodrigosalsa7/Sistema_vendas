import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { produtosParaCatalogo } from "../dados";
import { EditorCatalogo } from "../editor";
import { AcoesCatalogo } from "./acoes-catalogo";
import { Cabecalho } from "@/components/cabecalho";
import { contextoComEmpresa } from "@/lib/contexto";
import { pode } from "@/lib/dominio";
import { nomeArquivoDocumento } from "@/lib/formatacao";
import { supabaseServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Catálogo" };

export default async function PaginaCatalogo({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await contextoComEmpresa();
  const supabase = await supabaseServidor();
  const { data: c } = await supabase
    .from("catalogo")
    .select("id, nome, subtitulo, mostrar_precos, mostrar_codigos, produto_ids")
    .eq("id", id)
    .eq("empresa_id", ctx.empresa.id)
    .is("arquivado_em", null)
    .maybeSingle();
  if (!c) notFound();
  const produtos = await produtosParaCatalogo(supabase, ctx.empresa.id);
  const ativos = produtos.filter((p) => (c.produto_ids as string[]).includes(p.id)).length;

  return (
    <div className="max-w-6xl">
      <Cabecalho titulo={c.nome} descricao={c.subtitulo ?? `${ativos} produtos`} voltar={{ href: "/catalogos", rotulo: "Catálogos" }} />
      <AcoesCatalogo
        id={c.id}
        nomeArquivo={nomeArquivoDocumento("Catálogo", c.nome)}
        mensagem={`Olá! Segue o nosso catálogo "${c.nome}" da ${ctx.empresa.nome_fantasia}. Qualquer dúvida, é só chamar!`}
        podeEditar={pode.editarCatalogos(ctx)}
        produtos={ativos}
      />
      {pode.editarCatalogos(ctx) && (
        <div className="mt-6">
          <EditorCatalogo catalogo={{ id: c.id, nome: c.nome, subtitulo: c.subtitulo, mostrar_precos: c.mostrar_precos, mostrar_codigos: c.mostrar_codigos, produto_ids: c.produto_ids as string[] }} produtos={produtos} />
        </div>
      )}
    </div>
  );
}

import "server-only";

import { urlFotoProduto } from "@/lib/arquivos";
import type { supabaseServidor } from "@/lib/supabase/server";
import type { ProdutoEscolha } from "./editor";

type Cliente = Awaited<ReturnType<typeof supabaseServidor>>;

/** Produtos ativos para escolher no catálogo. */
export async function produtosParaCatalogo(supabase: Cliente, empresaId: string): Promise<ProdutoEscolha[]> {
  const { data } = await supabase
    .from("produto")
    .select("id, codigo, nome, categoria, preco_centavos, estoque, foto_path")
    .eq("empresa_id", empresaId)
    .eq("ativo", true)
    .is("arquivado_em", null)
    .order("nome")
    .limit(2000);
  return (data ?? []).map((p) => ({ id: p.id, codigo: p.codigo, nome: p.nome, categoria: p.categoria, preco_centavos: p.preco_centavos, estoque: p.estoque, foto: urlFotoProduto(p.foto_path) }));
}

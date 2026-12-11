import "server-only";

import type { ClienteBalcao, ProdutoBalcao } from "@/components/venda/tipos";
import { urlFotoProduto } from "@/lib/arquivos";
import { supabaseServidor } from "@/lib/supabase/server";

/** Produtos ativos para a vitrine do balcão e do orçamento. */
export async function produtosDoBalcao(empresaId: string): Promise<ProdutoBalcao[]> {
  const supabase = await supabaseServidor();
  const { data } = await supabase
    .from("produto")
    .select("id, codigo, nome, categoria, preco_centavos, estoque, foto_path")
    .eq("empresa_id", empresaId)
    .eq("ativo", true)
    .is("arquivado_em", null)
    .order("nome")
    .limit(3000);
  return (data ?? []).map(({ foto_path, ...p }) => ({ ...p, foto_url: urlFotoProduto(foto_path) }));
}

export async function clienteDoBalcao(empresaId: string, id: string | undefined): Promise<ClienteBalcao | null> {
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await supabaseServidor();
  const { data } = await supabase.from("cliente").select("id, nome, telefone, email, cpf").eq("id", id).eq("empresa_id", empresaId).is("arquivado_em", null).maybeSingle();
  return data ?? null;
}

export async function venderSemEstoque(empresaId: string) {
  const supabase = await supabaseServidor();
  const { data } = await supabase.from("empresa").select("vender_sem_estoque").eq("id", empresaId).maybeSingle();
  return Boolean(data?.vender_sem_estoque);
}

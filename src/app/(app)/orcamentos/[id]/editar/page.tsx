import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { produtosDoBalcao } from "../../../vender/dados";
import { Cabecalho } from "@/components/cabecalho";
import { Balcao } from "@/components/venda/balcao";
import type { LinhaCarrinho } from "@/components/venda/tipos";
import { urlFotoProduto } from "@/lib/arquivos";
import { contextoComEmpresa } from "@/lib/contexto";
import { numeroComRevisao, pode, type FormaVenda } from "@/lib/dominio";
import { supabaseServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Editar orçamento" };

export default async function EditarOrcamento({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await contextoComEmpresa();
  if (!pode.montarOrcamento(ctx)) redirect(`/orcamentos/${id}`);
  const supabase = await supabaseServidor();
  const { data: o } = await supabase.from("orcamento").select("*, cliente:cliente_id(id, nome, telefone, email, cpf)").eq("id", id).eq("empresa_id", ctx.empresa.id).maybeSingle();
  if (!o) notFound();
  if (o.status !== "rascunho" || !o.atual) redirect(`/orcamentos/${id}`);

  const [produtos, { data: itens }] = await Promise.all([
    produtosDoBalcao(ctx.empresa.id),
    supabase.from("orcamento_item").select("id, produto_id, codigo, descricao, quantidade, preco_unitario_centavos, brinde, produto:produto_id(foto_path)").eq("orcamento_id", id).is("arquivado_em", null).order("ordem"),
  ]);
  const linhas: LinhaCarrinho[] = (itens ?? []).map((i) => {
    const p = (Array.isArray(i.produto) ? i.produto[0] : i.produto) as { foto_path: string | null } | null;
    return { chave: i.id, produto_id: i.produto_id, codigo: i.codigo, descricao: i.descricao, quantidade: i.quantidade, preco: i.preco_unitario_centavos, brinde: i.brinde, foto_url: urlFotoProduto(p?.foto_path) };
  });
  const cliente = Array.isArray(o.cliente) ? o.cliente[0] : o.cliente;
  const numero = numeroComRevisao(o.numero, o.revisao);

  return (
    <div>
      <Cabecalho titulo={`Editar ${numero}`} voltar={{ href: `/orcamentos/${id}`, rotulo: "Voltar ao orçamento" }} />
      <Balcao
        modo="orcamento"
        empresaId={ctx.empresa.id}
        produtos={produtos}
        venderSemEstoque
        clienteInicial={cliente}
        orcamento={{
          id: o.id,
          numero,
          linhas,
          ajustes: { descontoTipo: o.desconto_tipo, descontoCentavos: o.desconto_centavos, descontoPct: Number(o.desconto_pct), freteCentavos: o.frete_centavos, freteCortesia: o.frete_cortesia },
          forma: o.forma_pagamento as FormaVenda | null,
          parcelas: o.parcelas,
          validade: o.validade,
          obsCliente: o.observacoes_cliente ?? "",
          obsInternas: o.observacoes_internas ?? "",
        }}
        podeOrcar
        podeCadastrarCliente={pode.editarClientes(ctx)}
      />
    </div>
  );
}

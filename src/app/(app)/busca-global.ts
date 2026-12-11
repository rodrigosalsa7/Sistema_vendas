"use server";

import { obterContexto } from "@/lib/contexto";
import { dataCurta, diaSP, numeroComRevisao, pode } from "@/lib/dominio";
import { termoBusca } from "@/lib/erros-banco";
import { formatarCentavos, formatarTelefone, mascararCpf } from "@/lib/formatacao";
import { supabaseServidor } from "@/lib/supabase/server";
import { um } from "@/lib/utils";

export interface ItemBusca {
  tipo: "cliente" | "orcamento" | "venda" | "produto";
  id: string;
  titulo: string;
  detalhe: string;
  href: string;
}

/**
 * Busca da paleta (Ctrl+K): clientes, produtos (nome ou código), orçamentos e vendas (número ou cliente).
 * Respeita o perfil (e o banco aplica a mesma regra via RLS).
 */
export async function buscarGlobal(texto: string): Promise<ItemBusca[]> {
  const termo = termoBusca(texto);
  if (termo.length < 2) return [];
  const ctx = await obterContexto();
  if (!ctx.empresa) return [];
  const empresaId = ctx.empresa.id;
  const supabase = await supabaseServidor();
  const digitos = termo.replace(/\D/g, "");
  const porNumero = digitos.length >= 3 && digitos.length === termo.replace(/[.\-()\s]/g, "").length;
  const verValores = pode.verValores(ctx);

  const { data: clientes } = verValores
    ? await supabase
        .from("cliente")
        .select("id, nome, cpf, telefone")
        .eq("empresa_id", empresaId)
        .is("arquivado_em", null)
        .is("anonimizado_em", null)
        .or(porNumero ? `cpf.like.%${digitos}%,telefone.like.%${digitos}%` : `nome.ilike.%${termo}%`)
        .order("nome")
        .limit(20)
    : { data: [] };
  const idsClientes = (clientes ?? []).map((c) => c.id);
  const filtroCliente = idsClientes.length ? `,cliente_id.in.(${idsClientes.join(",")})` : "";

  const [produtos, orcamentos, vendas] = await Promise.all([
    supabase
      .from("produto")
      .select("id, codigo, nome, preco_centavos, estoque")
      .eq("empresa_id", empresaId)
      .is("arquivado_em", null)
      .or(`nome.ilike.%${termo}%,codigo.ilike.%${termo}%,categoria.ilike.%${termo}%`)
      .order("nome")
      .limit(6),
    verValores
      ? supabase
          .from("orcamento")
          .select("id, numero, revisao, status, valor_total_centavos, cliente:cliente_id(nome)")
          .eq("empresa_id", empresaId)
          .eq("atual", true)
          .is("arquivado_em", null)
          .or(`numero.ilike.%${termo}%${filtroCliente}`)
          .order("criado_em", { ascending: false })
          .limit(6)
      : Promise.resolve({ data: [] }),
    verValores
      ? supabase
          .from("venda_v")
          .select("id, numero, criado_em, status, valor_total_centavos, cliente_nome")
          .eq("empresa_id", empresaId)
          .is("arquivado_em", null)
          .or(`numero.ilike.%${termo}%,orcamento_numero.ilike.%${termo}%${filtroCliente}`)
          .order("criado_em", { ascending: false })
          .limit(6)
      : Promise.resolve({ data: [] }),
  ]);

  return [
    ...(clientes ?? []).slice(0, 5).map((c) => ({
      tipo: "cliente" as const,
      id: c.id,
      titulo: c.nome,
      detalhe: [formatarTelefone(c.telefone), c.cpf ? `CPF ${mascararCpf(c.cpf)}` : null].filter(Boolean).join(" · ") || "Cliente",
      href: `/clientes/${c.id}`,
    })),
    ...(produtos.data ?? []).map((p) => ({
      tipo: "produto" as const,
      id: p.id,
      titulo: p.nome,
      detalhe: [p.codigo, verValores || pode.editarProdutos(ctx) ? formatarCentavos(p.preco_centavos) : null, `${p.estoque} em estoque`].filter(Boolean).join(" · "),
      href: `/produtos/${p.id}`,
    })),
    ...((orcamentos.data ?? []) as { id: string; numero: string; revisao: number; valor_total_centavos: number; cliente: unknown }[]).map((o) => ({
      tipo: "orcamento" as const,
      id: o.id,
      titulo: `Orçamento ${numeroComRevisao(o.numero, o.revisao)}`,
      detalhe: [um(o.cliente as { nome: string } | null)?.nome, formatarCentavos(o.valor_total_centavos)].filter(Boolean).join(" · "),
      href: `/orcamentos/${o.id}`,
    })),
    ...((vendas.data ?? []) as { id: string; numero: string; criado_em: string; status: string; valor_total_centavos: number; cliente_nome: string | null }[]).map((v) => ({
      tipo: "venda" as const,
      id: v.id,
      titulo: `Venda ${v.numero}`,
      detalhe: [v.cliente_nome ?? "Consumidor", dataCurta(diaSP(v.criado_em)), formatarCentavos(v.valor_total_centavos), v.status === "cancelada" ? "cancelada" : null].filter(Boolean).join(" · "),
      href: `/vendas/${v.id}`,
    })),
  ];
}

import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { registrarEvento } from "@/lib/auditoria";
import { contextoComEmpresa } from "@/lib/contexto";
import { FORMAS_PAGAMENTO, FORMAS_VENDA, NOME_STATUS_ORCAMENTO, diaSP, numeroComRevisao, pode, type StatusOrcamento } from "@/lib/dominio";
import { supabaseServidor } from "@/lib/supabase/server";

const formaVenda = (f: string | null) => (f ? (FORMAS_VENDA as Record<string, string>)[f] ?? f : "");
const formaPagamento = (f: string) => (FORMAS_PAGAMENTO as Record<string, string>)[f] ?? f;
const reais = (c: number | null | undefined) => (c ?? 0) / 100;

/**
 * Histórico do cliente.
 * ?formato=xlsx → planilha (compras, itens, orçamentos, pagamentos) para conferir ou mandar ao cliente.
 * Sem formato → JSON completo com os dados pessoais (pedido do titular, LGPD art. 18).
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await contextoComEmpresa();
  if (!pode.verClientes(ctx)) return new NextResponse("Sem permissão.", { status: 403 });
  const excel = new URL(req.url).searchParams.get("formato") === "xlsx";
  const supabase = await supabaseServidor();
  const { data: cliente } = await supabase
    .from("cliente")
    .select("id, nome, cpf, data_nascimento, telefone, email, instagram, cep, logradouro, numero, complemento, bairro, cidade, uf, observacoes, consentimento_lgpd, consentimento_em, anonimizado_em, criado_em, atualizado_em")
    .eq("id", id)
    .eq("empresa_id", ctx.empresa.id)
    .maybeSingle();
  if (!cliente) return new NextResponse("Cliente não encontrado.", { status: 404 });

  const [{ data: vendas }, { data: orcamentos }] = await Promise.all([
    supabase
      .from("venda")
      .select("id, numero, criado_em, status, status_financeiro, forma_pagamento, parcelas, quantidade_itens, subtotal_centavos, desconto_aplicado_centavos, frete_centavos, frete_cortesia, valor_total_centavos, valor_pago_centavos, saldo_centavos, observacoes, motivo_cancelamento")
      .eq("cliente_id", id)
      .is("arquivado_em", null)
      .order("criado_em"),
    supabase
      .from("orcamento")
      .select("numero, revisao, status, validade, criado_em, quantidade_itens, subtotal_centavos, desconto_aplicado_centavos, frete_cobrado_centavos, valor_total_centavos, observacoes_cliente")
      .eq("cliente_id", id)
      .is("arquivado_em", null)
      .order("criado_em"),
  ]);
  const ids = (vendas ?? []).map((v) => v.id);
  const numeroVenda = new Map((vendas ?? []).map((v) => [v.id, v.numero]));
  const [{ data: itens }, { data: pagamentos }] = ids.length
    ? await Promise.all([
        supabase.from("venda_item").select("venda_id, codigo, descricao, quantidade, preco_unitario_centavos, brinde, ordem").in("venda_id", ids).order("ordem"),
        supabase.from("pagamento").select("venda_id, data, valor_centavos, forma, parcelas_cartao, pagador_nome, pagador_cpf, estornado, motivo_estorno").in("venda_id", ids).order("data"),
      ])
    : [{ data: [] }, { data: [] }];

  await registrarEvento({ acao: "exportar_dados_pessoais", usuarioId: ctx.usuario.id, empresaId: ctx.empresa.id, tabela: "cliente", registroId: id, depois: { formato: excel ? "xlsx" : "json" } });

  const base = `cliente-${cliente.nome.normalize("NFD").replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-").toLowerCase().slice(0, 40) || id.slice(0, 8)}`;

  if (!excel) {
    const conteudo = {
      gerado_em: new Date().toISOString(),
      empresa: ctx.empresa.nome_fantasia,
      observacao: "Valores em centavos. Dados exportados a pedido do titular (LGPD, art. 18).",
      cliente,
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      compras: (vendas ?? []).map(({ id: _id, ...v }) => ({ ...v, itens: (itens ?? []).filter((i) => i.venda_id === _id).map(({ venda_id: _v, ...i }) => i) })),
      orcamentos,
      pagamentos: (pagamentos ?? []).map(({ venda_id, ...p }) => ({ venda: numeroVenda.get(venda_id), ...p })),
    };
    return new NextResponse(JSON.stringify(conteudo, null, 2), {
      headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="${base}.json"`, "Cache-Control": "no-store" },
    });
  }

  const livro = new ExcelJS.Workbook();
  livro.creator = ctx.empresa.nome_fantasia;
  const dinheiro = '"R$" #,##0.00';
  const aba = (nome: string, colunas: { titulo: string; chave: string; largura?: number; dinheiro?: boolean }[], linhas: Record<string, unknown>[]) => {
    const s = livro.addWorksheet(nome);
    s.columns = colunas.map((c) => ({ header: c.titulo, key: c.chave, width: c.largura ?? 16, style: c.dinheiro ? { numFmt: dinheiro } : {} }));
    s.getRow(1).font = { bold: true };
    s.views = [{ state: "frozen", ySplit: 1 }];
    linhas.forEach((l) => s.addRow(l));
  };

  aba(
    "Compras",
    [
      { titulo: "Venda", chave: "numero", largura: 18 },
      { titulo: "Data", chave: "data", largura: 12 },
      { titulo: "Situação", chave: "situacao", largura: 14 },
      { titulo: "Forma", chave: "forma", largura: 16 },
      { titulo: "Itens", chave: "itens", largura: 8 },
      { titulo: "Subtotal", chave: "subtotal", dinheiro: true },
      { titulo: "Desconto", chave: "desconto", dinheiro: true },
      { titulo: "Frete", chave: "frete", dinheiro: true },
      { titulo: "Total", chave: "total", dinheiro: true },
      { titulo: "Pago", chave: "pago", dinheiro: true },
      { titulo: "Saldo", chave: "saldo", dinheiro: true },
      { titulo: "Observações", chave: "obs", largura: 40 },
    ],
    (vendas ?? []).map((v) => ({
      numero: v.numero,
      data: diaSP(v.criado_em).split("-").reverse().join("/"),
      situacao: v.status === "cancelada" ? "Cancelada" : v.status_financeiro === "quitado" ? "Quitada" : v.status_financeiro === "parcial" ? "Pago em parte" : "A receber",
      forma: `${formaVenda(v.forma_pagamento)}${v.parcelas > 1 ? ` ${v.parcelas}x` : ""}`,
      itens: v.quantidade_itens,
      subtotal: reais(v.subtotal_centavos),
      desconto: reais(v.desconto_aplicado_centavos),
      frete: v.frete_cortesia ? 0 : reais(v.frete_centavos),
      total: reais(v.valor_total_centavos),
      pago: reais(v.valor_pago_centavos),
      saldo: v.status === "cancelada" ? 0 : reais(Math.max(v.saldo_centavos, 0)),
      obs: v.status === "cancelada" ? `Cancelada: ${v.motivo_cancelamento ?? ""}` : (v.observacoes ?? ""),
    })),
  );

  aba(
    "Itens comprados",
    [
      { titulo: "Venda", chave: "venda", largura: 18 },
      { titulo: "Código", chave: "codigo", largura: 10 },
      { titulo: "Produto", chave: "descricao", largura: 36 },
      { titulo: "Qtd.", chave: "quantidade", largura: 8 },
      { titulo: "Preço unit.", chave: "preco", dinheiro: true },
      { titulo: "Total", chave: "total", dinheiro: true },
      { titulo: "Brinde", chave: "brinde", largura: 8 },
    ],
    (itens ?? []).map((i) => ({
      venda: numeroVenda.get(i.venda_id),
      codigo: i.codigo ?? "",
      descricao: i.descricao,
      quantidade: i.quantidade,
      preco: reais(i.preco_unitario_centavos),
      total: i.brinde ? 0 : reais(i.quantidade * i.preco_unitario_centavos),
      brinde: i.brinde ? "Sim" : "",
    })),
  );

  aba(
    "Orçamentos",
    [
      { titulo: "Orçamento", chave: "numero", largura: 20 },
      { titulo: "Data", chave: "data", largura: 12 },
      { titulo: "Validade", chave: "validade", largura: 12 },
      { titulo: "Situação", chave: "situacao", largura: 12 },
      { titulo: "Itens", chave: "itens", largura: 8 },
      { titulo: "Subtotal", chave: "subtotal", dinheiro: true },
      { titulo: "Desconto", chave: "desconto", dinheiro: true },
      { titulo: "Frete", chave: "frete", dinheiro: true },
      { titulo: "Total", chave: "total", dinheiro: true },
    ],
    (orcamentos ?? []).map((o) => ({
      numero: numeroComRevisao(o.numero, o.revisao),
      data: diaSP(o.criado_em).split("-").reverse().join("/"),
      validade: o.validade ? o.validade.split("-").reverse().join("/") : "",
      situacao: NOME_STATUS_ORCAMENTO[o.status as StatusOrcamento] ?? o.status,
      itens: o.quantidade_itens,
      subtotal: reais(o.subtotal_centavos),
      desconto: reais(o.desconto_aplicado_centavos),
      frete: reais(o.frete_cobrado_centavos),
      total: reais(o.valor_total_centavos),
    })),
  );

  aba(
    "Pagamentos",
    [
      { titulo: "Data", chave: "data", largura: 12 },
      { titulo: "Venda", chave: "venda", largura: 18 },
      { titulo: "Forma", chave: "forma", largura: 16 },
      { titulo: "Valor", chave: "valor", dinheiro: true },
      { titulo: "Quem pagou", chave: "pagador", largura: 28 },
      { titulo: "Situação", chave: "situacao", largura: 30 },
    ],
    (pagamentos ?? []).map((p) => ({
      data: p.data.split("-").reverse().join("/"),
      venda: numeroVenda.get(p.venda_id),
      forma: `${formaPagamento(p.forma)}${p.parcelas_cartao > 1 ? ` ${p.parcelas_cartao}x` : ""}`,
      valor: reais(p.valor_centavos),
      pagador: p.pagador_nome,
      situacao: p.estornado ? `Estornado: ${p.motivo_estorno ?? ""}` : "Recebido",
    })),
  );

  const buffer = await livro.xlsx.writeBuffer();
  return new NextResponse(buffer as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${base}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}

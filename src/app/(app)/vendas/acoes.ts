"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { registrarEvento } from "@/lib/auditoria";
import { valorPorExtenso } from "@/lib/calculos";
import { contextoComEmpresa } from "@/lib/contexto";
import { pode } from "@/lib/dominio";
import { errosPorCampo, falhaDoBanco } from "@/lib/erros-banco";
import { supabaseServidor } from "@/lib/supabase/server";
import type { Resultado } from "@/lib/tipos";
import { esquemaPagamento, type PagamentoEntrada } from "@/lib/validacao";

function atualizarTelas(vendaId?: string | null) {
  if (vendaId) revalidatePath(`/vendas/${vendaId}`);
  for (const p of ["/vendas", "/receber", "/caixa", "/recibos", "/inicio", "/produtos", "/clientes"]) revalidatePath(p);
}

// ---------------------------------------------------------------------------
// Balcão (PDV)
// ---------------------------------------------------------------------------
const esquemaVenda = z.object({
  cliente_id: z.string().nullable(),
  itens: z
    .array(z.object({ produto_id: z.string().min(1), quantidade: z.number().int().positive(), brinde: z.boolean(), preco_unitario_centavos: z.number().int().min(0) }))
    .min(1, "Adicione pelo menos um produto."),
  desconto_tipo: z.enum(["reais", "pct"]),
  desconto_centavos: z.number().int().min(0),
  desconto_pct: z.number().min(0).max(100),
  frete_centavos: z.number().int().min(0),
  frete_cortesia: z.boolean(),
  forma: z.enum(["pix", "dinheiro", "debito", "credito", "transferencia", "a_prazo"], "Escolha a forma de pagamento."),
  parcelas: z.number().int().min(1).max(24),
  taxa_pct: z.number().min(0).max(99.99),
  troco_centavos: z.number().int().min(0),
  primeiro_vencimento: z.string().nullable(),
  observacoes: z.string().max(1000).nullable(),
  emitir_recibo: z.boolean(),
});
export type VendaBalcao = z.input<typeof esquemaVenda>;

export async function registrarVendaBalcao(entrada: VendaBalcao): Promise<Resultado<{ vendaId: string; reciboId: string | null }>> {
  const ctx = await contextoComEmpresa();
  if (!pode.vender(ctx)) return { ok: false, erro: "Seu perfil não registra vendas." };
  const dados = esquemaVenda.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: dados.error.issues[0]?.message ?? "Confira a venda." };
  const { emitir_recibo, ...resto } = dados.data;
  const supabase = await supabaseServidor();
  const { data, error } = await supabase.rpc("registrar_venda", { p_empresa: ctx.empresa.id, p_dados: resto });
  if (error) return falhaDoBanco(error, "Não foi possível registrar a venda.");
  const r = data as { venda_id: string; pagamento_id: string | null };
  let reciboId: string | null = null;
  if (emitir_recibo && r.pagamento_id) {
    const e = await emitirRecibo(r.pagamento_id);
    if (e.ok) reciboId = e.dados?.id ?? null;
  }
  atualizarTelas(r.venda_id);
  return { ok: true, dados: { vendaId: r.venda_id, reciboId }, mensagem: "Venda registrada." };
}

// ---------------------------------------------------------------------------
// Plano de recebimento (parcelas combinadas)
// ---------------------------------------------------------------------------
const esquemaPlano = z.object({
  forma: z.enum(["pix", "credito", "debito", "dinheiro", "transferencia", "a_prazo"]),
  parcelas: z.number().int().min(1).max(24),
  previstas: z
    .array(z.object({ vencimento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida."), valor: z.number().int().positive("Parcela sem valor."), forma: z.string().nullable() }))
    .max(24),
});

export async function definirPlano(vendaId: string, plano: z.input<typeof esquemaPlano>): Promise<Resultado> {
  const ctx = await contextoComEmpresa();
  if (!pode.receber(ctx)) return { ok: false, erro: "Seu perfil não define pagamentos." };
  const dados = esquemaPlano.safeParse(plano);
  if (!dados.success) return { ok: false, erro: dados.error.issues[0]?.message ?? "Confira o plano." };
  const supabase = await supabaseServidor();
  const { error } = await supabase.rpc("definir_plano_pagamento", { p_venda: vendaId, p_forma: dados.data.forma, p_parcelas: dados.data.parcelas, p_previstas: dados.data.previstas });
  if (error) return falhaDoBanco(error);
  atualizarTelas(vendaId);
  return { ok: true, mensagem: "Parcelas salvas." };
}

// ---------------------------------------------------------------------------
// Pagamentos e recibos
// ---------------------------------------------------------------------------
export async function registrarPagamento(entrada: PagamentoEntrada, emitir: boolean): Promise<Resultado<{ pagamentoId: string; reciboId: string | null }>> {
  const ctx = await contextoComEmpresa();
  if (!pode.receber(ctx)) return { ok: false, erro: "Seu perfil não registra pagamentos." };
  const dados = esquemaPagamento.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: "Confira os campos destacados.", campos: errosPorCampo(dados.error.issues) };
  const supabase = await supabaseServidor();
  const { data: p, error } = await supabase.from("pagamento").insert({ ...dados.data, empresa_id: ctx.empresa.id }).select("id").single();
  if (error) {
    const f = falhaDoBanco(error);
    if (/justificativa/i.test(f.erro)) return { ...f, campos: { justificativa_excedente: f.erro } };
    return f;
  }
  let reciboId: string | null = null;
  if (emitir) {
    const r = await emitirRecibo(p.id);
    if (r.ok) reciboId = r.dados?.id ?? null;
  }
  atualizarTelas(dados.data.venda_id);
  return { ok: true, dados: { pagamentoId: p.id, reciboId }, mensagem: reciboId ? "Pagamento registrado e recibo emitido." : "Pagamento registrado." };
}

export async function emitirRecibo(pagamentoId: string): Promise<Resultado<{ id: string }>> {
  const ctx = await contextoComEmpresa();
  if (!pode.receber(ctx)) return { ok: false, erro: "Sem permissão para emitir recibos." };
  const supabase = await supabaseServidor();
  const { data: existente } = await supabase.from("recibo").select("id").eq("pagamento_id", pagamentoId).is("arquivado_em", null).maybeSingle();
  if (existente) return { ok: true, dados: { id: existente.id } };
  const { data: p } = await supabase.from("pagamento").select("id, venda_id, valor_centavos, pagador_nome, pagador_cpf, estornado").eq("id", pagamentoId).eq("empresa_id", ctx.empresa.id).maybeSingle();
  if (!p) return { ok: false, erro: "Pagamento não encontrado." };
  if (p.estornado) return { ok: false, erro: "Pagamento estornado não gera recibo." };
  const { data, error } = await supabase
    .from("recibo")
    .insert({ empresa_id: ctx.empresa.id, pagamento_id: p.id, venda_id: p.venda_id, pagador_nome: p.pagador_nome, pagador_cpf: p.pagador_cpf, valor_extenso: valorPorExtenso(p.valor_centavos) })
    .select("id")
    .single();
  if (error) return falhaDoBanco(error);
  atualizarTelas(p.venda_id);
  return { ok: true, dados: { id: data.id }, mensagem: "Recibo emitido." };
}

export async function estornarPagamento(pagamentoId: string, motivo: string): Promise<Resultado> {
  const ctx = await contextoComEmpresa();
  if (!pode.estornar(ctx)) return { ok: false, erro: "Só Administrador, Gerente e Financeiro estornam." };
  const supabase = await supabaseServidor();
  const { data: p } = await supabase.from("pagamento").select("venda_id").eq("id", pagamentoId).eq("empresa_id", ctx.empresa.id).maybeSingle();
  const { error } = await supabase.rpc("estornar_pagamento", { p_pagamento: pagamentoId, p_motivo: motivo });
  if (error) return falhaDoBanco(error);
  atualizarTelas(p?.venda_id);
  return { ok: true, mensagem: "Pagamento estornado. O caixa e o saldo foram ajustados." };
}

// ---------------------------------------------------------------------------
// Venda
// ---------------------------------------------------------------------------
export async function quitarVenda(vendaId: string, motivo: string): Promise<Resultado> {
  const ctx = await contextoComEmpresa();
  if (!pode.quitarVenda(ctx)) return { ok: false, erro: "Só Administrador e Gerente marcam como quitada." };
  const supabase = await supabaseServidor();
  const { error } = await supabase.rpc("quitar_venda", { p_venda: vendaId, p_motivo: motivo });
  if (error) return falhaDoBanco(error);
  atualizarTelas(vendaId);
  return { ok: true, mensagem: "Venda marcada como quitada." };
}

export async function cancelarVenda(vendaId: string, entrada: { motivo: string; devolucao: number; forma: string | null }): Promise<Resultado> {
  const ctx = await contextoComEmpresa();
  if (!pode.cancelarVenda(ctx)) return { ok: false, erro: "Só Administrador e Gerente cancelam vendas." };
  const supabase = await supabaseServidor();
  const { error } = await supabase.rpc("cancelar_venda", { p_venda: vendaId, p_motivo: entrada.motivo, p_devolucao: entrada.devolucao, p_forma: entrada.forma });
  if (error) return falhaDoBanco(error);
  atualizarTelas(vendaId);
  return { ok: true, mensagem: "Venda cancelada. Os produtos voltaram para o estoque." };
}

export async function salvarObservacoes(vendaId: string, observacoes: string): Promise<Resultado> {
  const ctx = await contextoComEmpresa();
  if (!pode.vender(ctx)) return { ok: false, erro: "Seu perfil não altera vendas." };
  const supabase = await supabaseServidor();
  const { error } = await supabase.from("venda").update({ observacoes: observacoes.trim() || null }).eq("id", vendaId).eq("empresa_id", ctx.empresa.id);
  if (error) return falhaDoBanco(error);
  revalidatePath(`/vendas/${vendaId}`);
  return { ok: true, mensagem: "Observações salvas." };
}

// ---------------------------------------------------------------------------
// Recibo: assinatura do pagador na tela
// ---------------------------------------------------------------------------
export async function salvarAssinatura(reciboId: string, pngBase64: string): Promise<Resultado> {
  const ctx = await contextoComEmpresa();
  if (!pode.receber(ctx)) return { ok: false, erro: "Sem permissão." };
  const bytes = Buffer.from(pngBase64.replace(/^data:image\/png;base64,/, ""), "base64");
  if (bytes.length < 200 || bytes.length > 500_000) return { ok: false, erro: "Assinatura inválida." };
  const supabase = await supabaseServidor();
  const { data: r } = await supabase.from("recibo").select("id, assinatura_path").eq("id", reciboId).eq("empresa_id", ctx.empresa.id).maybeSingle();
  if (!r) return { ok: false, erro: "Recibo não encontrado." };
  if (r.assinatura_path) return { ok: false, erro: "Este recibo já foi assinado." };
  const caminho = `${ctx.empresa.id}/recibo-${reciboId}.png`;
  const envio = await supabase.storage.from("assinaturas").upload(caminho, bytes, { contentType: "image/png", upsert: false });
  if (envio.error) return { ok: false, erro: "Não consegui guardar a assinatura. Tente de novo." };
  const { error } = await supabase.from("recibo").update({ assinatura_path: caminho }).eq("id", reciboId);
  if (error) return falhaDoBanco(error);
  await registrarEvento({ acao: "recibo_assinado", usuarioId: ctx.usuario.id, empresaId: ctx.empresa.id, tabela: "recibo", registroId: reciboId });
  revalidatePath(`/recibos/${reciboId}`);
  return { ok: true, mensagem: "Assinatura registrada." };
}

// ---------------------------------------------------------------------------
// Cliente rápido (no balcão, sem sair da venda)
// ---------------------------------------------------------------------------
export interface ClienteRapido {
  id: string;
  nome: string;
  telefone: string | null;
  email: string | null;
  cpf: string | null;
}

export async function cadastrarClienteRapido(nome: string, telefone: string): Promise<Resultado<ClienteRapido>> {
  const ctx = await contextoComEmpresa();
  if (!pode.editarClientes(ctx)) return { ok: false, erro: "Seu perfil não cadastra clientes." };
  const n = nome.trim();
  if (n.length < 2) return { ok: false, erro: "Informe o nome do cliente." };
  const t = telefone.replace(/\D/g, "");
  if (t && (t.length < 10 || t.length > 11)) return { ok: false, erro: "Telefone com DDD (10 ou 11 números)." };
  const supabase = await supabaseServidor();
  const { data, error } = await supabase
    .from("cliente")
    .insert({ empresa_id: ctx.empresa.id, nome: n, telefone: t || null })
    .select("id, nome, telefone, email, cpf")
    .single();
  if (error) return falhaDoBanco(error);
  revalidatePath("/clientes");
  return { ok: true, dados: data as ClienteRapido, mensagem: "Cliente cadastrado." };
}

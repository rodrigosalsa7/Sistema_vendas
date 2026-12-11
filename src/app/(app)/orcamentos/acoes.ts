"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { registrarEvento } from "@/lib/auditoria";
import { contextoComEmpresa } from "@/lib/contexto";
import { pode } from "@/lib/dominio";
import { falhaDoBanco } from "@/lib/erros-banco";
import { supabaseServidor } from "@/lib/supabase/server";
import type { Resultado } from "@/lib/tipos";

async function exigirMontador() {
  const ctx = await contextoComEmpresa();
  if (!pode.montarOrcamento(ctx)) throw new Error("SEM_PERMISSAO");
  return ctx;
}

function semPermissao(e: unknown): { ok: false; erro: string } {
  if (e instanceof Error && e.message === "SEM_PERMISSAO") return { ok: false, erro: "Seu perfil não monta orçamentos." };
  throw e;
}

function atualizarTelas(id?: string) {
  if (id) revalidatePath(`/orcamentos/${id}`);
  revalidatePath("/orcamentos");
  revalidatePath("/inicio");
  revalidatePath("/clientes");
}

const esquemaOrcamento = z.object({
  cliente_id: z.string().uuid("Escolha o cliente do orçamento."),
  itens: z
    .array(
      z.object({
        produto_id: z.string().uuid().nullable(),
        descricao: z.string().trim().min(1).max(200),
        quantidade: z.number().int().positive("Quantidade inválida."),
        preco_unitario_centavos: z.number().int().min(0),
        brinde: z.boolean(),
      }),
    )
    .min(1, "Adicione pelo menos um produto.")
    .max(200),
  desconto_tipo: z.enum(["reais", "pct"]),
  desconto_centavos: z.number().int().min(0),
  desconto_pct: z.number().min(0).max(100),
  frete_centavos: z.number().int().min(0),
  frete_cortesia: z.boolean(),
  forma_pagamento: z.enum(["pix", "dinheiro", "debito", "credito", "transferencia", "a_prazo"]).nullable(),
  parcelas: z.number().int().min(1).max(12),
  validade: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  observacoes_cliente: z.string().max(2000).nullable(),
  observacoes_internas: z.string().max(2000).nullable(),
});
export type OrcamentoEntrada = z.input<typeof esquemaOrcamento>;

/** Cria (sem id) ou regrava um rascunho inteiro: cabeçalho + itens. */
export async function salvarOrcamento(id: string | null, entrada: OrcamentoEntrada): Promise<Resultado<{ id: string }>> {
  try {
    const ctx = await exigirMontador();
    const dados = esquemaOrcamento.safeParse(entrada);
    if (!dados.success) return { ok: false, erro: dados.error.issues[0]?.message ?? "Confira o orçamento." };
    const { itens, ...cab } = dados.data;
    const cabecalho = {
      ...cab,
      observacoes_cliente: cab.observacoes_cliente?.trim() || null,
      observacoes_internas: cab.observacoes_internas?.trim() || null,
    };
    const supabase = await supabaseServidor();
    let orcamentoId = id;

    if (!orcamentoId) {
      const { data: numero, error: erroNumero } = await supabase.rpc("proximo_numero", { p_empresa: ctx.empresa.id, p_tipo: "ORC" });
      if (erroNumero) return falhaDoBanco(erroNumero);
      const { validade, ...semValidade } = cabecalho;
      const { data, error } = await supabase
        .from("orcamento")
        .insert({ ...semValidade, ...(validade ? { validade } : {}), empresa_id: ctx.empresa.id, numero })
        .select("id")
        .single();
      if (error) return falhaDoBanco(error);
      orcamentoId = data.id as string;
    } else {
      const { data: atual } = await supabase.from("orcamento").select("status").eq("id", orcamentoId).eq("empresa_id", ctx.empresa.id).maybeSingle();
      if (!atual) return { ok: false, erro: "Orçamento não encontrado." };
      if (atual.status !== "rascunho") return { ok: false, erro: "Este orçamento já foi enviado. Crie uma nova revisão para alterar." };
      const { error } = await supabase.from("orcamento").update(cabecalho).eq("id", orcamentoId);
      if (error) return falhaDoBanco(error);
      const apagar = await supabase.from("orcamento_item").delete().eq("orcamento_id", orcamentoId);
      if (apagar.error) return falhaDoBanco(apagar.error);
    }

    const { error: erroItens } = await supabase.from("orcamento_item").insert(
      itens.map((i, n) => ({ ...i, empresa_id: ctx.empresa.id, orcamento_id: orcamentoId, ordem: n })),
    );
    if (erroItens) return falhaDoBanco(erroItens);
    // Recalcula os totais com os itens gravados.
    await supabase.from("orcamento").update({ desconto_tipo: cab.desconto_tipo }).eq("id", orcamentoId);

    atualizarTelas(orcamentoId);
    return { ok: true, dados: { id: orcamentoId }, mensagem: id ? "Orçamento salvo." : "Orçamento criado." };
  } catch (e) {
    return semPermissao(e);
  }
}

export async function marcarEnviado(id: string): Promise<Resultado> {
  try {
    const ctx = await exigirMontador();
    const supabase = await supabaseServidor();
    const { data: o } = await supabase.from("orcamento").select("status, valor_total_centavos, quantidade_itens").eq("id", id).eq("empresa_id", ctx.empresa.id).maybeSingle();
    if (!o) return { ok: false, erro: "Orçamento não encontrado." };
    if (o.status !== "rascunho") return { ok: true };
    if (o.quantidade_itens <= 0) return { ok: false, erro: "O orçamento está sem itens." };
    const { error } = await supabase.from("orcamento").update({ status: "enviado", enviado_em: new Date().toISOString() }).eq("id", id);
    if (error) return falhaDoBanco(error);
    atualizarTelas(id);
    return { ok: true, mensagem: "Marcado como enviado. Para mudar algo agora, crie uma nova revisão." };
  } catch (e) {
    return semPermissao(e);
  }
}

export async function marcarRecusado(id: string, motivo: string): Promise<Resultado> {
  try {
    const ctx = await exigirMontador();
    if (motivo.trim().length < 3) return { ok: false, erro: "Informe o motivo da recusa." };
    const supabase = await supabaseServidor();
    const { error } = await supabase.from("orcamento").update({ status: "recusado", motivo_recusa: motivo.trim() }).eq("id", id).eq("empresa_id", ctx.empresa.id);
    if (error) return falhaDoBanco(error);
    atualizarTelas(id);
    return { ok: true, mensagem: "Orçamento marcado como recusado." };
  } catch (e) {
    return semPermissao(e);
  }
}

/** Nova revisão (R+1) ou duplicar como orçamento novo. */
export async function copiarOrcamento(id: string, modo: "revisao" | "duplicar"): Promise<Resultado<{ id: string }>> {
  try {
    const ctx = await exigirMontador();
    const supabase = await supabaseServidor();
    const { data, error } = await supabase.rpc("copiar_orcamento", { p_origem: id, p_novo_numero: modo === "duplicar" });
    if (error) return falhaDoBanco(error);
    await registrarEvento({ acao: modo === "duplicar" ? "orcamento_duplicado" : "revisao_criada", usuarioId: ctx.usuario.id, empresaId: ctx.empresa.id, tabela: "orcamento", registroId: data as string, depois: { origem: id } });
    atualizarTelas();
    return { ok: true, dados: { id: data as string }, mensagem: modo === "duplicar" ? "Orçamento duplicado." : "Nova revisão criada." };
  } catch (e) {
    return semPermissao(e);
  }
}

export async function atualizarPrecos(id: string): Promise<Resultado> {
  try {
    await exigirMontador();
    const supabase = await supabaseServidor();
    const { error } = await supabase.rpc("atualizar_precos_orcamento", { p_orcamento: id });
    if (error) return falhaDoBanco(error);
    atualizarTelas(id);
    return { ok: true, mensagem: "Preços atualizados com o cadastro de produtos." };
  } catch (e) {
    return semPermissao(e);
  }
}

/** O cliente aprovou: vira venda, baixa o estoque e abre a venda para receber. */
export async function aprovarOrcamento(id: string): Promise<Resultado<{ vendaId: string }>> {
  try {
    await exigirMontador();
    const supabase = await supabaseServidor();
    const { data, error } = await supabase.rpc("aprovar_orcamento", { p_orcamento: id });
    if (error) return falhaDoBanco(error);
    atualizarTelas(id);
    for (const p of ["/vendas", "/produtos", "/receber"]) revalidatePath(p);
    return { ok: true, dados: { vendaId: data as string }, mensagem: "Orçamento aprovado. A venda foi gerada." };
  } catch (e) {
    return semPermissao(e);
  }
}

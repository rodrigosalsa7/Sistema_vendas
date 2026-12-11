"use server";

import { revalidatePath } from "next/cache";
import { contextoComEmpresa } from "@/lib/contexto";
import { pode } from "@/lib/dominio";
import { errosPorCampo, falhaDoBanco } from "@/lib/erros-banco";
import { supabaseServidor } from "@/lib/supabase/server";
import type { Resultado } from "@/lib/tipos";
import { esquemaProduto, type ProdutoEntrada } from "@/lib/validacao";

function atualizarTelas(id?: string) {
  if (id) revalidatePath(`/produtos/${id}`);
  revalidatePath("/produtos");
  revalidatePath("/vender");
  revalidatePath("/catalogos");
  revalidatePath("/inicio");
}

function erroDeCodigo(erro: { code?: string; message?: string }) {
  if (erro.code === "23505") return { ok: false as const, erro: "Já existe um produto com este código.", campos: { codigo: "Código já usado em outro produto." } };
  return falhaDoBanco(erro);
}

/** Cadastra o produto. Código em branco → o banco gera o próximo (0001, 0002…). O estoque inicial vira movimentação. */
export async function criarProduto(entrada: ProdutoEntrada): Promise<Resultado<{ id: string; codigo: string }>> {
  const ctx = await contextoComEmpresa();
  if (!pode.editarProdutos(ctx)) return { ok: false, erro: "Seu perfil não cadastra produtos." };
  const dados = esquemaProduto.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: "Confira os campos destacados.", campos: errosPorCampo(dados.error.issues) };
  const { custo_centavos, estoque_inicial, ...resto } = dados.data;
  const supabase = await supabaseServidor();
  const { data, error } = await supabase
    .from("produto")
    .insert({ ...resto, empresa_id: ctx.empresa.id, estoque: estoque_inicial })
    .select("id, codigo")
    .single();
  if (error) return erroDeCodigo(error);
  if (custo_centavos !== null && custo_centavos > 0 && pode.verCusto(ctx)) {
    const c = await supabase.from("produto_custo").update({ custo_centavos }).eq("produto_id", data.id);
    if (c.error) return { ok: true, dados: data, mensagem: `Produto ${data.codigo} cadastrado, mas o custo não foi salvo.` };
  }
  atualizarTelas();
  return { ok: true, dados: data, mensagem: `Produto ${data.codigo} cadastrado.` };
}

/** Edita os dados do produto. O estoque não muda aqui (só por entrada ou ajuste). */
export async function salvarProduto(id: string, entrada: ProdutoEntrada): Promise<Resultado<{ id: string; codigo: string }>> {
  const ctx = await contextoComEmpresa();
  if (!pode.editarProdutos(ctx)) return { ok: false, erro: "Seu perfil não altera produtos." };
  const dados = esquemaProduto.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: "Confira os campos destacados.", campos: errosPorCampo(dados.error.issues) };
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { custo_centavos, estoque_inicial, codigo, ...resto } = dados.data;
  const supabase = await supabaseServidor();
  const { data, error } = await supabase
    .from("produto")
    .update({ ...resto, ...(codigo ? { codigo } : {}) })
    .eq("id", id)
    .eq("empresa_id", ctx.empresa.id)
    .select("id, codigo")
    .single();
  if (error) return erroDeCodigo(error);
  if (custo_centavos !== null && pode.verCusto(ctx)) {
    const c = await supabase.from("produto_custo").upsert({ produto_id: id, empresa_id: ctx.empresa.id, custo_centavos });
    if (c.error) return falhaDoBanco(c.error, "Produto salvo, mas o custo não foi atualizado.");
  }
  atualizarTelas(id);
  return { ok: true, dados: data, mensagem: "Produto salvo." };
}

export async function alternarAtivo(id: string, ativo: boolean): Promise<Resultado> {
  const ctx = await contextoComEmpresa();
  if (!pode.editarProdutos(ctx)) return { ok: false, erro: "Seu perfil não altera produtos." };
  const supabase = await supabaseServidor();
  const { error } = await supabase.from("produto").update({ ativo }).eq("id", id).eq("empresa_id", ctx.empresa.id);
  if (error) return falhaDoBanco(error);
  atualizarTelas(id);
  return { ok: true, mensagem: ativo ? "Produto reativado: volta a aparecer no balcão." : "Produto desativado: some do balcão e dos catálogos." };
}

/**
 * Entrada de mercadoria (soma) ou ajuste. No ajuste informa-se a quantidade contada na prateleira;
 * a diferença para o saldo atual vira a movimentação.
 */
export async function movimentar(produtoId: string, entrada: { tipo: "entrada" | "ajuste"; quantidade: number; motivo: string }): Promise<Resultado<{ saldo: number }>> {
  const ctx = await contextoComEmpresa();
  if (!pode.movimentarEstoque(ctx)) return { ok: false, erro: "Seu perfil não movimenta estoque." };
  if (!Number.isInteger(entrada.quantidade) || entrada.quantidade < 0 || entrada.quantidade > 1_000_000) return { ok: false, erro: "Quantidade inválida." };
  const supabase = await supabaseServidor();
  let quantidade = entrada.quantidade;
  if (entrada.tipo === "ajuste") {
    const { data: p } = await supabase.from("produto").select("estoque").eq("id", produtoId).eq("empresa_id", ctx.empresa.id).maybeSingle();
    if (!p) return { ok: false, erro: "Produto não encontrado." };
    quantidade = entrada.quantidade - p.estoque;
    if (quantidade === 0) return { ok: true, dados: { saldo: p.estoque }, mensagem: "O estoque já está com essa quantidade." };
  } else if (quantidade === 0) {
    return { ok: false, erro: "Informe quantas unidades chegaram." };
  }
  const { data, error } = await supabase.rpc("movimentar_estoque", { p_produto: produtoId, p_tipo: entrada.tipo, p_quantidade: quantidade, p_motivo: entrada.motivo.trim() });
  if (error) return falhaDoBanco(error);
  atualizarTelas(produtoId);
  const saldo = data as number;
  return { ok: true, dados: { saldo }, mensagem: entrada.tipo === "entrada" ? `Entrada de ${quantidade} un. registrada. Saldo: ${saldo}.` : `Estoque ajustado para ${saldo}.` };
}

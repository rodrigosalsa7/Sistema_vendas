"use server";

import { revalidatePath } from "next/cache";
import { contextoComEmpresa } from "@/lib/contexto";
import { pode } from "@/lib/dominio";
import { errosPorCampo, falhaDoBanco } from "@/lib/erros-banco";
import { supabaseServidor } from "@/lib/supabase/server";
import type { Resultado } from "@/lib/tipos";
import { esquemaDespesa } from "@/lib/validacao";

function atualizar() {
  revalidatePath("/caixa");
  revalidatePath("/inicio");
  revalidatePath("/relatorios");
}

export async function lancarNoCaixa(entrada: unknown): Promise<Resultado> {
  const ctx = await contextoComEmpresa();
  if (!pode.mexerNoCaixa(ctx)) return { ok: false, erro: "Só Administrador, Gerente e Financeiro lançam no caixa." };
  const dados = esquemaDespesa.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: "Confira os campos destacados.", campos: errosPorCampo(dados.error.issues) };
  const supabase = await supabaseServidor();
  const { error } = await supabase.from("lancamento_caixa").insert({ ...dados.data, empresa_id: ctx.empresa.id });
  if (error) return falhaDoBanco(error);
  if (dados.data.venda_id) revalidatePath(`/vendas/${dados.data.venda_id}`);
  atualizar();
  return { ok: true, mensagem: dados.data.tipo === "despesa" ? "Despesa lançada." : "Receita lançada." };
}

export async function excluirLancamento(id: string): Promise<Resultado> {
  const ctx = await contextoComEmpresa();
  if (!pode.mexerNoCaixa(ctx)) return { ok: false, erro: "Sem permissão." };
  const supabase = await supabaseServidor();
  const { data, error } = await supabase.from("lancamento_caixa").update({ arquivado_em: new Date().toISOString() }).eq("id", id).eq("empresa_id", ctx.empresa.id).eq("automatico", false).select("id");
  if (error) return falhaDoBanco(error);
  if (!data?.length) return { ok: false, erro: "Lançamentos automáticos não são excluídos. Estorne o pagamento." };
  atualizar();
  return { ok: true, mensagem: "Lançamento excluído (fica no histórico da auditoria)." };
}

export async function fecharMes(competencia: string): Promise<Resultado> {
  const ctx = await contextoComEmpresa();
  if (!pode.mexerNoCaixa(ctx)) return { ok: false, erro: "Sem permissão." };
  const supabase = await supabaseServidor();
  const { error } = await supabase.rpc("fechar_mes", { p_empresa: ctx.empresa.id, p_competencia: competencia });
  if (error) return falhaDoBanco(error);
  atualizar();
  return { ok: true, mensagem: "Mês fechado. Lançamentos nele ficam travados." };
}

export async function reabrirMes(competencia: string, motivo: string): Promise<Resultado> {
  const ctx = await contextoComEmpresa();
  if (!pode.administrar(ctx)) return { ok: false, erro: "Só o Administrador reabre o mês." };
  const supabase = await supabaseServidor();
  const { error } = await supabase.rpc("reabrir_mes", { p_empresa: ctx.empresa.id, p_competencia: competencia, p_motivo: motivo });
  if (error) return falhaDoBanco(error);
  atualizar();
  return { ok: true, mensagem: "Mês reaberto." };
}

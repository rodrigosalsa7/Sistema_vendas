"use server";

import { revalidatePath } from "next/cache";
import { erroAuthEmPortugues, registrarEvento } from "@/lib/auditoria";
import { obterContexto } from "@/lib/contexto";
import { supabaseServidor } from "@/lib/supabase/server";
import type { Resultado } from "@/lib/tipos";
import { esquemaMinhaConta, esquemaSenha } from "@/lib/validacao";

export async function salvarMinhaConta(valores: { nome: string; telefone: string }): Promise<Resultado> {
  const ctx = await obterContexto();
  const dados = esquemaMinhaConta.safeParse(valores);
  if (!dados.success) return { ok: false, erro: dados.error.issues[0]?.message ?? "Dados inválidos." };
  const supabase = await supabaseServidor();
  const { error } = await supabase.from("usuario").update(dados.data).eq("id", ctx.usuario.id);
  if (error) return { ok: false, erro: "Não foi possível salvar." };
  revalidatePath("/", "layout");
  return { ok: true, mensagem: "Dados salvos." };
}

export async function trocarSenha(senha: string, confirmacao: string): Promise<Resultado> {
  const ctx = await obterContexto();
  const valida = esquemaSenha.safeParse(senha);
  if (!valida.success) return { ok: false, erro: valida.error.issues[0]?.message ?? "Senha inválida." };
  if (senha !== confirmacao) return { ok: false, erro: "As duas senhas não são iguais." };
  const supabase = await supabaseServidor();
  const { error } = await supabase.auth.updateUser({ password: senha });
  if (error) return { ok: false, erro: erroAuthEmPortugues(error.message) };
  await registrarEvento({ acao: "senha_alterada", usuarioId: ctx.usuario.id });
  return { ok: true, mensagem: "Senha alterada." };
}

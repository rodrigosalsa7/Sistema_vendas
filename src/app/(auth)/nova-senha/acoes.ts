"use server";

import { redirect } from "next/navigation";
import { erroAuthEmPortugues, registrarEvento } from "@/lib/auditoria";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServidor } from "@/lib/supabase/server";
import { esquemaSenha } from "@/lib/validacao";

export interface EstadoNovaSenha {
  erro?: string;
}

export async function definirSenha(_a: EstadoNovaSenha, form: FormData): Promise<EstadoNovaSenha> {
  const senha = String(form.get("senha") ?? "");
  const confirmacao = String(form.get("confirmacao") ?? "");
  const nome = String(form.get("nome") ?? "").trim();

  const valida = esquemaSenha.safeParse(senha);
  if (!valida.success) return { erro: valida.error.issues[0]?.message };
  if (senha !== confirmacao) return { erro: "As duas senhas não são iguais." };

  const supabase = await supabaseServidor();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/entrar?erro=link");

  const { error } = await supabase.auth.updateUser({ password: senha });
  if (error) return { erro: erroAuthEmPortugues(error.message) };

  if (nome.length >= 2) await supabaseAdmin().from("usuario").update({ nome }).eq("id", auth.user.id);
  await registrarEvento({ acao: "senha_definida", usuarioId: auth.user.id });
  redirect("/inicio");
}

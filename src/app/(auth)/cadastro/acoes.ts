"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { registrarEvento } from "@/lib/auditoria";
import { somenteDigitos } from "@/lib/formatacao";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServidor } from "@/lib/supabase/server";
import { esquemaSenha } from "@/lib/validacao";

export interface EstadoCadastro {
  erro?: string;
  valores?: { nome: string; email: string; telefone: string; mensagem: string };
}

const esquema = z.object({
  nome: z.string().trim().min(2, "Informe seu nome completo.").max(120, "Nome muito longo."),
  email: z.email("Informe um e-mail válido.").max(200).transform((v) => v.trim().toLowerCase()),
  telefone: z
    .string()
    .transform((v) => somenteDigitos(v))
    .refine((v) => v === "" || v.length === 10 || v.length === 11, "Telefone com DDD, 10 ou 11 dígitos.")
    .transform((v) => (v === "" ? null : v)),
  mensagem: z
    .string()
    .trim()
    .max(500, "Use no máximo 500 caracteres.")
    .transform((v) => (v === "" ? null : v)),
  senha: esquemaSenha,
});

/** Limite de pedidos novos por hora, para o cadastro aberto não virar porta de spam. */
const MAX_POR_HORA = 15;

/**
 * Cadastro feito pela tela de entrada: cria o login já confirmado (sem e-mail, por causa do plano gratuito)
 * e um pedido de acesso. A pessoa só entra numa empresa depois que o super administrador aprova.
 */
export async function cadastrar(_anterior: EstadoCadastro, form: FormData): Promise<EstadoCadastro> {
  const bruto = {
    nome: String(form.get("nome") ?? ""),
    email: String(form.get("email") ?? "").trim(),
    telefone: String(form.get("telefone") ?? ""),
    mensagem: String(form.get("mensagem") ?? ""),
  };
  // Campo escondido: só robôs preenchem.
  if (String(form.get("site") ?? "") !== "") return { erro: "Não foi possível concluir o cadastro.", valores: bruto };
  const dados = esquema.safeParse({ ...bruto, senha: String(form.get("senha") ?? "") });
  if (!dados.success) return { erro: dados.error.issues[0]?.message ?? "Confira os campos.", valores: bruto };
  const { nome, email, telefone, mensagem, senha } = dados.data;

  const admin = supabaseAdmin();
  const umaHora = new Date(Date.now() - 60 * 60_000).toISOString();
  const { count } = await admin.from("solicitacao_acesso").select("id", { count: "exact", head: true }).gte("criado_em", umaHora);
  if ((count ?? 0) >= MAX_POR_HORA) return { erro: "Muitos cadastros agora. Tente de novo em alguns minutos.", valores: bruto };

  const { data: existente } = await admin.from("usuario").select("id").eq("email", email).maybeSingle();
  if (existente) return { erro: "Este e-mail já tem cadastro. Entre com sua senha ou use “Esqueci minha senha”.", valores: bruto };

  const { data: criado, error } = await admin.auth.admin.createUser({ email, password: senha, email_confirm: true, user_metadata: { nome } });
  if (error || !criado.user) {
    const jaExiste = /already|registered|exists/i.test(error?.message ?? "");
    return { erro: jaExiste ? "Este e-mail já tem cadastro. Entre com sua senha ou use “Esqueci minha senha”." : "Não foi possível concluir o cadastro. Tente de novo.", valores: bruto };
  }
  const id = criado.user.id;
  await admin.from("usuario").update({ nome, telefone }).eq("id", id);
  const { error: erroPedido } = await admin.from("solicitacao_acesso").insert({ usuario_id: id, nome, email, telefone, mensagem });
  if (erroPedido) {
    // Sem o pedido, o login ficaria órfão: desfaz.
    await admin.auth.admin.deleteUser(id);
    return { erro: "Não foi possível concluir o cadastro. Tente de novo.", valores: bruto };
  }
  await registrarEvento({ acao: "cadastro_solicitado", usuarioId: id, tabela: "solicitacao_acesso", depois: { email } });

  const supabase = await supabaseServidor();
  const { error: erroLogin } = await supabase.auth.signInWithPassword({ email, password: senha });
  if (erroLogin) redirect("/entrar?motivo=cadastro");
  (await cookies()).set("vf_atividade", String(Date.now()), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
  redirect("/sem-acesso");
}

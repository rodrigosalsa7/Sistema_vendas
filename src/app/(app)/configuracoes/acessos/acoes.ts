"use server";

import { revalidatePath } from "next/cache";
import { registrarEvento } from "@/lib/auditoria";
import { contextoComEmpresa } from "@/lib/contexto";
import { LINK_EMAIL } from "@/lib/env";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { supabaseServidor } from "@/lib/supabase/server";
import type { Perfil, Resultado } from "@/lib/tipos";
import { PERFIS, esquemaConvite } from "@/lib/validacao";

async function exigirAdminAtivo() {
  const ctx = await contextoComEmpresa();
  if (ctx.perfil !== "administrador") throw new Error("SEM_PERMISSAO");
  return ctx;
}

function falha(e: unknown): Resultado {
  const m = e instanceof Error ? e.message : String((e as { message?: string })?.message ?? "");
  if (m === "SEM_PERMISSAO") return { ok: false, erro: "Só administradores desta empresa gerenciam acessos." };
  if (m.includes("próprio acesso")) return { ok: false, erro: "Você não pode alterar o próprio acesso. Peça a outro administrador." };
  return { ok: false, erro: "Não foi possível concluir. Tente de novo." };
}

export async function convidar(valores: { nome: string; email: string; perfil: string }): Promise<Resultado> {
  try {
    const ctx = await exigirAdminAtivo();
    const dados = esquemaConvite.safeParse(valores);
    if (!dados.success) return { ok: false, erro: dados.error.issues[0]?.message ?? "Dados inválidos." };
    const { nome, email, perfil } = dados.data;

    const admin = supabaseAdmin();
    const supabase = await supabaseServidor();
    let { data: usuario } = await admin.from("usuario").select("id, ativo").eq("email", email).maybeSingle();
    let convidou = false;

    if (!usuario) {
      const { data, error } = await admin.auth.admin.inviteUserByEmail(email, { data: { nome }, redirectTo: LINK_EMAIL });
      if (error || !data.user) return { ok: false, erro: "Não foi possível enviar o convite. Confira o e-mail." };
      usuario = { id: data.user.id, ativo: true };
      convidou = true;
    }
    if (usuario.id === ctx.usuario.id) return { ok: false, erro: "Esse é o seu próprio e-mail." };

    const { data: existente } = await supabase.from("usuario_empresa").select("id, ativo, arquivado_em").eq("empresa_id", ctx.empresa.id).eq("usuario_id", usuario.id).maybeSingle();
    if (existente && existente.ativo && !existente.arquivado_em) return { ok: false, erro: "Essa pessoa já tem acesso a esta empresa." };

    const { error } = existente
      ? await supabase.from("usuario_empresa").update({ perfil, ativo: true, arquivado_em: null }).eq("id", existente.id)
      : await supabase.from("usuario_empresa").insert({ usuario_id: usuario.id, empresa_id: ctx.empresa.id, perfil });
    if (error) throw error;

    await registrarEvento({ acao: convidou ? "convite_enviado" : "acesso_liberado", usuarioId: ctx.usuario.id, empresaId: ctx.empresa.id, tabela: "usuario_empresa", registroId: usuario.id, depois: { email, perfil } });
    revalidatePath("/configuracoes/acessos");
    return {
      ok: true,
      mensagem: convidou ? `Convite enviado para ${email}.` : `Acesso liberado. ${nome.split(" ")[0]} já tem conta e verá ${ctx.empresa.nome_fantasia} ao entrar.`,
    };
  } catch (e) {
    return falha(e);
  }
}

async function atualizarAcesso(acessoId: string, mudanca: Record<string, unknown>, mensagem: string): Promise<Resultado> {
  try {
    const ctx = await exigirAdminAtivo();
    const supabase = await supabaseServidor();
    const { data, error } = await supabase.from("usuario_empresa").update(mudanca).eq("id", acessoId).eq("empresa_id", ctx.empresa.id).select("id");
    if (error) throw error;
    if (!data?.length) return { ok: false, erro: "Acesso não encontrado." };
    revalidatePath("/configuracoes/acessos");
    return { ok: true, mensagem };
  } catch (e) {
    return falha(e);
  }
}

export async function alterarPerfil(acessoId: string, perfil: Perfil) {
  if (!PERFIS.includes(perfil)) return { ok: false, erro: "Perfil inválido." } satisfies Resultado;
  return atualizarAcesso(acessoId, { perfil }, "Perfil alterado.");
}

export async function suspenderAcesso(acessoId: string, suspender: boolean) {
  return atualizarAcesso(acessoId, { ativo: !suspender }, suspender ? "Acesso suspenso. Dá para reativar quando quiser." : "Acesso reativado.");
}

export async function removerAcesso(acessoId: string) {
  return atualizarAcesso(acessoId, { arquivado_em: new Date().toISOString(), ativo: false }, "Acesso removido desta empresa.");
}

export async function reenviarConvite(usuarioId: string): Promise<Resultado> {
  try {
    const ctx = await exigirAdminAtivo();
    const supabase = await supabaseServidor();
    const { data: alvo } = await supabase.from("usuario").select("email, nome, ultimo_acesso_em").eq("id", usuarioId).maybeSingle();
    if (!alvo) return { ok: false, erro: "Pessoa não encontrada." };
    const admin = supabaseAdmin();
    const { error } = alvo.ultimo_acesso_em
      ? await admin.auth.resetPasswordForEmail(alvo.email, { redirectTo: LINK_EMAIL })
      : await admin.auth.admin.inviteUserByEmail(alvo.email, { data: { nome: alvo.nome }, redirectTo: LINK_EMAIL });
    if (error) return { ok: false, erro: "Não foi possível reenviar agora. Tente em alguns minutos." };
    await registrarEvento({ acao: "convite_reenviado", usuarioId: ctx.usuario.id, empresaId: ctx.empresa.id, tabela: "usuario", registroId: usuarioId });
    return { ok: true, mensagem: alvo.ultimo_acesso_em ? "Enviamos um link para criar nova senha." : "Convite reenviado." };
  } catch (e) {
    return falha(e);
  }
}

/** Super administrador: bloqueia o login da pessoa em todas as empresas. */
export async function alterarContaUsuario(usuarioId: string, ativo: boolean): Promise<Resultado> {
  const ctx = await contextoComEmpresa();
  if (!ctx.superAdmin) return { ok: false, erro: "Só o Super administrador desativa contas." };
  if (usuarioId === ctx.usuario.id) return { ok: false, erro: "Você não pode desativar a própria conta." };
  const supabase = await supabaseServidor();
  const { error } = await supabase.from("usuario").update({ ativo }).eq("id", usuarioId);
  if (error) return falha(error);
  await supabaseAdmin().auth.admin.updateUserById(usuarioId, { ban_duration: ativo ? "none" : "876000h" });
  revalidatePath("/configuracoes/acessos");
  return { ok: true, mensagem: ativo ? "Conta reativada." : "Conta desativada em todas as empresas." };
}

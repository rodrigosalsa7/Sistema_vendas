"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { registrarEvento } from "@/lib/auditoria";
import { COOKIE_EMPRESA, obterContexto } from "@/lib/contexto";
import { supabaseServidor } from "@/lib/supabase/server";
import type { Resultado } from "@/lib/tipos";
import { esquemaEmpresa, esquemaNovaEmpresa, type EmpresaEntrada } from "@/lib/validacao";

function errosPorCampo(issues: { path: PropertyKey[]; message: string }[]) {
  const campos: Record<string, string> = {};
  for (const i of issues) {
    const chave = String(i.path[0] ?? "");
    if (chave && !campos[chave]) campos[chave] = i.message;
  }
  return campos;
}

function traduzirErroBanco(erro: { code?: string; message: string }): Resultado {
  if (erro.code === "23505" && erro.message.includes("cnpj")) return { ok: false, erro: "Este CNPJ já está cadastrado em outra empresa.", campos: { cnpj: "CNPJ já cadastrado." } };
  if (erro.code === "42501") return { ok: false, erro: erro.message || "Você não tem permissão para isso." };
  return { ok: false, erro: "Não foi possível salvar. Tente de novo." };
}

async function podeEditar(empresaId: string) {
  const ctx = await obterContexto();
  return ctx.superAdmin || ctx.empresas.some((e) => e.id === empresaId && e.perfil === "administrador");
}

export async function salvarEmpresa(empresaId: string, valores: EmpresaEntrada): Promise<Resultado> {
  if (!(await podeEditar(empresaId))) return { ok: false, erro: "Só o administrador da empresa pode alterar estes dados." };
  const dados = esquemaEmpresa.safeParse(valores);
  if (!dados.success) return { ok: false, erro: "Confira os campos destacados.", campos: errosPorCampo(dados.error.issues) };

  const supabase = await supabaseServidor();
  const { data, error } = await supabase.from("empresa").update(dados.data).eq("id", empresaId).select("id");
  if (error) return traduzirErroBanco(error);
  if (!data?.length) return { ok: false, erro: "Você não tem permissão para alterar esta empresa." };

  revalidatePath("/", "layout");
  return { ok: true, mensagem: "Dados da empresa salvos." };
}

export async function salvarLogo(empresaId: string, caminho: string | null): Promise<Resultado> {
  if (!(await podeEditar(empresaId))) return { ok: false, erro: "Sem permissão." };
  if (caminho && !caminho.startsWith(`${empresaId}/`)) return { ok: false, erro: "Arquivo inválido." };
  const supabase = await supabaseServidor();
  const { data: atual } = await supabase.from("empresa").select("logo_path").eq("id", empresaId).maybeSingle();
  const { error } = await supabase.from("empresa").update({ logo_path: caminho }).eq("id", empresaId);
  if (error) return traduzirErroBanco(error);
  if (atual?.logo_path && atual.logo_path !== caminho) await supabase.storage.from("logos").remove([atual.logo_path]);
  revalidatePath("/", "layout");
  return { ok: true, mensagem: caminho ? "Logo atualizado." : "Logo removido." };
}

export async function criarEmpresa(valores: { nome_fantasia: string; razao_social: string; cnpj: string; cor_primaria: string }): Promise<Resultado<{ id: string }>> {
  const ctx = await obterContexto();
  if (!ctx.superAdmin) return { ok: false, erro: "Só o Super administrador cria empresas." };
  const dados = esquemaNovaEmpresa.safeParse(valores);
  if (!dados.success) return { ok: false, erro: "Confira os campos destacados.", campos: errosPorCampo(dados.error.issues) };

  const supabase = await supabaseServidor();
  const { data, error } = await supabase.from("empresa").insert(dados.data).select("id").single();
  if (error) return traduzirErroBanco(error) as Resultado<{ id: string }>;

  // Sem empresa ativa ainda? A nova passa a ser a ativa.
  if (!ctx.empresa) (await cookies()).set(COOKIE_EMPRESA, data.id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 365 });
  revalidatePath("/", "layout");
  return { ok: true, dados: { id: data.id }, mensagem: "Empresa criada." };
}

export async function alterarStatusEmpresa(empresaId: string, ativa: boolean, motivo: string): Promise<Resultado> {
  const ctx = await obterContexto();
  if (!ctx.superAdmin) return { ok: false, erro: "Só o Super administrador ativa ou desativa empresas." };
  if (!ativa && motivo.trim().length < 3) return { ok: false, erro: "Informe o motivo." };

  const supabase = await supabaseServidor();
  const { data, error } = await supabase.from("empresa").update({ ativa }).eq("id", empresaId).select("id");
  if (error) return traduzirErroBanco(error);
  if (!data?.length) return { ok: false, erro: "Empresa não encontrada." };

  await registrarEvento({ acao: ativa ? "empresa_reativada" : "empresa_desativada", usuarioId: ctx.usuario.id, empresaId, tabela: "empresa", registroId: empresaId, depois: { motivo: motivo.trim() || null } });
  if (!ativa && (await cookies()).get(COOKIE_EMPRESA)?.value === empresaId) (await cookies()).delete(COOKIE_EMPRESA);
  revalidatePath("/", "layout");
  return { ok: true, mensagem: ativa ? "Empresa reativada." : "Empresa desativada. Ninguém mais acessa os dados dela até reativar." };
}

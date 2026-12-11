import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { SUPABASE_URL } from "@/lib/env";
import { supabaseServidor } from "@/lib/supabase/server";
import type { EmpresaResumo, Perfil, UsuarioAtual } from "@/lib/tipos";

export const COOKIE_EMPRESA = "vf_empresa";

export function urlLogo(path: string | null) {
  return path ? `${SUPABASE_URL}/storage/v1/object/public/logos/${path}` : null;
}

interface LinhaAcesso {
  perfil: Perfil;
  ativo: boolean;
  arquivado_em: string | null;
  empresa: { id: string; nome_fantasia: string; logo_path: string | null; cor_primaria: string; ativa: boolean; arquivado_em: string | null } | null;
}

export interface Contexto {
  usuario: UsuarioAtual;
  superAdmin: boolean;
  empresas: EmpresaResumo[];
  empresa: EmpresaResumo | null;
  perfil: Perfil | null;
}

/**
 * Quem está usando o app, em quais empresas e com qual perfil.
 * Sem login → /entrar.
 * Executa uma vez por requisição.
 */
export const obterContexto = cache(async (): Promise<Contexto> => {
  const supabase = await supabaseServidor();
  // getClaims confere a assinatura do token localmente (sem ida ao servidor de login);
  // o proxy já renovou a sessão nesta mesma requisição.
  const { data: auth } = await supabase.auth.getClaims();
  const usuarioId = auth?.claims?.sub;
  if (!usuarioId) redirect("/entrar");

  // As duas consultas saem juntas: o banco fica em São Paulo e cada ida conta.
  const [{ data: usuario }, { data: acessos }] = await Promise.all([
    supabase.from("usuario").select("id, nome, email, telefone, super_admin, ativo, ultima_empresa_id, arquivado_em").eq("id", usuarioId).maybeSingle(),
    supabase
      .from("usuario_empresa")
      .select("perfil, ativo, arquivado_em, empresa:empresa_id(id, nome_fantasia, logo_path, cor_primaria, ativa, arquivado_em)")
      .eq("usuario_id", usuarioId)
      .returns<LinhaAcesso[]>(),
  ]);

  if (!usuario || !usuario.ativo || usuario.arquivado_em) redirect("/sem-acesso?motivo=conta");

  const linhas = acessos ?? [];

  let empresas: EmpresaResumo[];
  if (usuario.super_admin) {
    const { data } = await supabase
      .from("empresa")
      .select("id, nome_fantasia, logo_path, cor_primaria, ativa")
      .is("arquivado_em", null)
      .order("nome_fantasia");
    empresas = (data ?? []).map((e) => ({ ...e, logo_url: urlLogo(e.logo_path), perfil: "administrador" as Perfil }));
  } else {
    empresas = linhas
      .filter((l) => l.ativo && !l.arquivado_em && l.empresa && l.empresa.ativa && !l.empresa.arquivado_em)
      .map((l) => ({
        id: l.empresa!.id,
        nome_fantasia: l.empresa!.nome_fantasia,
        logo_url: urlLogo(l.empresa!.logo_path),
        cor_primaria: l.empresa!.cor_primaria,
        ativa: l.empresa!.ativa,
        perfil: l.perfil,
      }))
      .sort((a, b) => a.nome_fantasia.localeCompare(b.nome_fantasia, "pt-BR"));
  }

  const ativas = empresas.filter((e) => e.ativa);
  const escolhida = (await cookies()).get(COOKIE_EMPRESA)?.value;
  const empresa =
    ativas.find((e) => e.id === escolhida) ??
    ativas.find((e) => e.id === usuario.ultima_empresa_id) ??
    ativas[0] ??
    null;

  return {
    usuario: { id: usuario.id, nome: usuario.nome || usuario.email || "", email: usuario.email, telefone: usuario.telefone, super_admin: usuario.super_admin },
    superAdmin: usuario.super_admin,
    empresas,
    empresa,
    perfil: empresa?.perfil ?? null,
  };
});

/** Para páginas que precisam de uma empresa ativa. */
export async function contextoComEmpresa() {
  const ctx = await obterContexto();
  if (!ctx.empresa) redirect(ctx.superAdmin ? "/empresas" : "/sem-acesso");
  return ctx as Contexto & { empresa: EmpresaResumo; perfil: Perfil };
}

export async function exigirAdministrador() {
  const ctx = await contextoComEmpresa();
  if (ctx.perfil !== "administrador" && !ctx.superAdmin) redirect("/inicio?aviso=sem-permissao");
  return ctx;
}

export async function exigirSuperAdmin() {
  const ctx = await obterContexto();
  if (!ctx.superAdmin) redirect("/inicio?aviso=sem-permissao");
  return ctx;
}

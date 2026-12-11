"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE_EMPRESA, obterContexto } from "@/lib/contexto";
import { supabaseServidor } from "@/lib/supabase/server";
import type { Resultado } from "@/lib/tipos";

/** Troca a empresa ativa. Só aceita empresas a que a pessoa tem acesso. */
export async function trocarEmpresa(empresaId: string): Promise<Resultado<{ nome: string }>> {
  const ctx = await obterContexto();
  const destino = ctx.empresas.find((e) => e.id === empresaId && e.ativa);
  if (!destino) return { ok: false, erro: "Você não tem acesso a essa empresa." };

  (await cookies()).set(COOKIE_EMPRESA, destino.id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  const supabase = await supabaseServidor();
  await supabase.from("usuario").update({ ultima_empresa_id: destino.id }).eq("id", ctx.usuario.id);
  return { ok: true, dados: { nome: destino.nome_fantasia } };
}

export async function sair(motivo?: "inatividade") {
  const supabase = await supabaseServidor();
  await supabase.auth.signOut();
  const jar = await cookies();
  jar.delete("vf_atividade");
  redirect(motivo ? `/entrar?motivo=${motivo}` : "/entrar");
}

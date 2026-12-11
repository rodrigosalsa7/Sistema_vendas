"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { destinoSeguro, erroAuthEmPortugues, registrarEvento } from "@/lib/auditoria";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { origemRequisicao, supabaseServidor } from "@/lib/supabase/server";

const MAX_TENTATIVAS = 5;
const BLOQUEIO_MIN = 15;

export interface EstadoEntrar {
  erro?: string;
  email?: string;
}

const esquema = z.object({
  email: z.email("Informe um e-mail válido.").transform((v) => v.trim().toLowerCase()),
  senha: z.string().min(1, "Informe a senha."),
});

export async function entrar(_anterior: EstadoEntrar, form: FormData): Promise<EstadoEntrar> {
  const dados = esquema.safeParse({ email: String(form.get("email") ?? "").trim(), senha: form.get("senha") });
  const email = String(form.get("email") ?? "");
  if (!dados.success) return { erro: dados.error.issues[0]?.message, email };

  const admin = supabaseAdmin();
  const { ip } = await origemRequisicao();

  // Bloqueio: 5 erros seguidos travam a conta por 15 minutos.
  const { data: recentes } = await admin
    .from("tentativa_login")
    .select("sucesso, criado_em")
    .eq("email", dados.data.email)
    .order("criado_em", { ascending: false })
    .limit(MAX_TENTATIVAS);
  const tentativas = recentes ?? [];
  if (tentativas.length === MAX_TENTATIVAS && tentativas.every((t) => !t.sucesso)) {
    const liberaEm = new Date(tentativas[0].criado_em).getTime() + BLOQUEIO_MIN * 60_000;
    if (Date.now() < liberaEm) {
      const minutos = Math.ceil((liberaEm - Date.now()) / 60_000);
      return { erro: `Acesso bloqueado por excesso de tentativas. Tente de novo em ${minutos} min ou recupere a senha.`, email };
    }
  }

  const supabase = await supabaseServidor();
  const { data, error } = await supabase.auth.signInWithPassword({ email: dados.data.email, password: dados.data.senha });

  await admin.from("tentativa_login").insert({ email: dados.data.email, ip: ip || null, sucesso: !error });

  if (error || !data.user) {
    const erradas = tentativas.findIndex((t) => t.sucesso);
    const seguidas = (erradas === -1 ? tentativas.length : erradas) + 1;
    if (seguidas >= MAX_TENTATIVAS) {
      await registrarEvento({ acao: "login_bloqueado", usuarioId: null, depois: { email: dados.data.email } });
      return { erro: `Senha incorreta pela ${MAX_TENTATIVAS}ª vez. Acesso bloqueado por ${BLOQUEIO_MIN} minutos.`, email };
    }
    const restam = MAX_TENTATIVAS - seguidas;
    const base = erroAuthEmPortugues(error?.message);
    return { erro: restam <= 2 && base.startsWith("E-mail ou senha") ? `${base} Restam ${restam} tentativa${restam > 1 ? "s" : ""}.` : base, email };
  }

  await admin.from("usuario").update({ ultimo_acesso_em: new Date().toISOString() }).eq("id", data.user.id);
  await registrarEvento({ acao: "login", usuarioId: data.user.id });

  (await cookies()).set("vf_atividade", String(Date.now()), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 12,
  });

  redirect(destinoSeguro(form.get("volta")));
}

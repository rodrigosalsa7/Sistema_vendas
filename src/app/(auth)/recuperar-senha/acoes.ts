"use server";

import { z } from "zod";
import { LINK_EMAIL } from "@/lib/env";
import { supabaseAdmin } from "@/lib/supabase/admin";

export interface EstadoRecuperar {
  enviado?: boolean;
  erro?: string;
}

export async function pedirLink(_a: EstadoRecuperar, form: FormData): Promise<EstadoRecuperar> {
  const email = z.email().safeParse(String(form.get("email") ?? "").trim().toLowerCase());
  if (!email.success) return { erro: "Informe um e-mail válido." };
  // Fluxo sem PKCE: o link funciona mesmo se aberto em outro aparelho.
  // A resposta é sempre a mesma, exista ou não a conta (não revela quem é cadastrado).
  await supabaseAdmin().auth.resetPasswordForEmail(email.data, { redirectTo: LINK_EMAIL });
  return { enviado: true };
}

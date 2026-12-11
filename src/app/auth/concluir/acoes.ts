"use server";

import { registrarEvento } from "@/lib/auditoria";
import { supabaseServidor } from "@/lib/supabase/server";

/** Registra na auditoria a entrada feita por um link de e-mail (convite ou recuperação). */
export async function registrarEntradaPorLink(tipo: string) {
  const supabase = await supabaseServidor();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return;
  await registrarEvento({ acao: tipo === "invite" ? "convite_aceito" : "link_por_email", usuarioId: data.user.id });
}

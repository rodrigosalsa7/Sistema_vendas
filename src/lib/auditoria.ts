import "server-only";

import { supabaseAdmin } from "@/lib/supabase/admin";
import { origemRequisicao } from "@/lib/supabase/server";

/**
 * Registra na auditoria eventos que não são alteração de tabela (login, 2FA, convites).
 * Alterações de tabela são registradas automaticamente por gatilhos no banco.
 */
export async function registrarEvento(evento: {
  acao: string;
  usuarioId: string | null;
  empresaId?: string | null;
  tabela?: string;
  registroId?: string | null;
  depois?: Record<string, unknown> | null;
}) {
  const { ip, agente } = await origemRequisicao();
  const { error } = await supabaseAdmin()
    .from("log_auditoria")
    .insert({
      acao: evento.acao,
      usuario_id: evento.usuarioId,
      empresa_id: evento.empresaId ?? null,
      tabela: evento.tabela ?? "auth",
      registro_id: evento.registroId ?? evento.usuarioId,
      depois: evento.depois ?? null,
      ip: ip || null,
      user_agent: agente.slice(0, 300) || null,
    });
  if (error) console.error("Falha ao registrar auditoria:", error.message);
}

/** Traduz mensagens de erro do Supabase Auth. */
export function erroAuthEmPortugues(mensagem: string | undefined) {
  const m = (mensagem ?? "").toLowerCase();
  if (m.includes("invalid login credentials")) return "E-mail ou senha incorretos.";
  if (m.includes("email not confirmed")) return "Confirme seu e-mail pelo link que enviamos antes de entrar.";
  if (m.includes("user is banned") || m.includes("banned")) return "Este acesso está desativado. Fale com o administrador.";
  if (m.includes("rate limit") || m.includes("too many")) return "Muitas tentativas seguidas. Aguarde alguns minutos.";
  if (m.includes("same_password") || m.includes("different from the old")) return "A nova senha precisa ser diferente da atual.";
  if (m.includes("weak") || m.includes("password should")) return "Senha fraca. Use pelo menos 10 caracteres, com letras e números.";
  if (m.includes("expired")) return "Link vencido. Peça um novo.";
  return "Não foi possível concluir. Tente de novo em instantes.";
}

export function destinoSeguro(valor: unknown, padrao = "/inicio") {
  const v = typeof valor === "string" ? valor : "";
  return v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/\\") ? v : padrao;
}

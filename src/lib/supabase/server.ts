import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies, headers } from "next/headers";
import { SUPABASE_CHAVE_PUBLICA, SUPABASE_URL } from "@/lib/env";

/** IP e navegador de quem fez a requisição, repassados ao banco para a auditoria. */
export async function origemRequisicao() {
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || h.get("x-real-ip") || "";
  return { ip, agente: h.get("user-agent") ?? "" };
}

/**
 * Cliente do Supabase com a sessão de quem está usando o app.
 * Todas as leituras e gravações passam pelas regras RLS do banco.
 */
export async function supabaseServidor() {
  const cookieStore = await cookies();
  const origem = await origemRequisicao();

  return createServerClient(SUPABASE_URL, SUPABASE_CHAVE_PUBLICA, {
    global: {
      headers: { "x-cliente-ip": origem.ip, "x-cliente-agente": origem.agente.slice(0, 300) },
    },
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(lista) {
        try {
          lista.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Chamado a partir de um Server Component: o proxy renova a sessão.
        }
      },
    },
  });
}

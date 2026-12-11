"use client";

import { createBrowserClient } from "@supabase/ssr";
import { SUPABASE_CHAVE_PUBLICA, SUPABASE_URL } from "@/lib/env";

let cliente: ReturnType<typeof createBrowserClient> | null = null;

/** Cliente do Supabase para componentes do navegador (sessão nos cookies). */
export function supabaseNavegador() {
  cliente ??= createBrowserClient(SUPABASE_URL, SUPABASE_CHAVE_PUBLICA);
  return cliente;
}

import "server-only";

import type { supabaseServidor } from "@/lib/supabase/server";

type Cliente = Awaited<ReturnType<typeof supabaseServidor>>;

/** Categorias já usadas na empresa (para sugerir no cadastro e filtrar). */
export async function categoriasDe(supabase: Cliente, empresaId: string) {
  const { data } = await supabase.from("produto").select("categoria").eq("empresa_id", empresaId).is("arquivado_em", null).not("categoria", "is", null).limit(2000);
  return [...new Set((data ?? []).map((d) => (d.categoria as string).trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

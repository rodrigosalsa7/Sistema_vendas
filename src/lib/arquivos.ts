import "server-only";

import { SUPABASE_URL } from "@/lib/env";
import { supabaseServidor } from "@/lib/supabase/server";

/** Link temporário (1 hora) para arquivos privados: comprovantes e assinaturas. */
export async function linkTemporario(bucket: "comprovantes" | "assinaturas", caminho: string | null | undefined, segundos = 3600) {
  if (!caminho) return null;
  const supabase = await supabaseServidor();
  const { data } = await supabase.storage.from(bucket).createSignedUrl(caminho, segundos);
  return data?.signedUrl ?? null;
}

export async function linksTemporarios(bucket: "comprovantes" | "assinaturas", caminhos: (string | null | undefined)[]) {
  const validos = [...new Set(caminhos.filter((c): c is string => Boolean(c)))];
  if (!validos.length) return new Map<string, string>();
  const supabase = await supabaseServidor();
  const { data } = await supabase.storage.from(bucket).createSignedUrls(validos, 3600);
  return new Map((data ?? []).filter((d) => d.signedUrl && d.path).map((d) => [d.path!, d.signedUrl]));
}

export function urlFotoProduto(caminho: string | null | undefined) {
  return caminho ? `${SUPABASE_URL}/storage/v1/object/public/produtos/${caminho}` : null;
}

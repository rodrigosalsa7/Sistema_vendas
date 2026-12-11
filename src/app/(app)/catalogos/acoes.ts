"use server";

import { revalidatePath } from "next/cache";
import { contextoComEmpresa } from "@/lib/contexto";
import { pode } from "@/lib/dominio";
import { errosPorCampo, falhaDoBanco } from "@/lib/erros-banco";
import { supabaseServidor } from "@/lib/supabase/server";
import type { Resultado } from "@/lib/tipos";
import { esquemaCatalogo } from "@/lib/validacao";

export interface CatalogoEntrada {
  nome: string;
  subtitulo: string;
  mostrar_precos: boolean;
  mostrar_codigos: boolean;
  produto_ids: string[];
}

export async function salvarCatalogo(id: string | null, entrada: CatalogoEntrada): Promise<Resultado<{ id: string }>> {
  const ctx = await contextoComEmpresa();
  if (!pode.editarCatalogos(ctx)) return { ok: false, erro: "Seu perfil não monta catálogos." };
  const dados = esquemaCatalogo.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: dados.error.issues[0]?.message ?? "Confira os campos.", campos: errosPorCampo(dados.error.issues) };
  const supabase = await supabaseServidor();
  const registro = { ...dados.data, produto_ids: [...new Set(dados.data.produto_ids)] };
  const r = id
    ? await supabase.from("catalogo").update(registro).eq("id", id).eq("empresa_id", ctx.empresa.id).select("id").single()
    : await supabase.from("catalogo").insert({ ...registro, empresa_id: ctx.empresa.id }).select("id").single();
  if (r.error) return falhaDoBanco(r.error);
  revalidatePath("/catalogos");
  revalidatePath(`/catalogos/${r.data.id}`);
  return { ok: true, dados: { id: r.data.id }, mensagem: id ? "Catálogo salvo." : "Catálogo criado. Já pode enviar o PDF." };
}

export async function arquivarCatalogo(id: string): Promise<Resultado> {
  const ctx = await contextoComEmpresa();
  if (!pode.editarCatalogos(ctx)) return { ok: false, erro: "Seu perfil não altera catálogos." };
  const supabase = await supabaseServidor();
  const { error } = await supabase.from("catalogo").update({ arquivado_em: new Date().toISOString() }).eq("id", id).eq("empresa_id", ctx.empresa.id);
  if (error) return falhaDoBanco(error);
  revalidatePath("/catalogos");
  return { ok: true, mensagem: "Catálogo removido." };
}

/** Duplica para montar uma variação (ex.: versão sem preços para revendedoras). */
export async function duplicarCatalogo(id: string): Promise<Resultado<{ id: string }>> {
  const ctx = await contextoComEmpresa();
  if (!pode.editarCatalogos(ctx)) return { ok: false, erro: "Seu perfil não monta catálogos." };
  const supabase = await supabaseServidor();
  const { data: c } = await supabase.from("catalogo").select("nome, subtitulo, mostrar_precos, mostrar_codigos, produto_ids").eq("id", id).eq("empresa_id", ctx.empresa.id).maybeSingle();
  if (!c) return { ok: false, erro: "Catálogo não encontrado." };
  const { data, error } = await supabase
    .from("catalogo")
    .insert({ ...c, nome: `${c.nome} (cópia)`.slice(0, 80), empresa_id: ctx.empresa.id })
    .select("id")
    .single();
  if (error) return falhaDoBanco(error);
  revalidatePath("/catalogos");
  return { ok: true, dados: { id: data.id }, mensagem: "Catálogo duplicado." };
}

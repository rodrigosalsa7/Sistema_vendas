"use server";

import { revalidatePath } from "next/cache";
import { registrarEvento } from "@/lib/auditoria";
import { contextoComEmpresa } from "@/lib/contexto";
import { pode } from "@/lib/dominio";
import { errosPorCampo, falhaDoBanco, termoBusca } from "@/lib/erros-banco";
import { supabaseServidor } from "@/lib/supabase/server";
import type { Resultado } from "@/lib/tipos";
import { esquemaCliente, type ClienteEntrada } from "@/lib/validacao";

export async function salvarCliente(id: string | null, valores: ClienteEntrada): Promise<Resultado<{ id: string; nome: string }>> {
  const ctx = await contextoComEmpresa();
  if (!pode.editarClientes(ctx)) return { ok: false, erro: "Seu perfil não cadastra clientes." };
  const dados = esquemaCliente.safeParse(valores);
  if (!dados.success) return { ok: false, erro: "Confira os campos destacados.", campos: errosPorCampo(dados.error.issues) };

  const supabase = await supabaseServidor();
  if (id) {
    const { data: atual } = await supabase.from("cliente").select("consentimento_lgpd").eq("id", id).maybeSingle();
    const registro = { ...dados.data, ...(atual && !atual.consentimento_lgpd && dados.data.consentimento_lgpd ? { consentimento_em: new Date().toISOString() } : {}) };
    const { data, error } = await supabase.from("cliente").update(registro).eq("id", id).eq("empresa_id", ctx.empresa.id).select("id, nome");
    if (error) return { ...falhaDoBanco(error), campos: error.message.includes("cliente_cpf_unico") ? { cpf: "CPF já cadastrado." } : undefined };
    if (!data?.length) return { ok: false, erro: "Cliente não encontrado." };
    revalidatePath("/clientes");
    return { ok: true, dados: data[0], mensagem: "Cliente salvo." };
  }

  const { data, error } = await supabase
    .from("cliente")
    .insert({ ...dados.data, empresa_id: ctx.empresa.id, consentimento_em: dados.data.consentimento_lgpd ? new Date().toISOString() : null })
    .select("id, nome")
    .single();
  if (error) return { ...falhaDoBanco(error), campos: error.message.includes("cliente_cpf_unico") ? { cpf: "CPF já cadastrado." } : undefined };
  revalidatePath("/clientes");
  return { ok: true, dados: data, mensagem: "Cliente cadastrado." };
}

/** LGPD: apaga os dados pessoais e mantém os registros financeiros (que a lei obriga a guardar). */
export async function anonimizarCliente(id: string, motivo: string): Promise<Resultado> {
  const ctx = await contextoComEmpresa();
  if (!pode.administrar(ctx)) return { ok: false, erro: "Só o Administrador anonimiza clientes." };
  if (motivo.trim().length < 3) return { ok: false, erro: "Informe o motivo (ex.: pedido do titular)." };
  const supabase = await supabaseServidor();
  const { data: atual } = await supabase.from("cliente").select("anonimizado_em").eq("id", id).maybeSingle();
  if (!atual) return { ok: false, erro: "Cliente não encontrado." };
  if (atual.anonimizado_em) return { ok: false, erro: "Este cliente já foi anonimizado." };
  const { error } = await supabase
    .from("cliente")
    .update({
      nome: `Cliente anonimizado ${id.slice(0, 6)}`,
      cpf: null,
      data_nascimento: null,
      telefone: null,
      email: null,
      cep: null,
      logradouro: null,
      numero: null,
      complemento: null,
      bairro: null,
      cidade: null,
      uf: null,
      instagram: null,
      observacoes: null,
      anonimizado_em: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) return falhaDoBanco(error);
  await registrarEvento({ acao: "cliente_anonimizado", usuarioId: ctx.usuario.id, empresaId: ctx.empresa.id, tabela: "cliente", registroId: id, depois: { motivo: motivo.trim() } });
  revalidatePath("/clientes");
  return { ok: true, mensagem: "Dados pessoais apagados. Os registros financeiros foram mantidos." };
}

export async function arquivarCliente(id: string): Promise<Resultado> {
  const ctx = await contextoComEmpresa();
  if (!pode.administrar(ctx)) return { ok: false, erro: "Só o Administrador arquiva clientes." };
  const supabase = await supabaseServidor();
  const { error } = await supabase.from("cliente").update({ arquivado_em: new Date().toISOString() }).eq("id", id);
  if (error) return falhaDoBanco(error);
  revalidatePath("/clientes");
  return { ok: true, mensagem: "Cliente arquivado." };
}

export async function restaurarCliente(id: string): Promise<Resultado> {
  const ctx = await contextoComEmpresa();
  if (!pode.administrar(ctx)) return { ok: false, erro: "Só o Administrador restaura clientes." };
  const supabase = await supabaseServidor();
  const { error } = await supabase.from("cliente").update({ arquivado_em: null }).eq("id", id);
  if (error) return falhaDoBanco(error);
  revalidatePath("/clientes");
  return { ok: true, mensagem: "Cliente restaurado." };
}

/** Busca rápida para escolher cliente (balcão, orçamento). */
export async function buscarClientes(q: string) {
  const ctx = await contextoComEmpresa();
  if (!pode.verClientes(ctx)) return [];
  const termo = termoBusca(q);
  const supabase = await supabaseServidor();
  let consulta = supabase
    .from("cliente")
    .select("id, nome, cpf, telefone, email, cep, logradouro, numero, complemento, bairro, cidade, uf")
    .eq("empresa_id", ctx.empresa.id)
    .is("arquivado_em", null)
    .is("anonimizado_em", null)
    .order("nome")
    .limit(12);
  if (termo) {
    const digitos = termo.replace(/\D/g, "");
    consulta = consulta.or([`nome.ilike.%${termo}%`, digitos.length >= 3 && `cpf.like.%${digitos}%`, digitos.length >= 3 && `telefone.like.%${digitos}%`].filter(Boolean).join(","));
  }
  const { data } = await consulta;
  return data ?? [];
}

/** Cadastro rápido no balcão: só nome e telefone (o resto pode ser completado depois). */
export async function criarClienteRapido(entrada: { nome: string; telefone: string; cpf?: string }): Promise<Resultado<{ id: string; nome: string; telefone: string | null; email: string | null; cpf: string | null }>> {
  const ctx = await contextoComEmpresa();
  if (!pode.editarClientes(ctx)) return { ok: false, erro: "Seu perfil não cadastra clientes." };
  const dados = esquemaCliente.safeParse({
    nome: entrada.nome,
    cpf: entrada.cpf ?? "",
    data_nascimento: "",
    telefone: entrada.telefone,
    email: "",
    instagram: "",
    cep: "",
    logradouro: "",
    numero: "",
    complemento: "",
    bairro: "",
    cidade: "",
    uf: "",
    observacoes: "",
    consentimento_lgpd: false,
  });
  if (!dados.success) return { ok: false, erro: dados.error.issues[0]?.message ?? "Confira os dados.", campos: errosPorCampo(dados.error.issues) };
  const supabase = await supabaseServidor();
  const { data, error } = await supabase.from("cliente").insert({ ...dados.data, empresa_id: ctx.empresa.id }).select("id, nome, telefone, email, cpf").single();
  if (error) return { ...falhaDoBanco(error), campos: error.message.includes("cliente_cpf_unico") ? { cpf: "CPF já cadastrado." } : undefined };
  revalidatePath("/clientes");
  return { ok: true, dados: data, mensagem: "Cliente cadastrado." };
}

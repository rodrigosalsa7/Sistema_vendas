"use server";

import { revalidatePath } from "next/cache";
import { registrarEvento } from "@/lib/auditoria";
import { obterContexto } from "@/lib/contexto";
import { falhaDoBanco } from "@/lib/erros-banco";
import { supabaseServidor } from "@/lib/supabase/server";
import type { Resultado } from "@/lib/tipos";
import { PERFIS } from "@/lib/validacao";

async function pedidoPendente(id: string) {
  const ctx = await obterContexto();
  if (!ctx.superAdmin) return { erro: "Só o Super administrador aprova cadastros." } as const;
  const supabase = await supabaseServidor();
  const { data: pedido } = await supabase.from("solicitacao_acesso").select("id, usuario_id, nome, email, status").eq("id", id).maybeSingle();
  if (!pedido) return { erro: "Cadastro não encontrado." } as const;
  if (pedido.status !== "pendente") return { erro: "Este cadastro já foi decidido." } as const;
  return { ctx, supabase, pedido } as const;
}

/** Libera a pessoa numa empresa, com o perfil escolhido. */
export async function aprovarCadastro(id: string, empresaId: string, perfil: string): Promise<Resultado> {
  if (!(PERFIS as readonly string[]).includes(perfil)) return { ok: false, erro: "Escolha a função." };
  if (!empresaId) return { ok: false, erro: "Escolha a empresa." };
  const r = await pedidoPendente(id);
  if ("erro" in r) return { ok: false, erro: r.erro! };
  const { ctx, supabase, pedido } = r;

  const { data: empresa } = await supabase.from("empresa").select("id, nome_fantasia").eq("id", empresaId).eq("ativa", true).is("arquivado_em", null).maybeSingle();
  if (!empresa) return { ok: false, erro: "Empresa não encontrada ou desativada." };

  const { data: existente } = await supabase.from("usuario_empresa").select("id").eq("empresa_id", empresaId).eq("usuario_id", pedido.usuario_id).maybeSingle();
  const { error } = existente
    ? await supabase.from("usuario_empresa").update({ perfil, ativo: true, arquivado_em: null }).eq("id", existente.id)
    : await supabase.from("usuario_empresa").insert({ usuario_id: pedido.usuario_id, empresa_id: empresaId, perfil });
  if (error) return falhaDoBanco(error);

  const { error: erroPedido } = await supabase
    .from("solicitacao_acesso")
    .update({ status: "aprovado", empresa_id: empresaId, perfil, decidido_por: ctx.usuario.id, decidido_em: new Date().toISOString() })
    .eq("id", id);
  if (erroPedido) return falhaDoBanco(erroPedido);

  await registrarEvento({ acao: "cadastro_aprovado", usuarioId: ctx.usuario.id, empresaId, tabela: "usuario_empresa", registroId: pedido.usuario_id, depois: { email: pedido.email, perfil } });
  revalidatePath("/empresas/cadastros");
  revalidatePath("/empresas");
  return { ok: true, mensagem: `${pedido.nome.split(" ")[0]} agora tem acesso a ${empresa.nome_fantasia}.` };
}

export async function recusarCadastro(id: string, motivo: string): Promise<Resultado> {
  const r = await pedidoPendente(id);
  if ("erro" in r) return { ok: false, erro: r.erro! };
  const { ctx, supabase, pedido } = r;
  const texto = motivo.trim().slice(0, 300) || null;
  const { error } = await supabase
    .from("solicitacao_acesso")
    .update({ status: "recusado", motivo_recusa: texto, decidido_por: ctx.usuario.id, decidido_em: new Date().toISOString() })
    .eq("id", id);
  if (error) return falhaDoBanco(error);
  await registrarEvento({ acao: "cadastro_recusado", usuarioId: ctx.usuario.id, tabela: "solicitacao_acesso", registroId: pedido.usuario_id, depois: { email: pedido.email, motivo: texto } });
  revalidatePath("/empresas/cadastros");
  revalidatePath("/empresas");
  return { ok: true, mensagem: "Cadastro recusado." };
}

import type { Metadata } from "next";
import { ListaCadastros, type Pedido } from "./lista";
import { Cabecalho } from "@/components/cabecalho";
import { exigirSuperAdmin } from "@/lib/contexto";
import { supabaseServidor } from "@/lib/supabase/server";
import { um } from "@/lib/utils";

export const metadata: Metadata = { title: "Cadastros" };

/** Super administrador: pedidos feitos em "Criar cadastro" — escolhe empresa e função, ou recusa. */
export default async function Cadastros() {
  await exigirSuperAdmin();
  const supabase = await supabaseServidor();
  const [{ data: pendentes }, { data: decididos }, { data: empresas }] = await Promise.all([
    supabase.from("solicitacao_acesso").select("id, nome, email, telefone, mensagem, status, criado_em").eq("status", "pendente").order("criado_em"),
    supabase
      .from("solicitacao_acesso")
      .select("id, nome, email, telefone, mensagem, status, perfil, motivo_recusa, criado_em, decidido_em, empresa:empresa_id(nome_fantasia)")
      .neq("status", "pendente")
      .order("decidido_em", { ascending: false })
      .limit(20),
    supabase.from("empresa").select("id, nome_fantasia").eq("ativa", true).is("arquivado_em", null).order("nome_fantasia"),
  ]);
  const historico: Pedido[] = (decididos ?? []).map((d) => ({ ...d, empresa: um(d.empresa as { nome_fantasia: string } | { nome_fantasia: string }[] | null)?.nome_fantasia ?? null }));

  return (
    <div className="max-w-4xl">
      <Cabecalho
        titulo="Cadastros"
        descricao="Pessoas que se cadastraram pela tela de entrada. Escolha a empresa e a função para liberar o acesso."
        voltar={{ href: "/empresas", rotulo: "Empresas" }}
      />
      <ListaCadastros pendentes={(pendentes ?? []) as Pedido[]} historico={historico} empresas={empresas ?? []} />
    </div>
  );
}

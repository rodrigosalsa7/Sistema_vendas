import type { Metadata } from "next";
import { ListaAcessos, type LinhaAcesso } from "./lista";
import { Cabecalho } from "@/components/cabecalho";
import { exigirAdministrador } from "@/lib/contexto";
import { supabaseServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Acessos" };

export default async function Acessos({ searchParams }: { searchParams: Promise<{ convidar?: string }> }) {
  const { convidar } = await searchParams;
  const ctx = await exigirAdministrador();
  const supabase = await supabaseServidor();
  const { data } = await supabase
    .from("usuario_empresa")
    .select("id, perfil, ativo, concedido_em, usuario:usuario_id(id, nome, email, telefone, ativo, ultimo_acesso_em)")
    .eq("empresa_id", ctx.empresa.id)
    .is("arquivado_em", null)
    .order("concedido_em", { ascending: true })
    .returns<LinhaAcesso[]>();

  return (
    <div className="max-w-4xl">
      <Cabecalho
        titulo="Acessos"
        descricao={`Quem entra em ${ctx.empresa.nome_fantasia} e o que cada um pode fazer. Cada empresa tem os próprios acessos.`}
        voltar={{ href: "/configuracoes", rotulo: "Configurações" }}
      />
      <ListaAcessos linhas={(data ?? []).filter((l) => l.usuario)} usuarioAtual={ctx.usuario.id} superAdmin={ctx.superAdmin} abrirConvite={convidar === "1"} />
    </div>
  );
}

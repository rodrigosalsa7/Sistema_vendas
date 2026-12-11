import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Cabecalho } from "@/components/cabecalho";
import { FormularioEmpresa } from "@/components/empresa/formulario-empresa";
import { exigirAdministrador, urlLogo } from "@/lib/contexto";
import { supabaseServidor } from "@/lib/supabase/server";
import type { Empresa } from "@/lib/tipos";

export const metadata: Metadata = { title: "Dados da empresa" };

export default async function DadosEmpresa() {
  const ctx = await exigirAdministrador();
  const supabase = await supabaseServidor();
  const { data } = await supabase.from("empresa").select("*").eq("id", ctx.empresa.id).maybeSingle<Empresa>();
  if (!data) notFound();

  return (
    <>
      <Cabecalho titulo="Dados da empresa" descricao={`Vale só para ${data.nome_fantasia}.`} voltar={{ href: "/configuracoes", rotulo: "Configurações" }} />
      <FormularioEmpresa key={data.id} empresa={data} logoUrl={urlLogo(data.logo_path)} />
    </>
  );
}

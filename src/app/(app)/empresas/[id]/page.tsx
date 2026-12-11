import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Cabecalho } from "@/components/cabecalho";
import { FormularioEmpresa } from "@/components/empresa/formulario-empresa";
import { exigirSuperAdmin, urlLogo } from "@/lib/contexto";
import { supabaseServidor } from "@/lib/supabase/server";
import type { Empresa } from "@/lib/tipos";

export const metadata: Metadata = { title: "Editar empresa" };

export default async function EditarEmpresa({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await exigirSuperAdmin();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await supabaseServidor();
  const { data } = await supabase.from("empresa").select("*").eq("id", id).is("arquivado_em", null).maybeSingle<Empresa>();
  if (!data) notFound();

  return (
    <>
      <Cabecalho
        titulo={data.nome_fantasia}
        descricao={data.ativa ? "Dados usados nos orçamentos, recibos e no app desta empresa." : "Empresa desativada: ninguém entra nela até ser reativada."}
        voltar={{ href: "/empresas", rotulo: "Empresas" }}
      />
      <FormularioEmpresa key={data.id} empresa={data} logoUrl={urlLogo(data.logo_path)} />
    </>
  );
}

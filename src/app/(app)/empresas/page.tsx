import { Plus, UserPlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ListaEmpresas, type LinhaEmpresa } from "./lista";
import { Cabecalho } from "@/components/cabecalho";
import { Button } from "@/components/ui/button";
import { exigirSuperAdmin, urlLogo } from "@/lib/contexto";
import { supabaseServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Empresas" };

export default async function Empresas() {
  const ctx = await exigirSuperAdmin();
  const supabase = await supabaseServidor();
  const [{ data: empresas }, { data: acessos }, { count: pendentes }] = await Promise.all([
    supabase.from("empresa").select("id, nome_fantasia, razao_social, cnpj, cidade, uf, logo_path, cor_primaria, ativa, criado_em").is("arquivado_em", null).order("ativa", { ascending: false }).order("nome_fantasia"),
    supabase.from("usuario_empresa").select("empresa_id").eq("ativo", true).is("arquivado_em", null),
    supabase.from("solicitacao_acesso").select("id", { count: "exact", head: true }).eq("status", "pendente"),
  ]);

  const contagem = new Map<string, number>();
  (acessos ?? []).forEach((a) => contagem.set(a.empresa_id, (contagem.get(a.empresa_id) ?? 0) + 1));
  const linhas: LinhaEmpresa[] = (empresas ?? []).map((e) => ({ ...e, logo_url: urlLogo(e.logo_path), pessoas: contagem.get(e.id) ?? 0 }));

  return (
    <div className="max-w-4xl">
      <Cabecalho
        titulo="Empresas"
        descricao="Cada empresa tem produtos, estoque, clientes, vendas, caixa e equipe separados."
        acoes={
          <>
            <Button variant={pendentes ? "default" : "outline"} render={<Link href="/empresas/cadastros" />}>
              <UserPlus /> Cadastros{pendentes ? ` (${pendentes})` : ""}
            </Button>
            <Button variant={pendentes ? "outline" : "default"} render={<Link href="/empresas/nova" />}>
              <Plus /> Nova empresa
            </Button>
          </>
        }
      />
      <ListaEmpresas linhas={linhas} empresaAtiva={ctx.empresa?.id ?? null} />
    </div>
  );
}

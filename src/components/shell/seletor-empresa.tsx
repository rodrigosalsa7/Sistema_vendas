"use client";

import { Building2, Check, ChevronsUpDown } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { trocarEmpresa } from "@/app/(app)/acoes";
import { LogoEmpresa } from "@/components/marca";
import { Painel } from "@/components/painel";
import { NOME_PERFIL, type EmpresaResumo } from "@/lib/tipos";
import { cn } from "@/lib/utils";

/**
 * Empresa ativa, sempre visível no topo. Tudo o que se vê e lança é desta empresa.
 */
export function SeletorEmpresa({ empresas, empresa, superAdmin }: { empresas: EmpresaResumo[]; empresa: EmpresaResumo | null; superAdmin: boolean }) {
  const [aberto, setAberto] = useState(false);
  const [pendente, iniciar] = useTransition();
  const router = useRouter();

  if (!empresa) {
    return superAdmin ? (
      <Link href="/empresas/nova" className="flex h-11 items-center gap-2 rounded-lg border border-dashed border-input px-3 text-sm font-medium">
        <Building2 className="size-4" /> Cadastrar a primeira empresa
      </Link>
    ) : (
      <span className="text-sm text-muted-foreground">Sem empresa</span>
    );
  }

  const escolher = (id: string) => {
    if (id === empresa.id) return setAberto(false);
    iniciar(async () => {
      const r = await trocarEmpresa(id);
      if (!r.ok) {
        toast.error(r.erro);
        return;
      }
      setAberto(false);
      toast.success(`Agora em ${r.dados?.nome}`);
      router.refresh();
    });
  };

  const varias = empresas.length > 1 || superAdmin;

  return (
    <>
      <button
        type="button"
        onClick={() => varias && setAberto(true)}
        aria-label={`Empresa ativa: ${empresa.nome_fantasia}${varias ? ". Trocar empresa" : ""}`}
        className={cn("flex h-12 min-w-0 items-center gap-2.5 rounded-lg py-1 pr-2 pl-1 text-left", varias && "hover:bg-muted")}
      >
        <LogoEmpresa nome={empresa.nome_fantasia} logoUrl={empresa.logo_url} cor={empresa.cor_primaria} />
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-[15px] font-semibold">{empresa.nome_fantasia}</span>
          <span className="block truncate text-xs text-muted-foreground">{NOME_PERFIL[empresa.perfil]}{superAdmin && " · Administrador geral"}</span>
        </span>
        {varias && <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />}
      </button>

      <Painel aberto={aberto} aoMudar={setAberto} titulo="Trocar de empresa" descricao="Produtos, clientes, vendas, caixa e documentos mudam junto com a empresa.">
        <ul className="-mx-2 space-y-1 py-1" aria-busy={pendente}>
          {empresas.map((e) => (
            <li key={e.id}>
              <button
                type="button"
                disabled={pendente}
                onClick={() => escolher(e.id)}
                className={cn("flex min-h-14 w-full items-center gap-3 rounded-lg px-2 text-left hover:bg-muted", e.id === empresa.id && "bg-marca-suave")}
              >
                <LogoEmpresa nome={e.nome_fantasia} logoUrl={e.logo_url} cor={e.cor_primaria} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{e.nome_fantasia}</span>
                  <span className="block text-xs text-muted-foreground">{NOME_PERFIL[e.perfil]}</span>
                </span>
                {e.id === empresa.id && <Check className="size-4 text-primary" />}
              </button>
            </li>
          ))}
        </ul>
        {superAdmin && (
          <Link href="/empresas" onClick={() => setAberto(false)} className="mt-2 flex h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium text-primary hover:bg-muted">
            <Building2 className="size-4" /> Gerenciar empresas
          </Link>
        )}
      </Painel>
    </>
  );
}

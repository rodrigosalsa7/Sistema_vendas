"use client";

import { EllipsisVertical } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { trocarEmpresa } from "@/app/(app)/acoes";
import { alterarStatusEmpresa } from "./acoes";
import { Confirmar } from "@/components/confirmar";
import { LogoEmpresa } from "@/components/marca";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { formatarCnpj } from "@/lib/formatacao";
import { cn } from "@/lib/utils";

export interface LinhaEmpresa {
  id: string;
  nome_fantasia: string;
  razao_social: string;
  cnpj: string | null;
  cidade: string | null;
  uf: string | null;
  logo_url: string | null;
  cor_primaria: string;
  ativa: boolean;
  pessoas: number;
}

export function ListaEmpresas({ linhas, empresaAtiva }: { linhas: LinhaEmpresa[]; empresaAtiva: string | null }) {
  const router = useRouter();
  const [desativando, setDesativando] = useState<LinhaEmpresa | null>(null);
  const [ocupado, iniciar] = useTransition();

  const reativar = (e: LinhaEmpresa) =>
    iniciar(async () => {
      const r = await alterarStatusEmpresa(e.id, true, "");
      if (!r.ok) return void toast.error(r.erro);
      toast.success(r.mensagem);
      router.refresh();
    });

  const entrar = (e: LinhaEmpresa) =>
    iniciar(async () => {
      const r = await trocarEmpresa(e.id);
      if (!r.ok) return void toast.error(r.erro);
      router.push("/inicio");
      router.refresh();
    });

  if (linhas.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border px-6 py-14 text-center">
        <p className="font-medium">Nenhuma empresa cadastrada</p>
        <p className="mt-1 text-sm text-muted-foreground">Cadastre a primeira para começar a usar o sistema.</p>
        <Button className="mt-4" render={<Link href="/empresas/nova" />}>
          Cadastrar empresa
        </Button>
      </div>
    );
  }

  return (
    <>
      <ul className="grid gap-2">
        {linhas.map((e) => (
          <li key={e.id} className={cn("flex items-center gap-3 rounded-xl border border-border bg-card p-3 md:p-4", !e.ativa && "bg-muted/40")}>
            <Link href={`/empresas/${e.id}`} className="flex min-w-0 flex-1 items-center gap-3">
              <LogoEmpresa nome={e.nome_fantasia} logoUrl={e.logo_url} cor={e.cor_primaria} className={cn("size-12 rounded-lg", !e.ativa && "grayscale")} />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="truncate font-medium">{e.nome_fantasia}</span>
                  {!e.ativa && <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">Desativada</span>}
                  {e.id === empresaAtiva && <span className="rounded-full bg-marca-suave px-2 py-0.5 text-xs font-medium text-primary">Em uso agora</span>}
                </span>
                <span className="block truncate text-sm text-muted-foreground">
                  {[e.cnpj && formatarCnpj(e.cnpj), e.cidade && `${e.cidade}${e.uf ? `/${e.uf}` : ""}`].filter(Boolean).join(" · ") || e.razao_social}
                </span>
                <span className="block text-xs text-muted-foreground numeros">
                  {e.pessoas} {e.pessoas === 1 ? "pessoa com acesso" : "pessoas com acesso"}
                </span>
              </span>
            </Link>
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label={`Ações para ${e.nome_fantasia}`} disabled={ocupado} />}>
                <EllipsisVertical />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuItem className="h-10" render={<Link href={`/empresas/${e.id}`} />}>
                  Editar dados
                </DropdownMenuItem>
                {e.ativa && e.id !== empresaAtiva && (
                  <DropdownMenuItem className="h-10" onClick={() => entrar(e)}>
                    Usar esta empresa
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                {e.ativa ? (
                  <DropdownMenuItem className="h-10 text-destructive" onClick={() => setDesativando(e)}>
                    Desativar
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem className="h-10" onClick={() => reativar(e)}>
                    Reativar
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </li>
        ))}
      </ul>

      <Confirmar
        aberto={Boolean(desativando)}
        aoMudar={(v) => !v && setDesativando(null)}
        titulo={`Desativar ${desativando?.nome_fantasia ?? ""}?`}
        descricao="Ninguém mais entra nesta empresa até você reativar. Nenhum dado é apagado."
        rotuloConfirmar="Desativar empresa"
        perigoso
        pedirMotivo
        aoConfirmar={async (motivo) => {
          const r = await alterarStatusEmpresa(desativando!.id, false, motivo);
          if (!r.ok) return void toast.error(r.erro);
          toast.success(r.mensagem);
          router.refresh();
        }}
      />
    </>
  );
}

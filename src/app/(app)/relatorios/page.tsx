import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Cabecalho } from "@/components/cabecalho";
import { contextoComEmpresa } from "@/lib/contexto";
import { pode } from "@/lib/dominio";
import { RELATORIOS } from "@/lib/relatorios-formato";

export const metadata: Metadata = { title: "Relatórios" };

export default async function Relatorios() {
  const ctx = await contextoComEmpresa();
  if (!pode.verRelatorios(ctx)) redirect("/inicio?aviso=sem-permissao");
  return (
    <div className="max-w-4xl">
      <Cabecalho titulo="Relatórios" descricao="Escolha o relatório, ajuste o período e baixe em PDF ou Excel." />
      <ul className="grid gap-3 sm:grid-cols-2">
        {RELATORIOS.filter((r) => r.id !== "margem" || pode.verCusto(ctx)).map((r, i) => (
          <li key={r.id}>
            <Link href={`/relatorios/${r.id}`} className="group flex h-full items-start gap-3 rounded-xl border border-border bg-card p-4 hover:border-foreground/30">
              <span className="numeros mt-0.5 text-xs text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{r.nome}</span>
                <span className="mt-0.5 block text-sm text-muted-foreground">{r.descricao}</span>
              </span>
              <ArrowRight className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

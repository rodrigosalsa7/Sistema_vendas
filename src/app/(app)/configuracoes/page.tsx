import { Building2, ChevronRight, DatabaseBackup, ScrollText, Sparkles, UserRound, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Cabecalho } from "@/components/cabecalho";
import { obterContexto } from "@/lib/contexto";
import { VERSAO_APP } from "@/lib/versao";

export const metadata: Metadata = { title: "Configurações" };

export default async function Configuracoes() {
  const ctx = await obterContexto();
  const admin = ctx.superAdmin || ctx.perfil === "administrador";
  const nomeEmpresa = ctx.empresa?.nome_fantasia ?? "empresa";

  const grupos = [
    {
      titulo: nomeEmpresa,
      itens: admin
        ? [
            { href: "/configuracoes/empresa", icone: Building2, nome: "Dados da empresa", texto: "CNPJ, endereço, logo, cor, Pix, orçamento, troca e estoque" },
            { href: "/configuracoes/acessos", icone: Users, nome: "Acessos", texto: "Quem entra nesta empresa e com qual perfil" },
            { href: "/configuracoes/auditoria", icone: ScrollText, nome: "Auditoria", texto: "Quem fez o quê e quando" },
            { href: "/configuracoes/backup", icone: DatabaseBackup, nome: "Cópia de segurança", texto: "Baixar todos os dados da empresa em Excel" },
          ]
        : [],
    },
    {
      titulo: "Sistema",
      itens: [
        ...(ctx.superAdmin ? [{ href: "/empresas", icone: Building2, nome: "Empresas", texto: "Incluir, editar e desativar empresas" }] : []),
        { href: "/configuracoes/conta", icone: UserRound, nome: "Minha conta", texto: "Nome, senha e tema" },
      ],
    },
  ].filter((g) => g.itens.length > 0);

  return (
    <div className="max-w-2xl">
      <Cabecalho titulo="Configurações" />
      <div className="space-y-8">
        {grupos.map((g) => (
          <section key={g.titulo} className="space-y-2">
            <h2 className="px-1 text-xs font-medium tracking-wider text-muted-foreground uppercase">{g.titulo}</h2>
            <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
              {g.itens.map((i) => (
                <li key={i.href}>
                  <Link href={i.href} className="flex min-h-16 items-center gap-4 px-4 py-3 hover:bg-muted/50">
                    <i.icone className="size-5 shrink-0 text-primary" strokeWidth={1.8} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{i.nome}</span>
                      <span className="block text-sm text-muted-foreground">{i.texto}</span>
                    </span>
                    <ChevronRight className="size-4 text-muted-foreground" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <p className="flex items-center gap-1.5 px-1 text-sm text-muted-foreground">
          <Sparkles className="size-4" /> Versão <span className="numeros">{VERSAO_APP}</span>
        </p>
      </div>
    </div>
  );
}

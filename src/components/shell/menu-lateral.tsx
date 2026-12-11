"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { abrirNovidades } from "@/components/versao";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { MarcaApp } from "@/components/shell/marca-app";
import { ativo, avisarEmBreve } from "@/components/shell/em-breve";
import { modulosVisiveis } from "@/lib/modulos";
import type { Perfil } from "@/lib/tipos";
import { cn } from "@/lib/utils";
import { VERSAO_APP } from "@/lib/versao";

/** Tablet: só ícones (72 px). Computador: ícones + nomes (256 px). Escondido no celular. */
export function MenuLateral({ perfil, superAdmin }: { perfil: Perfil | null; superAdmin: boolean }) {
  const caminho = usePathname();
  const modulos = modulosVisiveis(perfil, superAdmin);

  return (
    <aside className="sticky top-0 hidden h-dvh w-[72px] shrink-0 flex-col bg-tinta text-tinta-texto md:flex lg:w-64">
      <Link href="/inicio" className="flex h-16 items-center justify-center px-4 lg:justify-start lg:px-5" aria-label="Início">
        <span className="lg:hidden">
          <MarcaApp compacta />
        </span>
        <span className="hidden lg:inline">
          <MarcaApp />
        </span>
      </Link>

      <nav aria-label="Menu principal" className="flex-1 overflow-y-auto px-3 py-2">
        <ul className="space-y-0.5">
          {modulos.map((m) => {
            const Icone = m.icone;
            const selecionado = !m.chegaEm && ativo(caminho, m.href);
            const conteudo = (
              <>
                <Icone className="size-5 shrink-0" strokeWidth={selecionado ? 2.2 : 1.8} />
                <span className="hidden flex-1 truncate lg:inline">{m.nome}</span>
                {m.chegaEm && <span className="hidden rounded bg-white/[.06] px-1.5 py-0.5 text-[10px] font-medium text-tinta-suave lg:inline">{m.chegaEm}</span>}
              </>
            );
            const classe = cn(
              "relative flex h-11 items-center justify-center gap-3 rounded-lg px-3 text-left text-sm transition-colors lg:justify-start",
              selecionado ? "bg-[color-mix(in_oklab,var(--marca)_34%,var(--tinta))] font-semibold text-white" : "text-tinta-suave hover:bg-white/[.05] hover:text-tinta-texto",
              m.chegaEm && "opacity-50",
            );
            const item = m.chegaEm ? (
              <button type="button" className={cn(classe, "w-full")} onClick={() => avisarEmBreve(m.nome, m.chegaEm!)}>
                {conteudo}
              </button>
            ) : (
              <Link href={m.href} className={classe} aria-current={selecionado ? "page" : undefined}>
                {conteudo}
              </Link>
            );
            return (
              <li key={m.id}>
                <Tooltip>
                  <TooltipTrigger render={<div />}>{item}</TooltipTrigger>
                  <TooltipContent side="right" className="lg:hidden">
                    {m.nome}
                    {m.chegaEm && ` · ${m.chegaEm}`}
                  </TooltipContent>
                </Tooltip>
              </li>
            );
          })}
        </ul>
      </nav>

      <button type="button" onClick={abrirNovidades} className="m-3 rounded-lg px-3 py-2 text-left text-xs text-tinta-suave hover:bg-white/[.04] hover:text-tinta-texto">
        <span className="numeros">v{VERSAO_APP}</span>
        <span className="hidden lg:inline"> · Novidades</span>
      </button>
    </aside>
  );
}

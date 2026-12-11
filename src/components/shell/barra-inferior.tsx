"use client";

import { LayoutGrid } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Painel } from "@/components/painel";
import { ativo, avisarEmBreve } from "@/components/shell/em-breve";
import { PREFERENCIA_ATALHOS, modulosVisiveis } from "@/lib/modulos";
import type { Perfil } from "@/lib/tipos";
import { cn } from "@/lib/utils";


/** Celular: 3 atalhos conforme o perfil (ex.: Início, Vender, Orçamentos) e o Menu com todos os módulos. */
export function BarraInferior({ perfil, superAdmin }: { perfil: Perfil | null; superAdmin: boolean }) {
  const caminho = usePathname();
  const [menuAberto, setMenuAberto] = useState(false);
  const visiveis = modulosVisiveis(perfil, superAdmin);
  const atalhos = PREFERENCIA_ATALHOS.map((id) => visiveis.find((m) => m.id === id)).filter((m): m is NonNullable<typeof m> => Boolean(m)).slice(0, 3);

  return (
    <>
      <nav aria-label="Atalhos" className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        <ul className="grid grid-cols-4">
          {atalhos.map((m) => {
            const Icone = m.icone;
            const sel = !m.chegaEm && ativo(caminho, m.href);
            const classe = cn("flex h-16 w-full flex-col items-center justify-center gap-1 text-[11px] font-medium", sel ? "text-primary" : "text-muted-foreground", m.chegaEm && "opacity-50");
            return (
              <li key={m.id}>
                {m.chegaEm ? (
                  <button type="button" className={classe} onClick={() => avisarEmBreve(m.nome, m.chegaEm!)}>
                    <Icone className="size-[22px]" strokeWidth={1.8} />
                    {m.nome}
                  </button>
                ) : (
                  <Link href={m.href} className={classe} aria-current={sel ? "page" : undefined}>
                    <Icone className="size-[22px]" strokeWidth={sel ? 2.2 : 1.8} />
                    {m.nome}
                  </Link>
                )}
              </li>
            );
          })}
          <li className={cn(atalhos.length < 3 && `col-start-4`)}>
            <button type="button" onClick={() => setMenuAberto(true)} className="flex h-16 w-full flex-col items-center justify-center gap-1 text-[11px] font-medium text-muted-foreground">
              <LayoutGrid className="size-[22px]" strokeWidth={1.8} />
              Menu
            </button>
          </li>
        </ul>
      </nav>

      <Painel aberto={menuAberto} aoMudar={setMenuAberto} titulo="Menu">
        <GradeModulos perfil={perfil} superAdmin={superAdmin} aoEscolher={() => setMenuAberto(false)} />
      </Painel>
    </>
  );
}

/** Grade de botões grandes com ícone e nome. Usada no Início (celular) e no Menu. */
export function GradeModulos({ perfil, superAdmin, aoEscolher, contadores = {} }: { perfil: Perfil | null; superAdmin: boolean; aoEscolher?: () => void; contadores?: Record<string, string> }) {
  // Primeiro o que já funciona; depois o que chega nas próximas versões.
  const todos = modulosVisiveis(perfil, superAdmin).filter((m) => m.id !== "inicio");
  const modulos = [...todos.filter((m) => !m.chegaEm), ...todos.filter((m) => m.chegaEm)];
  return (
    <ul className="grid grid-cols-2 gap-2.5 min-[380px]:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
      {modulos.map((m) => {
        const Icone = m.icone;
        const classe = cn(
          "group relative flex aspect-[1.15] w-full flex-col justify-between rounded-xl border border-border bg-card p-3.5 text-left transition-colors",
          m.chegaEm ? "border-dashed bg-transparent text-muted-foreground" : "shadow-[0_1px_0_0_var(--border)] hover:border-foreground/20 active:bg-muted",
        );
        const conteudo = (
          <>
            <Icone className={cn("size-6", m.chegaEm ? "opacity-60" : "text-primary")} strokeWidth={1.7} />
            <span className="space-y-0.5">
              <span className={cn("block text-[15px] leading-tight font-medium", m.chegaEm ? "text-muted-foreground" : "text-foreground")}>{m.nome}</span>
              {m.chegaEm ? (
                <span className="block text-xs">Chega na {m.chegaEm}</span>
              ) : contadores[m.id] ? (
                <span className="block text-xs font-medium text-atraso">{contadores[m.id]}</span>
              ) : null}
            </span>
          </>
        );
        return (
          <li key={m.id}>
            {m.chegaEm ? (
              <button type="button" className={classe} onClick={() => avisarEmBreve(m.nome, m.chegaEm!)}>
                {conteudo}
              </button>
            ) : (
              <Link href={m.href} className={classe} onClick={aoEscolher}>
                {conteudo}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

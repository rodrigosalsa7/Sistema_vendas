"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";

/**
 * Alterna entre modo claro e escuro com um toque.
 * Os ícones trocam por CSS (classe .dark), então não há diferença entre servidor e navegador.
 */
export function BotaoTema({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  const alternar = () => setTheme(resolvedTheme === "dark" ? "light" : "dark");

  return (
    <button
      type="button"
      onClick={alternar}
      aria-label="Alternar entre modo claro e escuro"
      title="Modo claro / escuro"
      className={cn("grid size-11 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground", className)}
    >
      <Moon className="size-5 dark:hidden" />
      <Sun className="hidden size-5 dark:block" />
    </button>
  );
}

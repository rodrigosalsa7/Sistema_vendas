"use client";

import { Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { avisarEmBreve } from "@/components/shell/em-breve";
import { EVENTO_FORMULARIO_SUJO } from "@/lib/eventos";
import { acoesVisiveis } from "@/lib/modulos";
import type { Perfil } from "@/lib/tipos";
import { cn } from "@/lib/utils";

/**
 * Botão flutuante (+) com as ações mais usadas, conforme o perfil.
 * Some ao rolar para baixo e volta ao rolar para cima.
 */
export function BotaoAcoes({ perfil, superAdmin }: { perfil: Perfil | null; superAdmin: boolean }) {
  const [aberto, setAberto] = useState(false);
  const [escondido, setEscondido] = useState(false);
  const [formularioSujo, setFormularioSujo] = useState(false);
  const ultimoY = useRef(0);
  const router = useRouter();
  const acoes = acoesVisiveis(perfil, superAdmin);

  useEffect(() => {
    const aoRolar = () => {
      const y = window.scrollY;
      if (Math.abs(y - ultimoY.current) < 8) return;
      setEscondido(y > ultimoY.current && y > 120);
      ultimoY.current = y;
    };
    window.addEventListener("scroll", aoRolar, { passive: true });
    return () => window.removeEventListener("scroll", aoRolar);
  }, []);

  // Nunca cobre o botão Salvar: some enquanto houver formulário com alterações.
  useEffect(() => {
    const aoMudar = (e: Event) => setFormularioSujo(Boolean((e as CustomEvent<boolean>).detail));
    window.addEventListener(EVENTO_FORMULARIO_SUJO, aoMudar);
    return () => window.removeEventListener(EVENTO_FORMULARIO_SUJO, aoMudar);
  }, []);

  useEffect(() => {
    if (!aberto) return;
    const aoTeclar = (e: KeyboardEvent) => e.key === "Escape" && setAberto(false);
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [aberto]);

  if (acoes.length === 0 || formularioSujo) return null;

  return (
    <>
      {aberto && <div aria-hidden className="fixed inset-0 z-40 bg-background/70 backdrop-blur-[2px]" onClick={() => setAberto(false)} />}
      <div
        className={cn(
          "fixed right-4 z-50 flex flex-col items-end gap-3 transition-transform duration-200 md:right-8 md:bottom-8 [body:has([data-barra-fixa])_&]:hidden",
          "bottom-[calc(5rem+env(safe-area-inset-bottom))]",
          escondido && !aberto && "translate-y-[calc(100%+7rem)]",
        )}
      >
        {aberto && (
          <ul className="flex flex-col items-end gap-2" aria-label="Ações rápidas">
            {acoes.map((a, i) => (
              <li key={a.id} className="animate-in fade-in slide-in-from-bottom-2" style={{ animationDuration: `${120 + i * 25}ms` }}>
                <button
                  type="button"
                  onClick={() => {
                    setAberto(false);
                    if (a.chegaEm) avisarEmBreve(a.nome, a.chegaEm);
                    else router.push(a.href);
                  }}
                  className={cn(
                    "flex h-11 items-center gap-2 rounded-full border border-border bg-card px-4 text-sm font-medium shadow-sm",
                    a.chegaEm && "text-muted-foreground",
                  )}
                >
                  {a.nome}
                  {a.chegaEm && <span className="text-[11px] font-normal">{a.chegaEm}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
        <button
          type="button"
          aria-expanded={aberto}
          aria-label={aberto ? "Fechar ações rápidas" : "Ações rápidas"}
          onClick={() => setAberto((v) => !v)}
          className="grid size-14 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-[0_6px_20px_-6px_color-mix(in_oklab,var(--marca)_70%,transparent)] transition-transform active:scale-95"
        >
          {aberto ? <X className="size-6" /> : <Plus className="size-6" />}
        </button>
      </div>
    </>
  );
}

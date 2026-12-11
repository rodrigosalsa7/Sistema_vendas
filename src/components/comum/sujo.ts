"use client";

import { useEffect } from "react";
import { EVENTO_FORMULARIO_SUJO } from "@/lib/eventos";

/** Esconde o botão (+) enquanto houver alteração sem salvar e avisa antes de sair da página. */
export function useFormularioSujo(sujo: boolean) {
  useEffect(() => {
    window.dispatchEvent(new CustomEvent(EVENTO_FORMULARIO_SUJO, { detail: sujo }));
    if (!sujo) return;
    const aviso = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", aviso);
    return () => window.removeEventListener("beforeunload", aviso);
  }, [sujo]);
  useEffect(() => () => void window.dispatchEvent(new CustomEvent(EVENTO_FORMULARIO_SUJO, { detail: false })), []);
}

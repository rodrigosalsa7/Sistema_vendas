"use client";

import { useSyncExternalStore } from "react";

/** true quando a consulta de mídia bate. No servidor assume celular (mobile-first). */
export function useMedia(consulta: string) {
  return useSyncExternalStore(
    (avisar) => {
      const mql = window.matchMedia(consulta);
      mql.addEventListener("change", avisar);
      return () => mql.removeEventListener("change", avisar);
    },
    () => window.matchMedia(consulta).matches,
    () => false,
  );
}

export const useTelaGrande = () => useMedia("(min-width: 768px)");

"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

export function RegistrarServiceWorker() {
  const caminho = usePathname();

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/sw.js")
      .then(() => caches.open("vf-estaticos-v1").then((c) => c.add("/offline")))
      .catch(() => {});
  }, []);

  // Fora da sessão (saiu, sessão expirou): apaga as páginas guardadas para consulta offline.
  useEffect(() => {
    if (caminho !== "/entrar" || !("caches" in window)) return;
    void caches.delete("vf-paginas-v1");
    navigator.serviceWorker?.controller?.postMessage("limpar-paginas");
  }, [caminho]);

  return null;
}

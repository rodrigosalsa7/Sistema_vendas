"use client";

import { useEffect, useRef, useState } from "react";
import { sair } from "@/app/(app)/acoes";
import { Button } from "@/components/ui/button";

const LIMITE_MS = 30 * 60_000;
const AVISO_MS = 60_000;
const PING_MS = 4 * 60_000;

/**
 * Encerra a sessão após 30 minutos sem uso, com aviso 1 minuto antes.
 * Uso dentro da página (digitar, rolar) é informado ao servidor a cada 4 minutos,
 * para o proxy não encerrar a sessão de quem está preenchendo um formulário longo.
 */
export function GuardaInatividade() {
  const ultimaAcao = useRef(0);
  const ultimoPing = useRef(0);
  const [restante, setRestante] = useState<number | null>(null);

  useEffect(() => {
    ultimaAcao.current = Date.now();
    ultimoPing.current = Date.now();
    const marcar = () => {
      ultimaAcao.current = Date.now();
    };
    const eventos = ["pointerdown", "keydown", "scroll", "touchstart"] as const;
    eventos.forEach((e) => window.addEventListener(e, marcar, { passive: true }));

    const timer = window.setInterval(() => {
      const agora = Date.now();
      const parado = agora - ultimaAcao.current;
      if (parado >= LIMITE_MS) {
        window.clearInterval(timer);
        void sair("inatividade");
        return;
      }
      setRestante(parado >= LIMITE_MS - AVISO_MS ? Math.ceil((LIMITE_MS - parado) / 1000) : null);
      if (ultimaAcao.current > ultimoPing.current && agora - ultimoPing.current > PING_MS) {
        ultimoPing.current = agora;
        void fetch("/api/sessao", { method: "POST" }).catch(() => {});
      }
    }, 1000);

    return () => {
      eventos.forEach((e) => window.removeEventListener(e, marcar));
      window.clearInterval(timer);
    };
  }, []);

  if (restante === null) return null;

  return (
    <div role="alertdialog" aria-live="assertive" className="fixed inset-x-3 top-3 z-[70] mx-auto flex max-w-md items-center gap-3 rounded-xl bg-tinta px-4 py-3 text-sm text-tinta-texto shadow-lg">
      <span className="flex-1">
        Por segurança, você sai em <strong className="numeros">{restante}s</strong> por falta de uso.
      </span>
      <Button size="sm" onClick={() => (ultimaAcao.current = Date.now())}>
        Continuar
      </Button>
    </div>
  );
}

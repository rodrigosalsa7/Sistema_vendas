"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { emitirRecibo } from "@/app/(app)/vendas/acoes";
import { Button } from "@/components/ui/button";

export function BotaoEmitir({ pagamentoId }: { pagamentoId: string }) {
  const router = useRouter();
  const [ocupado, iniciar] = useTransition();
  return (
    <Button
      size="sm"
      disabled={ocupado}
      onClick={() =>
        iniciar(async () => {
          const r = await emitirRecibo(pagamentoId);
          if (!r.ok) return void toast.error(r.erro);
          router.push(`/recibos/${r.dados!.id}`);
        })
      }
    >
      {ocupado ? "Emitindo…" : "Emitir"}
    </Button>
  );
}

"use client";

import { Button } from "@/components/ui/button";

export default function Erro({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto max-w-md space-y-3 py-16 text-center">
      <p className="font-display text-4xl">Algo deu errado</p>
      <p className="text-muted-foreground">Nada foi perdido. Tente de novo; se continuar, avise o administrador.</p>
      <Button onClick={reset}>Tentar de novo</Button>
    </div>
  );
}

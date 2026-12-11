"use client";

import { forwardRef } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const formato = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function textoDeCentavos(centavos: number | null | undefined) {
  return centavos === null || centavos === undefined ? "" : formato.format(centavos / 100);
}

interface CampoDinheiroProps extends Omit<React.ComponentProps<typeof Input>, "value" | "onChange" | "defaultValue"> {
  valor: number | null;
  aoMudar: (centavos: number | null) => void;
}

/**
 * Campo de R$ no jeito da maquininha: cada número digitado entra pela direita
 * (1, 2, 3, 4, 5 → 123,45). Abre o teclado numérico no celular.
 */
export const CampoDinheiro = forwardRef<HTMLInputElement, CampoDinheiroProps>(function CampoDinheiro({ valor, aoMudar, className, ...props }, ref) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">R$</span>
      <Input
        ref={ref}
        inputMode="numeric"
        autoComplete="off"
        className={cn("pl-9 text-right numeros", className)}
        value={textoDeCentavos(valor)}
        onChange={(e) => {
          const digitos = e.target.value.replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, 11);
          aoMudar(digitos === "" ? null : Number(digitos));
        }}
        {...props}
      />
    </div>
  );
});

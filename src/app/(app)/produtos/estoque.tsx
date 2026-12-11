import { cn } from "@/lib/utils";

/** Situação do estoque em relação ao mínimo. */
export type SituacaoEstoque = "sem" | "baixo" | "ok";
export function situacaoEstoque(estoque: number, minimo: number): SituacaoEstoque {
  if (estoque <= 0) return "sem";
  if (estoque <= minimo) return "baixo";
  return "ok";
}

const TOM: Record<SituacaoEstoque, string> = {
  sem: "bg-atraso-suave text-atraso",
  baixo: "bg-parcial-suave text-parcial",
  ok: "bg-ok-suave text-ok",
};

/** "12 un." verde, amarelo no mínimo, vermelho zerado. */
export function PilulaEstoque({ estoque, minimo, className }: { estoque: number; minimo: number; className?: string }) {
  const s = situacaoEstoque(estoque, minimo);
  return (
    <span
      title={s === "sem" ? "Sem estoque" : s === "baixo" ? `No mínimo (${minimo})` : `Mínimo: ${minimo}`}
      className={cn("inline-flex h-6 shrink-0 items-center gap-1 rounded-full px-2.5 text-xs font-medium whitespace-nowrap numeros", TOM[s], className)}
    >
      {s === "sem" ? "Sem estoque" : `${estoque} un.`}
    </span>
  );
}

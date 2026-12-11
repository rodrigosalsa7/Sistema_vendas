import { cn } from "@/lib/utils";

const TONS = {
  ok: "bg-ok-suave text-ok",
  parcial: "bg-parcial-suave text-parcial",
  atraso: "bg-atraso-suave text-atraso",
  rascunho: "bg-muted text-rascunho",
  marca: "bg-marca-suave text-primary",
  neutro: "bg-muted text-muted-foreground",
} as const;
export type Tom = keyof typeof TONS;

/** Etiqueta de status com as cores combinadas: verde quitado, amarelo parcial, vermelho atrasado, cinza rascunho. */
export function Selo({ tom = "neutro", children, className }: { tom?: Tom; children: React.ReactNode; className?: string }) {
  return <span className={cn("inline-flex h-6 shrink-0 items-center gap-1 rounded-full px-2.5 text-xs font-medium whitespace-nowrap", TONS[tom], className)}>{children}</span>;
}

export const TOM_STATUS_ORCAMENTO: Record<string, Tom> = { rascunho: "rascunho", enviado: "marca", aprovado: "ok", recusado: "neutro", vencido: "atraso" };
export const TOM_STATUS_FINANCEIRO: Record<string, Tom> = { aguardando: "rascunho", parcial: "parcial", quitado: "ok", atraso: "atraso", cancelada: "neutro" };

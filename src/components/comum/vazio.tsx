import { cn } from "@/lib/utils";

export function Vazio({ titulo, descricao, children, className }: { titulo: string; descricao?: string; children?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-xl border border-dashed border-border px-6 py-12 text-center", className)}>
      <p className="font-medium">{titulo}</p>
      {descricao && <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">{descricao}</p>}
      {children && <div className="mt-4 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  );
}

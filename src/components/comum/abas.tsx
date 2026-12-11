import Link from "next/link";
import { cn } from "@/lib/utils";

/** Abas por link (?aba=), renderizadas no servidor: cada aba busca só o que precisa. */
export function AbasLink({ abas, atual, base }: { abas: { id: string; nome: string; contagem?: number }[]; atual: string; base: string }) {
  return (
    <nav aria-label="Seções" className="-mx-4 mb-6 flex gap-1 overflow-x-auto border-b border-border px-4 md:mx-0 md:px-0">
      {abas.map((a) => {
        const sel = a.id === atual;
        return (
          <Link
            key={a.id}
            href={a.id === abas[0].id ? base : `${base}${base.includes("?") ? "&" : "?"}aba=${a.id}`}
            scroll={false}
            aria-current={sel ? "page" : undefined}
            className={cn(
              "-mb-px inline-flex h-11 shrink-0 items-center gap-1.5 border-b-2 px-3 text-sm font-medium whitespace-nowrap",
              sel ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {a.nome}
            {a.contagem !== undefined && a.contagem > 0 && <span className="rounded-full bg-muted px-1.5 text-xs numeros">{a.contagem}</span>}
          </Link>
        );
      })}
    </nav>
  );
}

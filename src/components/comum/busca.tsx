"use client";

import { Search, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** Campo de busca que atualiza o endereço (?q=) enquanto digita. */
export function Busca({ placeholder, className, parametro = "q" }: { placeholder: string; className?: string; parametro?: string }) {
  const router = useRouter();
  const caminho = usePathname();
  const params = useSearchParams();
  const [texto, setTexto] = useState(params.get(parametro) ?? "");
  const [, iniciar] = useTransition();
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(espera.current), []);

  const aplicar = (valor: string) => {
    clearTimeout(espera.current);
    espera.current = setTimeout(() => {
      const novo = new URLSearchParams(params.toString());
      if (valor.trim()) novo.set(parametro, valor.trim());
      else novo.delete(parametro);
      novo.delete("pagina");
      iniciar(() => router.replace(`${caminho}${novo.size ? `?${novo}` : ""}`, { scroll: false }));
    }, 250);
  };

  return (
    <div className={cn("relative", className)}>
      <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        className="pr-10 pl-9"
        value={texto}
        onChange={(e) => {
          setTexto(e.target.value);
          aplicar(e.target.value);
        }}
      />
      {texto && (
        <button
          type="button"
          aria-label="Limpar busca"
          className="absolute top-1/2 right-1 grid size-9 -translate-y-1/2 place-items-center rounded-md text-muted-foreground hover:text-foreground"
          onClick={() => {
            setTexto("");
            aplicar("");
          }}
        >
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}

/** Filtros em "pílulas" que mudam um parâmetro do endereço. */
export function Filtros({ opcoes, parametro, atual }: { opcoes: { valor: string; rotulo: string; contagem?: number }[]; parametro: string; atual: string }) {
  const router = useRouter();
  const caminho = usePathname();
  const params = useSearchParams();
  return (
    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0" role="tablist">
      {opcoes.map((o) => {
        const sel = o.valor === atual;
        return (
          <button
            key={o.valor}
            type="button"
            role="tab"
            aria-selected={sel}
            onClick={() => {
              const novo = new URLSearchParams(params.toString());
              if (o.valor) novo.set(parametro, o.valor);
              else novo.delete(parametro);
              router.replace(`${caminho}${novo.size ? `?${novo}` : ""}`, { scroll: false });
            }}
            className={cn(
              "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm whitespace-nowrap",
              sel ? "border-foreground bg-foreground text-background" : "border-border bg-card text-muted-foreground hover:text-foreground",
            )}
          >
            {o.rotulo}
            {o.contagem !== undefined && <span className={cn("numeros text-xs", sel ? "opacity-70" : "")}>{o.contagem}</span>}
          </button>
        );
      })}
    </div>
  );
}

"use client";

import { LoaderCircle, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { buscarClientes } from "@/app/(app)/clientes/acoes";
import { Input } from "@/components/ui/input";
import { formatarTelefone, mascararCpf } from "@/lib/formatacao";

export type ClienteBuscado = Awaited<ReturnType<typeof buscarClientes>>[number];

/** Busca de cliente com resultados enquanto digita (nome, CPF ou telefone). */
export function BuscaCliente({ aoEscolher, autoFocus }: { aoEscolher: (c: ClienteBuscado) => void; autoFocus?: boolean }) {
  const [texto, setTexto] = useState("");
  const [resultados, setResultados] = useState<ClienteBuscado[] | null>(null);
  const [buscando, setBuscando] = useState(false);
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined);
  const ultima = useRef(0);

  useEffect(() => () => clearTimeout(espera.current), []);

  const buscar = (valor: string) => {
    setTexto(valor);
    clearTimeout(espera.current);
    if (valor.trim().length < 2) {
      setResultados(null);
      return;
    }
    espera.current = setTimeout(async () => {
      const id = ++ultima.current;
      setBuscando(true);
      const r = await buscarClientes(valor);
      if (id === ultima.current) {
        setResultados(r);
        setBuscando(false);
      }
    }, 250);
  };

  return (
    <div className="grid gap-2">
      <div className="relative">
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input type="search" autoFocus={autoFocus} aria-label="Buscar cliente" placeholder="Buscar cliente por nome, CPF ou telefone" className="pl-9" value={texto} onChange={(e) => buscar(e.target.value)} />
        {buscando && <LoaderCircle className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />}
      </div>
      {resultados && (
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
          {resultados.length === 0 && <li className="px-4 py-3 text-sm text-muted-foreground">Nenhum cliente encontrado.</li>}
          {resultados.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => aoEscolher(c)} className="flex min-h-12 w-full flex-col justify-center px-4 py-2 text-left hover:bg-muted/40">
                <span className="font-medium">{c.nome}</span>
                <span className="text-sm text-muted-foreground numeros">{[mascararCpf(c.cpf), formatarTelefone(c.telefone)].filter(Boolean).join(" · ")}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

"use client";

import { PackageSearch, ScanBarcode, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { formatarCentavos } from "@/lib/formatacao";
import { cn } from "@/lib/utils";
import type { ProdutoBalcao } from "./tipos";

const normalizar = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

interface Props {
  produtos: ProdutoBalcao[];
  noCarrinho: Map<string, number>;
  venderSemEstoque: boolean;
  /** No orçamento o estoque é só informativo. */
  ignorarEstoque?: boolean;
  aoEscolher: (p: ProdutoBalcao) => void;
}

/** Vitrine do balcão: busca por nome, código ou categoria; Enter com o código exato adiciona (leitor de código de barras). */
export function Vitrine({ produtos, noCarrinho, venderSemEstoque, ignorarEstoque, aoEscolher }: Props) {
  const [busca, setBusca] = useState("");
  const [categoria, setCategoria] = useState<string | null>(null);

  const categorias = useMemo(() => [...new Set(produtos.map((p) => p.categoria).filter((c): c is string => Boolean(c)))].sort((a, b) => a.localeCompare(b, "pt-BR")), [produtos]);

  const lista = useMemo(() => {
    const termo = normalizar(busca.trim());
    return produtos.filter((p) => {
      if (categoria && p.categoria !== categoria) return false;
      if (!termo) return true;
      return normalizar(`${p.nome} ${p.codigo} ${p.categoria ?? ""}`).includes(termo);
    });
  }, [produtos, busca, categoria]);

  const escolher = (p: ProdutoBalcao) => {
    aoEscolher(p);
  };

  const aoTeclar = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const termo = busca.trim().toUpperCase();
    const exato = produtos.find((p) => p.codigo.toUpperCase() === termo);
    const alvo = exato ?? (lista.length === 1 ? lista[0] : null);
    if (alvo) {
      escolher(alvo);
      setBusca("");
    }
  };

  return (
    <div className="grid gap-3">
      <div className="relative">
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          onKeyDown={aoTeclar}
          placeholder="Buscar produto por nome ou código"
          aria-label="Buscar produto"
          className="h-12 pr-10 pl-9 text-base"
          enterKeyHint="search"
        />
        <ScanBarcode aria-hidden className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground" />
      </div>

      {categorias.length > 1 && (
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
          {[null, ...categorias].map((c) => (
            <button
              key={c ?? "todas"}
              type="button"
              onClick={() => setCategoria(c)}
              className={cn(
                "h-9 shrink-0 rounded-full border px-3.5 text-sm transition-colors",
                categoria === c ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:border-foreground/30",
              )}
            >
              {c ?? "Todas"}
            </button>
          ))}
        </div>
      )}

      {lista.length === 0 ? (
        <div className="grid place-items-center gap-2 rounded-xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">
          <PackageSearch className="size-6" />
          {produtos.length === 0 ? "Nenhum produto cadastrado ainda." : "Nenhum produto com essa busca."}
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
          {lista.map((p) => {
            const qtd = noCarrinho.get(p.id) ?? 0;
            const disponivel = p.estoque - qtd;
            const esgotado = !ignorarEstoque && !venderSemEstoque && disponivel <= 0;
            return (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => escolher(p)}
                  disabled={esgotado}
                  className={cn(
                    "group relative flex h-full w-full flex-col overflow-hidden rounded-xl border bg-card text-left transition-all hover:-translate-y-0.5 hover:shadow-md active:translate-y-0 disabled:pointer-events-none disabled:opacity-45",
                    qtd > 0 ? "border-primary ring-2 ring-primary/20" : "border-border",
                  )}
                >
                  <span className="relative block aspect-[4/3] w-full bg-muted">
                    {p.foto_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.foto_url} alt="" loading="lazy" className="size-full object-cover" />
                    ) : (
                      <span className="grid size-full place-items-center font-display text-2xl text-muted-foreground/60">{p.nome.slice(0, 2).toUpperCase()}</span>
                    )}
                    {qtd > 0 && <span className="absolute top-2 right-2 grid h-7 min-w-7 place-items-center rounded-full bg-primary px-2 text-sm font-semibold text-primary-foreground codigo shadow">{qtd}</span>}
                  </span>
                  <span className="flex flex-1 flex-col gap-1 p-2.5">
                    <span className="line-clamp-2 text-sm leading-snug font-medium">{p.nome}</span>
                    <span className="mt-auto flex items-end justify-between gap-2">
                      <span className="font-semibold codigo">{formatarCentavos(p.preco_centavos)}</span>
                      <span className={cn("text-[11px] codigo", disponivel <= 0 ? "text-atraso" : "text-muted-foreground")}>
                        {esgotado ? "sem estoque" : `${p.codigo} · ${p.estoque} un`}
                      </span>
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

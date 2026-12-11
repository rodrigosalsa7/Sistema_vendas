"use client";

import { Gift, Minus, Plus, ShoppingBag, Trash2, Truck } from "lucide-react";
import { useState } from "react";
import { CampoDinheiro } from "@/components/comum/campo-dinheiro";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { formatarCentavos } from "@/lib/formatacao";
import { cn } from "@/lib/utils";
import type { Ajustes, LinhaCarrinho } from "./tipos";

interface ItensProps {
  linhas: LinhaCarrinho[];
  estoque: Map<string, number>;
  limitarEstoque: boolean;
  aoMudar: (chave: string, campos: Partial<LinhaCarrinho>) => void;
  aoRemover: (chave: string) => void;
}

/** Linhas do carrinho: quantidade, preço (toque para mudar), brinde e remover. */
export function ItensCarrinho({ linhas, estoque, limitarEstoque, aoMudar, aoRemover }: ItensProps) {
  const [editandoPreco, setEditandoPreco] = useState<string | null>(null);

  if (!linhas.length) {
    return (
      <div className="grid place-items-center gap-2 rounded-xl border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
        <ShoppingBag className="size-6" />
        Toque nos produtos para montar a venda.
      </div>
    );
  }

  return (
    <ul className="divide-y divide-border">
      {linhas.map((l) => {
        const maximo = l.produto_id && limitarEstoque ? (estoque.get(l.produto_id) ?? 0) : Infinity;
        return (
          <li key={l.chave} className="flex gap-3 py-3">
            <span className="relative size-12 shrink-0 overflow-hidden rounded-lg bg-muted">
              {l.foto_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={l.foto_url} alt="" className="size-full object-cover" />
              ) : (
                <span className="grid size-full place-items-center text-xs text-muted-foreground">{l.descricao.slice(0, 2).toUpperCase()}</span>
              )}
              {l.brinde && (
                <span className="absolute inset-x-0 bottom-0 bg-ok py-px text-center text-[9px] font-semibold text-white uppercase">brinde</span>
              )}
            </span>
            <div className="grid min-w-0 flex-1 gap-1.5">
              <div className="flex items-start gap-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{l.descricao}</span>
                  {l.codigo && <span className="block text-xs text-muted-foreground codigo">{l.codigo}</span>}
                </span>
                <span className={cn("text-sm font-semibold codigo", l.brinde && "text-muted-foreground line-through")}>{formatarCentavos(l.quantidade * l.preco)}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="flex items-center rounded-lg border border-border">
                  <button type="button" aria-label="Diminuir" className="grid size-8 place-items-center text-muted-foreground hover:text-foreground" onClick={() => (l.quantidade > 1 ? aoMudar(l.chave, { quantidade: l.quantidade - 1 }) : aoRemover(l.chave))}>
                    <Minus className="size-3.5" />
                  </button>
                  <input
                    aria-label="Quantidade"
                    inputMode="numeric"
                    className="h-8 w-9 bg-transparent text-center text-sm codigo outline-none"
                    value={l.quantidade}
                    onChange={(e) => {
                      const n = Math.max(1, Math.min(Number(e.target.value.replace(/\D/g, "")) || 1, maximo, 9999));
                      aoMudar(l.chave, { quantidade: n });
                    }}
                  />
                  <button type="button" aria-label="Aumentar" disabled={l.quantidade >= maximo} className="grid size-8 place-items-center text-muted-foreground hover:text-foreground disabled:opacity-30" onClick={() => aoMudar(l.chave, { quantidade: l.quantidade + 1 })}>
                    <Plus className="size-3.5" />
                  </button>
                </div>
                {editandoPreco === l.chave ? (
                  <CampoDinheiro autoFocus className="h-8 w-28 text-sm" valor={l.preco} aoMudar={(v) => aoMudar(l.chave, { preco: v ?? 0 })} onBlur={() => setEditandoPreco(null)} aria-label="Preço unitário" />
                ) : (
                  <button type="button" onClick={() => setEditandoPreco(l.chave)} className="h-8 rounded-lg px-2 text-xs text-muted-foreground codigo underline-offset-2 hover:bg-muted hover:underline" title="Mudar o preço só nesta venda">
                    {formatarCentavos(l.preco)} un
                  </button>
                )}
                <span className="flex-1" />
                <button
                  type="button"
                  aria-pressed={l.brinde}
                  title={l.brinde ? "Tirar do brinde" : "Dar de brinde"}
                  onClick={() => aoMudar(l.chave, { brinde: !l.brinde })}
                  className={cn("grid size-8 place-items-center rounded-lg transition-colors", l.brinde ? "bg-ok-suave text-ok" : "text-muted-foreground hover:bg-muted")}
                >
                  <Gift className="size-4" />
                </button>
                <button type="button" aria-label="Remover" onClick={() => aoRemover(l.chave)} className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-atraso-suave hover:text-atraso">
                  <Trash2 className="size-4" />
                </button>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Desconto (R$ ou %) e frete (cobrado ou cortesia). */
export function AjustesCarrinho({ ajustes, aoMudar }: { ajustes: Ajustes; aoMudar: (a: Partial<Ajustes>) => void }) {
  return (
    <div className="grid gap-3">
      <div className="grid gap-1.5">
        <span className="text-sm font-medium">Desconto</span>
        <div className="flex gap-2">
          <div className="flex shrink-0 rounded-lg border border-border p-0.5" role="radiogroup" aria-label="Tipo de desconto">
            {(["reais", "pct"] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={ajustes.descontoTipo === t}
                onClick={() => aoMudar({ descontoTipo: t })}
                className={cn("h-9 w-11 rounded-md text-sm font-medium", ajustes.descontoTipo === t ? "bg-foreground text-background" : "text-muted-foreground")}
              >
                {t === "reais" ? "R$" : "%"}
              </button>
            ))}
          </div>
          {ajustes.descontoTipo === "reais" ? (
            <CampoDinheiro aria-label="Desconto em reais" valor={ajustes.descontoCentavos || null} aoMudar={(v) => aoMudar({ descontoCentavos: v ?? 0 })} />
          ) : (
            <div className="relative flex-1">
              <Input
                aria-label="Desconto em porcentagem"
                inputMode="decimal"
                className="pr-8 text-right codigo"
                value={ajustes.descontoPct ? String(ajustes.descontoPct).replace(".", ",") : ""}
                onChange={(e) => {
                  const n = Number(e.target.value.replace(/[^\d,]/g, "").replace(",", "."));
                  aoMudar({ descontoPct: Number.isFinite(n) ? Math.min(n, 100) : 0 });
                }}
                placeholder="0"
              />
              <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">%</span>
            </div>
          )}
        </div>
      </div>
      <div className="grid gap-1.5">
        <span className="flex items-center gap-1.5 text-sm font-medium">
          <Truck className="size-4 text-muted-foreground" /> Frete / entrega
        </span>
        <div className="flex items-center gap-3">
          <div className="flex-1">
            <CampoDinheiro aria-label="Valor do frete" valor={ajustes.freteCentavos || null} aoMudar={(v) => aoMudar({ freteCentavos: v ?? 0 })} className={cn(ajustes.freteCortesia && "line-through opacity-60")} />
          </div>
          <label className="flex shrink-0 items-center gap-2 text-sm">
            <Switch checked={ajustes.freteCortesia} onCheckedChange={(v) => aoMudar({ freteCortesia: v })} />
            Cortesia
          </label>
        </div>
      </div>
    </div>
  );
}

export function LinhaTotal({ rotulo, valor, destaque, sinal, riscado }: { rotulo: string; valor: number; destaque?: boolean; sinal?: "-" | "+"; riscado?: boolean }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-3", destaque ? "text-lg font-semibold" : "text-sm text-muted-foreground")}>
      <span>{rotulo}</span>
      <span className={cn("codigo", riscado && "line-through", destaque && "text-2xl text-foreground")}>
        {sinal && valor > 0 ? `${sinal} ` : ""}
        {formatarCentavos(valor)}
      </span>
    </div>
  );
}

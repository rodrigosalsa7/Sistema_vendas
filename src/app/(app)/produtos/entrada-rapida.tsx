"use client";

import { ImageOff, Minus, Plus, Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { movimentar } from "./acoes";
import { Campo } from "@/components/campo";
import { Painel } from "@/components/painel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface ProdutoEntrada {
  id: string;
  codigo: string;
  nome: string;
  estoque: number;
  foto: string | null;
}

const sem = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * Entrada de mercadoria sem sair da lista: escolhe o produto (nome ou código), quantas chegaram, e pronto.
 * O painel continua aberto para lançar o próximo item da mesma nota.
 */
export function EntradaRapida({ aberto, produtos }: { aberto: boolean; produtos: ProdutoEntrada[] }) {
  const router = useRouter();
  const caminho = usePathname();
  const params = useSearchParams();
  const [busca, setBusca] = useState("");
  const [escolhido, setEscolhido] = useState<ProdutoEntrada | null>(null);
  const [quantidade, setQuantidade] = useState(1);
  const [motivo, setMotivo] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [lancados, setLancados] = useState<{ nome: string; qtd: number; saldo: number }[]>([]);

  const fechar = () => {
    const novo = new URLSearchParams(params.toString());
    novo.delete("entrada");
    router.replace(`${caminho}${novo.size ? `?${novo}` : ""}`, { scroll: false });
    setEscolhido(null);
    setBusca("");
    setLancados([]);
  };

  const filtrados = useMemo(() => {
    const t = sem(busca.trim());
    if (!t) return produtos.slice(0, 30);
    const exato = produtos.filter((p) => p.codigo.toLowerCase() === t);
    if (exato.length) return exato;
    return produtos.filter((p) => sem(`${p.nome} ${p.codigo}`).includes(t)).slice(0, 30);
  }, [busca, produtos]);

  const lancar = async () => {
    if (!escolhido) return;
    setOcupado(true);
    const r = await movimentar(escolhido.id, { tipo: "entrada", quantidade, motivo: motivo || "Entrada de mercadoria" });
    setOcupado(false);
    if (!r.ok) return void toast.error(r.erro);
    toast.success(r.mensagem);
    setLancados((l) => [{ nome: escolhido.nome, qtd: quantidade, saldo: r.dados!.saldo }, ...l]);
    setEscolhido(null);
    setBusca("");
    setQuantidade(1);
    router.refresh();
  };

  return (
    <Painel
      aberto={aberto}
      aoMudar={(v) => !v && fechar()}
      titulo="Entrada de estoque"
      descricao="Chegou mercadoria? Lance item por item. O painel continua aberto para o próximo."
      rodape={
        escolhido ? (
          <>
            <Button variant="outline" onClick={() => setEscolhido(null)} disabled={ocupado}>
              Trocar produto
            </Button>
            <Button onClick={() => void lancar()} disabled={ocupado || quantidade < 1}>
              {ocupado ? "Lançando…" : `Somar ${quantidade} un.`}
            </Button>
          </>
        ) : (
          <Button variant="outline" onClick={fechar}>
            Concluir
          </Button>
        )
      }
    >
      <div className="grid gap-4">
        {!escolhido ? (
          <>
            <div className="relative">
              <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input autoFocus type="search" className="pl-9" placeholder="Nome ou código do produto" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar produto" />
            </div>
            <ul className="-mx-1 max-h-72 overflow-y-auto">
              {filtrados.length === 0 && <li className="px-2 py-6 text-center text-sm text-muted-foreground">Nenhum produto com esse nome ou código.</li>}
              {filtrados.map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => setEscolhido(p)} className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-muted">
                    <Miniatura foto={p.foto} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{p.nome}</span>
                      <span className="block text-xs text-muted-foreground">
                        <span className="codigo">{p.codigo}</span> · {p.estoque} em estoque
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-3">
              <Miniatura foto={escolhido.foto} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{escolhido.nome}</span>
                <span className="block text-xs text-muted-foreground">
                  <span className="codigo">{escolhido.codigo}</span> · hoje: {escolhido.estoque} → depois: <strong className="text-foreground">{escolhido.estoque + quantidade}</strong>
                </span>
              </span>
            </div>
            <Campo id="qtd-entrada" rotulo="Quantas chegaram">
              <Contador valor={quantidade} aoMudar={setQuantidade} id="qtd-entrada" />
            </Campo>
            <Campo id="motivo-entrada" rotulo="Observação" opcional dica="Ex.: nota 1234, fornecedor X.">
              <Input id="motivo-entrada" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Entrada de mercadoria" />
            </Campo>
          </>
        )}

        {lancados.length > 0 && (
          <div className="rounded-xl bg-muted/60 p-3 text-sm">
            <p className="mb-1 font-medium">Lançados agora</p>
            <ul className="space-y-0.5 text-muted-foreground">
              {lancados.map((l, i) => (
                <li key={i} className="flex justify-between gap-2">
                  <span className="truncate">{l.nome}</span>
                  <span className="shrink-0 numeros">
                    +{l.qtd} → {l.saldo}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Painel>
  );
}

export function Miniatura({ foto, className }: { foto: string | null; className?: string }) {
  return (
    <span className={cn("grid size-11 shrink-0 place-items-center overflow-hidden rounded-lg bg-muted text-muted-foreground/60", className)}>
      {foto ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={foto} alt="" className="size-full object-cover" />
      ) : (
        <ImageOff className="size-4" />
      )}
    </span>
  );
}

/** − 3 + com botões grandes para o toque. */
export function Contador({ id, valor, aoMudar, minimo = 0 }: { id: string; valor: number; aoMudar: (v: number) => void; minimo?: number }) {
  return (
    <div className="flex items-center gap-2">
      <Button type="button" variant="outline" size="icon" aria-label="Menos" onClick={() => aoMudar(Math.max(minimo, valor - 1))} disabled={valor <= minimo}>
        <Minus />
      </Button>
      <Input
        id={id}
        type="number"
        inputMode="numeric"
        min={minimo}
        className="w-24 text-center text-lg font-semibold numeros"
        value={Number.isNaN(valor) ? "" : valor}
        onChange={(e) => aoMudar(Math.max(minimo, Math.floor(Number(e.target.value) || 0)))}
      />
      <Button type="button" variant="outline" size="icon" aria-label="Mais" onClick={() => aoMudar(valor + 1)}>
        <Plus />
      </Button>
    </div>
  );
}

"use client";

import { Check, ImageOff, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { salvarCatalogo } from "./acoes";
import { Campo } from "@/components/campo";
import { useFormularioSujo } from "@/components/comum/sujo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { formatarCentavos } from "@/lib/formatacao";
import { cn } from "@/lib/utils";

export interface ProdutoEscolha {
  id: string;
  codigo: string;
  nome: string;
  categoria: string | null;
  preco_centavos: number;
  estoque: number;
  foto: string | null;
}

export interface CatalogoEditavel {
  id: string;
  nome: string;
  subtitulo: string | null;
  mostrar_precos: boolean;
  mostrar_codigos: boolean;
  produto_ids: string[];
}

const sem = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const SEM_CATEGORIA = "Sem categoria";

export function EditorCatalogo({ catalogo, produtos }: { catalogo: CatalogoEditavel | null; produtos: ProdutoEscolha[] }) {
  const router = useRouter();
  const [nome, setNome] = useState(catalogo?.nome ?? "");
  const [subtitulo, setSubtitulo] = useState(catalogo?.subtitulo ?? "");
  const [precos, setPrecos] = useState(catalogo?.mostrar_precos ?? true);
  const [codigos, setCodigos] = useState(catalogo?.mostrar_codigos ?? true);
  const [escolhidos, setEscolhidos] = useState<Set<string>>(new Set(catalogo?.produto_ids ?? []));
  const [busca, setBusca] = useState("");
  const [categoria, setCategoria] = useState<string>("");
  const [soComEstoque, setSoComEstoque] = useState(false);
  const [soEscolhidos, setSoEscolhidos] = useState(false);
  const [sujo, setSujo] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  useFormularioSujo(sujo);

  const mudou = <T,>(f: (v: T) => void) => (v: T) => {
    f(v);
    setSujo(true);
  };

  const categorias = useMemo(() => [...new Set(produtos.map((p) => p.categoria ?? SEM_CATEGORIA))].sort((a, b) => a.localeCompare(b, "pt-BR")), [produtos]);

  const visiveis = useMemo(() => {
    const t = sem(busca.trim());
    return produtos.filter(
      (p) =>
        (!categoria || (p.categoria ?? SEM_CATEGORIA) === categoria) &&
        (!soComEstoque || p.estoque > 0) &&
        (!soEscolhidos || escolhidos.has(p.id)) &&
        (!t || sem(`${p.nome} ${p.codigo} ${p.categoria ?? ""}`).includes(t)),
    );
  }, [produtos, busca, categoria, soComEstoque, soEscolhidos, escolhidos]);

  const alternar = (id: string) => {
    setEscolhidos((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
    setSujo(true);
  };

  const todosVisiveisMarcados = visiveis.length > 0 && visiveis.every((p) => escolhidos.has(p.id));
  const marcarVisiveis = () => {
    setEscolhidos((s) => {
      const n = new Set(s);
      for (const p of visiveis) {
        if (todosVisiveisMarcados) n.delete(p.id);
        else n.add(p.id);
      }
      return n;
    });
    setSujo(true);
  };

  // Produtos que saíram (desativados) continuam no catálogo salvo, mas não aparecem no PDF.
  const validos = produtos.filter((p) => escolhidos.has(p.id));

  const salvar = async () => {
    setOcupado(true);
    const r = await salvarCatalogo(catalogo?.id ?? null, { nome, subtitulo, mostrar_precos: precos, mostrar_codigos: codigos, produto_ids: validos.map((p) => p.id) });
    setOcupado(false);
    if (!r.ok) return void toast.error(r.erro);
    setSujo(false);
    toast.success(r.mensagem);
    if (catalogo) router.refresh();
    else router.replace(`/catalogos/${r.dados!.id}`);
  };

  return (
    <div className="grid gap-6">
      <section className="grid gap-4 rounded-2xl border border-border bg-card p-4 md:p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo id="cat-nome" rotulo="Nome do catálogo">
            <Input id="cat-nome" value={nome} maxLength={80} placeholder="Ex.: Coleção Verão" onChange={(e) => mudou(setNome)(e.target.value)} />
          </Campo>
          <Campo id="cat-sub" rotulo="Subtítulo" opcional>
            <Input id="cat-sub" value={subtitulo} maxLength={160} placeholder="Ex.: Peças a pronta entrega" onChange={(e) => mudou(setSubtitulo)(e.target.value)} />
          </Campo>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-3">
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={precos} onCheckedChange={mudou(setPrecos)} /> Mostrar preços
          </label>
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={codigos} onCheckedChange={mudou(setCodigos)} /> Mostrar códigos
          </label>
        </div>
      </section>

      <section className="grid gap-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="text-lg font-semibold">Produtos</h2>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            <label className="flex items-center gap-2">
              <Switch size="sm" checked={soComEstoque} onCheckedChange={setSoComEstoque} /> Só com estoque
            </label>
            <label className="flex items-center gap-2">
              <Switch size="sm" checked={soEscolhidos} onCheckedChange={setSoEscolhidos} /> Só os escolhidos
            </label>
          </div>
        </div>
        <div className="relative">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" className="pl-9" placeholder="Buscar por nome, código ou categoria" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar produto" />
        </div>
        {categorias.length > 1 && (
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0">
            {["", ...categorias].map((c) => {
              const total = produtos.filter((p) => !c || (p.categoria ?? SEM_CATEGORIA) === c);
              const marcados = total.filter((p) => escolhidos.has(p.id)).length;
              return (
                <button
                  key={c || "todas"}
                  type="button"
                  onClick={() => setCategoria(c)}
                  className={cn(
                    "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm whitespace-nowrap",
                    categoria === c ? "border-foreground bg-foreground text-background" : "border-border bg-card text-muted-foreground hover:text-foreground",
                  )}
                >
                  {c || "Todas"}
                  <span className="text-xs numeros opacity-70">
                    {marcados}/{total.length}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {visiveis.length > 0 && (
          <div>
            <Button type="button" variant="outline" size="sm" onClick={marcarVisiveis}>
              {todosVisiveisMarcados ? "Desmarcar" : "Marcar"} {categoria ? `todos de ${categoria}` : busca ? "os encontrados" : "todos"} ({visiveis.length})
            </Button>
          </div>
        )}

        {produtos.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border px-6 py-10 text-center text-sm text-muted-foreground">Cadastre produtos para montar o catálogo.</p>
        ) : visiveis.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Nenhum produto com esse filtro.</p>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {visiveis.map((p) => {
              const sel = escolhidos.has(p.id);
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={sel}
                    onClick={() => alternar(p.id)}
                    className={cn("relative flex h-full w-full flex-col overflow-hidden rounded-xl border bg-card text-left transition", sel ? "border-primary ring-2 ring-primary/30" : "border-border opacity-80 hover:opacity-100")}
                  >
                    <span className="relative block aspect-square bg-muted">
                      {p.foto ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.foto} alt="" loading="lazy" className="size-full object-cover" />
                      ) : (
                        <span className="grid size-full place-items-center text-muted-foreground/60">
                          <ImageOff className="size-6" />
                        </span>
                      )}
                      <span className={cn("absolute top-2 right-2 grid size-6 place-items-center rounded-full border-2", sel ? "border-primary bg-primary text-primary-foreground" : "border-white bg-black/20")}>
                        {sel && <Check className="size-3.5" />}
                      </span>
                    </span>
                    <span className="grid gap-0.5 p-2.5">
                      <span className="line-clamp-2 text-sm leading-snug font-medium">{p.nome}</span>
                      <span className="flex items-center justify-between gap-1 text-xs text-muted-foreground">
                        <span className="codigo">{p.codigo}</span>
                        <span className="numeros">{formatarCentavos(p.preco_centavos)}</span>
                      </span>
                      {p.estoque <= 0 && <span className="text-xs text-atraso">Sem estoque</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div data-barra-fixa className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 flex items-center justify-between gap-3 rounded-2xl border border-border bg-card/95 p-3 shadow-lg backdrop-blur md:bottom-4">
        <span className="text-sm">
          <strong className="numeros">{validos.length}</strong> {validos.length === 1 ? "produto escolhido" : "produtos escolhidos"}
          {sujo && <span className="block text-xs text-muted-foreground">Alterações não salvas</span>}
        </span>
        <Button onClick={() => void salvar()} disabled={ocupado || !nome.trim() || validos.length === 0}>
          {ocupado ? "Salvando…" : catalogo ? "Salvar catálogo" : "Criar catálogo"}
        </Button>
      </div>
    </div>
  );
}

import { FileSpreadsheet, ImageOff, PackagePlus, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EntradaRapida } from "./entrada-rapida";
import { PilulaEstoque, situacaoEstoque } from "./estoque";
import { Cabecalho } from "@/components/cabecalho";
import { Busca, Filtros } from "@/components/comum/busca";
import { Vazio } from "@/components/comum/vazio";
import { Button } from "@/components/ui/button";
import { urlFotoProduto } from "@/lib/arquivos";
import { contextoComEmpresa } from "@/lib/contexto";
import { diaSP, hojeSP, pode, somarDias } from "@/lib/dominio";
import { formatarCentavos } from "@/lib/formatacao";
import { supabaseServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Produtos" };

const sem = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export default async function Produtos({ searchParams }: { searchParams: Promise<{ q?: string; ver?: string; cat?: string; entrada?: string }> }) {
  const { q, ver = "", cat = "", entrada } = await searchParams;
  const ctx = await contextoComEmpresa();
  const supabase = await supabaseServidor();
  const verCusto = pode.verCusto(ctx);

  const { data: empresa } = await supabase.from("empresa").select("dias_produto_parado").eq("id", ctx.empresa.id).maybeSingle();
  const dias = empresa?.dias_produto_parado ?? 60;
  const hoje = hojeSP();
  const inicio = somarDias(hoje, -dias);

  const [{ data: produtos }, custos, { data: giro }] = await Promise.all([
    supabase
      .from("produto")
      .select("id, codigo, nome, categoria, preco_centavos, estoque, estoque_minimo, foto_path, ativo, criado_em")
      .eq("empresa_id", ctx.empresa.id)
      .is("arquivado_em", null)
      .order("nome")
      .limit(2000),
    verCusto ? supabase.from("produto_custo").select("produto_id, custo_centavos").eq("empresa_id", ctx.empresa.id) : Promise.resolve({ data: [] as { produto_id: string; custo_centavos: number }[] }),
    supabase.rpc("giro_produtos", { p_empresa: ctx.empresa.id, p_inicio: inicio, p_fim: hoje }),
  ]);

  const todos = produtos ?? [];
  const custo = new Map((custos.data ?? []).map((c) => [c.produto_id, c.custo_centavos]));
  const vendidos = new Map(((giro ?? []) as { produto_id: string; quantidade: number; ultima_venda: string | null }[]).map((g) => [g.produto_id, g]));
  const parado = (p: (typeof todos)[number]) => p.ativo && p.estoque > 0 && diaSP(p.criado_em) < inicio && !Number(vendidos.get(p.id)?.quantidade ?? 0);

  const ativos = todos.filter((p) => p.ativo);
  const grupos: Record<string, typeof todos> = {
    "": ativos,
    baixo: ativos.filter((p) => situacaoEstoque(p.estoque, p.estoque_minimo) === "baixo"),
    sem: ativos.filter((p) => p.estoque <= 0),
    parados: todos.filter(parado),
    inativos: todos.filter((p) => !p.ativo),
  };
  const categorias = [...new Set(ativos.map((p) => p.categoria).filter((c): c is string => Boolean(c)))].sort((a, b) => a.localeCompare(b, "pt-BR"));

  const termo = sem((q ?? "").trim());
  const lista = (grupos[ver] ?? ativos).filter(
    (p) => (!cat || p.categoria === cat) && (!termo || sem(`${p.nome} ${p.codigo} ${p.categoria ?? ""}`).includes(termo)),
  );

  const valorEmEstoque = ativos.reduce((t, p) => t + Math.max(p.estoque, 0) * p.preco_centavos, 0);
  const custoEmEstoque = verCusto ? ativos.reduce((t, p) => t + Math.max(p.estoque, 0) * (custo.get(p.id) ?? 0), 0) : 0;

  return (
    <div className="max-w-6xl">
      <Cabecalho
        titulo="Produtos"
        descricao={`${ativos.length} ativos · ${ativos.reduce((t, p) => t + Math.max(p.estoque, 0), 0)} peças em estoque · ${formatarCentavos(valorEmEstoque)} a preço de venda${verCusto && custoEmEstoque ? ` (${formatarCentavos(custoEmEstoque)} de custo)` : ""}`}
        acoes={
          <>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- planilha baixada, não é página */}
            <Button variant="outline" size="icon" aria-label="Baixar planilha" title="Baixar planilha" render={<a href="/produtos/exportar" />}>
              <FileSpreadsheet />
            </Button>
            {pode.movimentarEstoque(ctx) && (
              <Button variant="outline" render={<Link href="/produtos?entrada=1" scroll={false} />}>
                <PackagePlus /> <span className="hidden sm:inline">Entrada</span>
              </Button>
            )}
            {pode.editarProdutos(ctx) && (
              <Button render={<Link href="/produtos/novo" />}>
                <Plus /> Novo
              </Button>
            )}
          </>
        }
      />

      <div className="mb-4 grid gap-3">
        <Busca placeholder="Nome, código ou categoria" />
        <Filtros
          parametro="ver"
          atual={ver}
          opcoes={[
            { valor: "", rotulo: "Todos", contagem: grupos[""].length },
            { valor: "baixo", rotulo: "Estoque baixo", contagem: grupos.baixo.length },
            { valor: "sem", rotulo: "Sem estoque", contagem: grupos.sem.length },
            { valor: "parados", rotulo: `Parados há ${dias} dias`, contagem: grupos.parados.length },
            { valor: "inativos", rotulo: "Inativos", contagem: grupos.inativos.length },
          ]}
        />
        {categorias.length > 1 && <Filtros parametro="cat" atual={cat} opcoes={[{ valor: "", rotulo: "Todas as categorias" }, ...categorias.map((c) => ({ valor: c, rotulo: c }))]} />}
      </div>

      {ver === "parados" && grupos.parados.length > 0 && (
        <p className="mb-4 rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
          Estes produtos têm estoque e não venderam nos últimos {dias} dias. Que tal uma promoção, um destaque no catálogo ou um brinde?
        </p>
      )}

      {lista.length === 0 ? (
        <Vazio
          titulo={termo || cat ? "Nenhum produto encontrado" : todos.length === 0 ? "Nenhum produto cadastrado" : "Nada por aqui"}
          descricao={todos.length === 0 ? "Cadastre seus produtos com foto, preço e estoque. O código sai sozinho." : termo ? "Confira o que digitou." : undefined}
        >
          {todos.length === 0 && pode.editarProdutos(ctx) && (
            <Button render={<Link href="/produtos/novo" />}>
              <Plus /> Cadastrar produto
            </Button>
          )}
        </Vazio>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {lista.map((p) => {
            const foto = urlFotoProduto(p.foto_path);
            const c = custo.get(p.id);
            const margem = verCusto && c && p.preco_centavos ? Math.round(((p.preco_centavos - c) / p.preco_centavos) * 100) : null;
            return (
              <li key={p.id}>
                <Link href={`/produtos/${p.id}`} className="group flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card transition-colors hover:border-foreground/25">
                  <div className="relative aspect-square bg-muted">
                    {foto ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={foto} alt="" loading="lazy" className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
                    ) : (
                      <div className="grid size-full place-items-center text-muted-foreground/60">
                        <ImageOff className="size-7" />
                      </div>
                    )}
                    <span className="absolute top-2 left-2 rounded-md bg-background/90 px-1.5 py-0.5 text-xs codigo shadow-sm">{p.codigo}</span>
                    {!p.ativo && <span className="absolute top-2 right-2 rounded-md bg-foreground/80 px-1.5 py-0.5 text-xs text-background">Inativo</span>}
                  </div>
                  <div className="flex flex-1 flex-col gap-1 p-3">
                    <span className="line-clamp-2 text-sm leading-snug font-medium">{p.nome}</span>
                    {p.categoria && <span className="truncate text-xs text-muted-foreground">{p.categoria}</span>}
                    <div className="mt-auto flex items-end justify-between gap-2 pt-2">
                      <span className="leading-tight">
                        <span className="block font-semibold numeros">{formatarCentavos(p.preco_centavos)}</span>
                        {margem !== null && <span className="block text-xs text-muted-foreground numeros">margem {margem}%</span>}
                      </span>
                      <PilulaEstoque estoque={p.estoque} minimo={p.estoque_minimo} />
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {pode.movimentarEstoque(ctx) && (
        <EntradaRapida aberto={entrada === "1"} produtos={ativos.map((p) => ({ id: p.id, codigo: p.codigo, nome: p.nome, estoque: p.estoque, foto: urlFotoProduto(p.foto_path) }))} />
      )}
    </div>
  );
}

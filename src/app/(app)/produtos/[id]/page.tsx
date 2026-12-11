import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PilulaEstoque } from "../estoque";
import { categoriasDe } from "../dados";
import { EditarProduto } from "./editar";
import { MovimentarEstoque } from "./movimentar";
import { Cabecalho } from "@/components/cabecalho";
import { urlFotoProduto } from "@/lib/arquivos";
import { contextoComEmpresa } from "@/lib/contexto";
import { dataCurta, diaSP, hojeSP, NOME_MOVIMENTO, pode, somarDias } from "@/lib/dominio";
import { formatarCentavos, formatarDataHora } from "@/lib/formatacao";
import { supabaseServidor } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Produto" };

export default async function PaginaProduto({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await contextoComEmpresa();
  const supabase = await supabaseServidor();
  const verCusto = pode.verCusto(ctx);
  const hoje = hojeSP();

  const { data: p } = await supabase
    .from("produto")
    .select("id, codigo, nome, categoria, descricao, preco_centavos, estoque, estoque_minimo, foto_path, ativo, criado_em")
    .eq("id", id)
    .eq("empresa_id", ctx.empresa.id)
    .is("arquivado_em", null)
    .maybeSingle();
  if (!p) notFound();

  const [{ data: custo }, { data: movimentos }, { data: giro }, categorias] = await Promise.all([
    verCusto ? supabase.from("produto_custo").select("custo_centavos").eq("produto_id", id).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from("movimento_estoque").select("id, tipo, quantidade, saldo_apos, motivo, venda_id, criado_em").eq("produto_id", id).order("criado_em", { ascending: false }).limit(60),
    supabase.rpc("giro_produtos", { p_empresa: ctx.empresa.id, p_inicio: somarDias(hoje, -90), p_fim: hoje }),
    categoriasDe(supabase, ctx.empresa.id),
  ]);
  const g = ((giro ?? []) as { produto_id: string; quantidade: number; faturado_centavos: number; ultima_venda: string | null }[]).find((x) => x.produto_id === id);
  const foto = urlFotoProduto(p.foto_path);
  const podeEditar = pode.editarProdutos(ctx);
  const custoCentavos = custo?.custo_centavos ?? null;

  return (
    <div className="max-w-5xl">
      <Cabecalho titulo={p.nome} descricao={[`Código ${p.codigo}`, p.categoria, !p.ativo && "Inativo"].filter(Boolean).join(" · ")} voltar={{ href: "/produtos", rotulo: "Produtos" }} />

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="order-2 lg:order-1">
          {podeEditar ? (
            <section className="rounded-2xl border border-border bg-card p-4 md:p-6">
              <EditarProduto
                produto={{ id: p.id, codigo: p.codigo, nome: p.nome, categoria: p.categoria, descricao: p.descricao, preco_centavos: p.preco_centavos, custo_centavos: custoCentavos, estoque_minimo: p.estoque_minimo, foto_path: p.foto_path, ativo: p.ativo }}
                empresaId={ctx.empresa.id}
                fotoUrl={foto}
                categorias={categorias}
                verCusto={verCusto}
              />
            </section>
          ) : (
            <section className="overflow-hidden rounded-2xl border border-border bg-card">
              {foto && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={foto} alt={p.nome} className="aspect-square w-full max-w-sm object-cover" />
              )}
              <div className="space-y-2 p-4">
                <p className="text-2xl font-semibold numeros">{formatarCentavos(p.preco_centavos)}</p>
                {p.descricao && <p className="text-sm whitespace-pre-line text-muted-foreground">{p.descricao}</p>}
              </div>
            </section>
          )}

          <section className="mt-6">
            <h2 className="mb-3 text-lg font-semibold">Movimentações</h2>
            {(movimentos ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhuma movimentação ainda.</p>
            ) : (
              <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
                {(movimentos ?? []).map((m) => {
                  const entra = m.quantidade > 0;
                  return (
                    <li key={m.id} className="flex items-center gap-3 px-3 py-2.5 md:px-4">
                      <span className={cn("grid size-8 shrink-0 place-items-center rounded-full", entra ? "bg-ok-suave text-ok" : "bg-atraso-suave text-atraso")}>
                        {entra ? <ArrowDownLeft className="size-4" /> : <ArrowUpRight className="size-4" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium">
                          {NOME_MOVIMENTO[m.tipo] ?? m.tipo}
                          {m.venda_id && (
                            <Link href={`/vendas/${m.venda_id}`} className="ml-2 text-xs font-normal text-primary underline-offset-2 hover:underline">
                              ver venda
                            </Link>
                          )}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">{[formatarDataHora(m.criado_em), m.motivo && m.motivo !== NOME_MOVIMENTO[m.tipo] ? m.motivo : null].filter(Boolean).join(" · ")}</span>
                      </span>
                      <span className="text-right text-sm numeros">
                        <span className={cn("block font-semibold", entra ? "text-ok" : "text-atraso")}>
                          {entra ? "+" : ""}
                          {m.quantidade}
                        </span>
                        <span className="block text-xs text-muted-foreground">saldo {m.saldo_apos}</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        <aside className="order-1 space-y-4 lg:order-2">
          <section className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs tracking-wide text-muted-foreground uppercase">Em estoque</p>
                <p className="text-4xl font-semibold tracking-tight numeros">{p.estoque}</p>
                <p className="text-xs text-muted-foreground">mínimo {p.estoque_minimo}</p>
              </div>
              <PilulaEstoque estoque={p.estoque} minimo={p.estoque_minimo} />
            </div>
            {pode.movimentarEstoque(ctx) && <MovimentarEstoque produtoId={p.id} estoque={p.estoque} />}
          </section>

          <section className="grid grid-cols-2 gap-3 rounded-2xl border border-border bg-card p-4 text-sm">
            <Info rotulo="Preço" valor={formatarCentavos(p.preco_centavos)} />
            {verCusto && <Info rotulo="Custo" valor={custoCentavos ? formatarCentavos(custoCentavos) : "—"} />}
            {verCusto && custoCentavos !== null && custoCentavos > 0 && p.preco_centavos > 0 && <Info rotulo="Margem" valor={`${Math.round(((p.preco_centavos - custoCentavos) / p.preco_centavos) * 100)}%`} />}
            <Info rotulo="Vendidos (90 dias)" valor={`${Number(g?.quantidade ?? 0)} un.`} />
            {pode.verValores(ctx) && <Info rotulo="Faturado (90 dias)" valor={formatarCentavos(Number(g?.faturado_centavos ?? 0))} />}
            <Info rotulo="Última venda" valor={g?.ultima_venda ? dataCurta(diaSP(g.ultima_venda)) : "Nunca"} />
          </section>
        </aside>
      </div>
    </div>
  );
}

function Info({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{rotulo}</p>
      <p className="font-medium numeros">{valor}</p>
    </div>
  );
}

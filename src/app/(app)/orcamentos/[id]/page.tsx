import { CalendarDays, Gift, Receipt, Truck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AcoesOrcamento } from "./acoes-orcamento";
import { Cabecalho } from "@/components/cabecalho";
import { ContatoRapido } from "@/components/comum/contato";
import { Selo, TOM_STATUS_ORCAMENTO } from "@/components/comum/selo";
import { urlFotoProduto } from "@/lib/arquivos";
import { contextoComEmpresa } from "@/lib/contexto";
import { FORMAS_VENDA, NOME_STATUS_ORCAMENTO, dataCurta, hojeSP, numeroComRevisao, pode, statusEfetivoOrcamento, type FormaVenda } from "@/lib/dominio";
import { formatarCentavos, formatarTelefone } from "@/lib/formatacao";
import { supabaseServidor } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Orçamento" };

export default async function PaginaOrcamento({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ enviar?: string }> }) {
  const { id } = await params;
  const { enviar } = await searchParams;
  const ctx = await contextoComEmpresa();
  if (!pode.verValores(ctx)) redirect("/inicio?aviso=sem-permissao");
  const supabase = await supabaseServidor();

  const { data: o } = await supabase
    .from("orcamento")
    .select("*, cliente:cliente_id(id, nome, telefone, email, cpf)")
    .eq("id", id)
    .eq("empresa_id", ctx.empresa.id)
    .maybeSingle();
  if (!o) notFound();

  const [{ data: itens }, { data: revisoes }, { data: venda }] = await Promise.all([
    supabase.from("orcamento_item").select("id, produto_id, codigo, descricao, quantidade, preco_unitario_centavos, brinde, produto:produto_id(foto_path, estoque)").eq("orcamento_id", id).is("arquivado_em", null).order("ordem"),
    supabase.from("orcamento").select("id, revisao, status, atual, valor_total_centavos, criado_em").eq("empresa_id", ctx.empresa.id).eq("numero", o.numero).order("revisao"),
    o.venda_id ? supabase.from("venda").select("id, numero").eq("id", o.venda_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);

  const cliente = (Array.isArray(o.cliente) ? o.cliente[0] : o.cliente) as { id: string; nome: string; telefone: string | null; email: string | null; cpf: string | null };
  const status = statusEfetivoOrcamento(o.status, o.validade, hojeSP());
  const titulo = numeroComRevisao(o.numero, o.revisao);
  const lista = (itens ?? []).map((i) => {
    const p = (Array.isArray(i.produto) ? i.produto[0] : i.produto) as { foto_path: string | null; estoque: number } | null;
    return { ...i, foto: urlFotoProduto(p?.foto_path), estoque: p?.estoque ?? null };
  });
  const faltaEstoque = lista.filter((i) => i.produto_id && i.estoque !== null && i.estoque < i.quantidade);

  return (
    <div className="max-w-4xl">
      <Cabecalho
        titulo={`Orçamento ${titulo}`}
        descricao={`Criado em ${dataCurta(o.criado_em)}${o.validade ? ` · válido até ${dataCurta(o.validade)}` : ""}`}
        voltar={{ href: "/orcamentos", rotulo: "Orçamentos" }}
        acoes={
          <AcoesOrcamento
            orcamento={{ id: o.id, numero: o.numero, revisao: o.revisao, status: o.status, efetivo: status, atual: o.atual, total: o.valor_total_centavos, validade: o.validade }}
            cliente={cliente}
            podeMontar={pode.montarOrcamento(ctx)}
            abrirEnvio={enviar === "1"}
            faltaEstoque={faltaEstoque.map((i) => `${i.descricao} (tem ${i.estoque})`)}
          />
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Selo tom={TOM_STATUS_ORCAMENTO[status]}>{NOME_STATUS_ORCAMENTO[status]}</Selo>
        {!o.atual && <Selo>Revisão antiga</Selo>}
        {venda && (
          <Link href={`/vendas/${venda.id}`} className="inline-flex items-center gap-1 rounded-full bg-ok-suave px-2.5 py-0.5 text-xs font-medium text-ok hover:underline">
            <Receipt className="size-3.5" /> Virou a venda {venda.numero}
          </Link>
        )}
        {o.status === "recusado" && o.motivo_recusa && <span className="text-sm text-muted-foreground">Motivo: {o.motivo_recusa}</span>}
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="grid gap-5">
          <section className="overflow-hidden rounded-2xl border border-border bg-card">
            <ul className="divide-y divide-border">
              {lista.map((i) => (
                <li key={i.id} className="flex items-center gap-3 px-4 py-3">
                  <span className="size-12 shrink-0 overflow-hidden rounded-lg bg-muted">
                    {i.foto ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={i.foto} alt="" className="size-full object-cover" />
                    ) : (
                      <span className="grid size-full place-items-center text-xs text-muted-foreground">{i.descricao.slice(0, 2).toUpperCase()}</span>
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{i.descricao}</span>
                    <span className="block text-sm text-muted-foreground codigo">
                      {i.codigo ? `${i.codigo} · ` : ""}
                      {i.quantidade} × {formatarCentavos(i.preco_unitario_centavos)}
                    </span>
                  </span>
                  {i.brinde ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-ok-suave px-2 py-0.5 text-xs font-medium text-ok">
                      <Gift className="size-3.5" /> Brinde
                    </span>
                  ) : (
                    <span className="font-medium codigo">{formatarCentavos(i.quantidade * i.preco_unitario_centavos)}</span>
                  )}
                </li>
              ))}
            </ul>
            <div className="grid gap-1.5 border-t border-dashed border-border bg-muted/30 px-4 py-4 text-sm">
              <Linha rotulo={`Subtotal · ${o.quantidade_itens} item(ns)`} valor={formatarCentavos(o.subtotal_centavos)} />
              {o.desconto_aplicado_centavos > 0 && <Linha rotulo={`Desconto${o.desconto_tipo === "pct" ? ` (${Number(o.desconto_pct).toLocaleString("pt-BR")}%)` : ""}`} valor={`- ${formatarCentavos(o.desconto_aplicado_centavos)}`} />}
              {(o.frete_centavos > 0 || o.frete_cortesia) && <Linha rotulo="Frete" valor={o.frete_cortesia ? "Cortesia" : `+ ${formatarCentavos(o.frete_cobrado_centavos)}`} icone={<Truck className="size-3.5" />} />}
              <div className="mt-1 flex items-baseline justify-between border-t border-border pt-2">
                <span className="font-semibold">Total</span>
                <span className="text-2xl font-semibold codigo">{formatarCentavos(o.valor_total_centavos)}</span>
              </div>
              {o.forma_pagamento && (
                <p className="text-right text-muted-foreground">
                  {FORMAS_VENDA[o.forma_pagamento as FormaVenda]}
                  {o.parcelas > 1 ? ` em ${o.parcelas}x de ${formatarCentavos(Math.floor(o.valor_total_centavos / o.parcelas))}` : ""}
                </p>
              )}
            </div>
          </section>

          {(o.observacoes_cliente || o.observacoes_internas) && (
            <section className="grid gap-3 rounded-2xl border border-border bg-card p-4 text-sm">
              {o.observacoes_cliente && (
                <div>
                  <h2 className="mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Observações para o cliente</h2>
                  <p className="whitespace-pre-line">{o.observacoes_cliente}</p>
                </div>
              )}
              {o.observacoes_internas && (
                <div>
                  <h2 className="mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Anotações internas</h2>
                  <p className="whitespace-pre-line text-muted-foreground">{o.observacoes_internas}</p>
                </div>
              )}
            </section>
          )}
        </div>

        <aside className="grid content-start gap-5">
          <section className="grid gap-3 rounded-2xl border border-border bg-card p-4">
            <h2 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Cliente</h2>
            <Link href={`/clientes/${cliente.id}`} className="font-medium hover:underline">
              {cliente.nome}
            </Link>
            {cliente.telefone && <span className="-mt-2 text-sm text-muted-foreground codigo">{formatarTelefone(cliente.telefone)}</span>}
            <ContatoRapido telefone={cliente.telefone} email={cliente.email} compacto />
          </section>

          {o.validade && (
            <section className={cn("flex items-center gap-3 rounded-2xl border p-4 text-sm", status === "vencido" ? "border-atraso/30 bg-atraso-suave text-atraso" : "border-border bg-card")}>
              <CalendarDays className="size-5 shrink-0" />
              {status === "vencido" ? `Venceu em ${dataCurta(o.validade)}. Faça uma nova revisão para atualizar.` : `Válido até ${dataCurta(o.validade)}`}
            </section>
          )}

          {(revisoes?.length ?? 0) > 1 && (
            <section className="rounded-2xl border border-border bg-card p-4">
              <h2 className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Revisões</h2>
              <ul className="grid gap-1 text-sm">
                {revisoes!.map((r) => (
                  <li key={r.id}>
                    <Link href={`/orcamentos/${r.id}`} className={cn("flex justify-between rounded-lg px-2 py-1.5 hover:bg-muted", r.id === o.id && "bg-muted font-medium")}>
                      <span className="codigo">R{r.revisao}</span>
                      <span className="text-muted-foreground">{dataCurta(r.criado_em)}</span>
                      <span className="codigo">{formatarCentavos(r.valor_total_centavos)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}

function Linha({ rotulo, valor, icone }: { rotulo: string; valor: string; icone?: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between text-muted-foreground">
      <span className="flex items-center gap-1.5">
        {icone}
        {rotulo}
      </span>
      <span className="codigo">{valor}</span>
    </div>
  );
}

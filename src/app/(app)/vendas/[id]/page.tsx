import { CalendarClock, FileText, Gift, Truck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AcoesVenda, ListaPagamentos } from "./acoes-venda";
import { Cabecalho } from "@/components/cabecalho";
import { ContatoRapido } from "@/components/comum/contato";
import { Selo, TOM_STATUS_FINANCEIRO } from "@/components/comum/selo";
import { urlFotoProduto } from "@/lib/arquivos";
import { contextoComEmpresa } from "@/lib/contexto";
import { FORMAS_VENDA, NOME_STATUS_FINANCEIRO, dataCurta, hojeSP, pode, statusFinanceiroExibido, type FormaVenda } from "@/lib/dominio";
import { formatarCentavos, formatarDataHora, formatarTelefone, primeiroNome } from "@/lib/formatacao";
import { supabaseServidor } from "@/lib/supabase/server";
import { cn, um } from "@/lib/utils";

export const metadata: Metadata = { title: "Venda" };

export default async function PaginaVenda({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ receber?: string }> }) {
  const { id } = await params;
  const { receber } = await searchParams;
  const ctx = await contextoComEmpresa();
  if (!pode.verValores(ctx)) redirect("/inicio?aviso=sem-permissao");
  const supabase = await supabaseServidor();

  const { data: v } = await supabase.from("venda_v").select("*").eq("id", id).eq("empresa_id", ctx.empresa.id).maybeSingle();
  if (!v) notFound();

  const [{ data: itens }, { data: pagamentos }, { data: parcelas }, { data: recibos }] = await Promise.all([
    supabase.from("venda_item").select("id, codigo, descricao, quantidade, preco_unitario_centavos, brinde, produto:produto_id(foto_path)").eq("venda_id", id).order("ordem"),
    supabase.from("pagamento").select("id, data, valor_centavos, forma, parcelas_cartao, troco_centavos, pagador_nome, estornado, motivo_estorno").eq("venda_id", id).order("data").order("criado_em"),
    supabase.from("parcela_prevista").select("id, numero, vencimento, valor_centavos").eq("venda_id", id).is("arquivado_em", null).order("numero"),
    supabase.from("recibo").select("id, pagamento_id, numero").eq("venda_id", id).is("arquivado_em", null),
  ]);

  const hoje = hojeSP();
  const exibido = statusFinanceiroExibido(v);
  const cancelada = v.status === "cancelada";
  const reciboPorPagamento = new Map((recibos ?? []).map((r) => [r.pagamento_id, r]));
  // Parcelas cobertas pelo que já foi pago, em ordem.
  const lista = parcelas ?? [];
  const linhasParcelas = lista.map((p, i) => {
    const acumulado = lista.slice(0, i + 1).reduce((t, x) => t + x.valor_centavos, 0);
    const paga = acumulado <= v.valor_pago_centavos;
    return { ...p, paga, atrasada: !paga && p.vencimento < hoje };
  });

  return (
    <div className="max-w-4xl">
      <Cabecalho
        titulo={`Venda ${v.numero}`}
        descricao={`${formatarDataHora(v.criado_em)}${v.vendedor_nome ? ` · por ${primeiroNome(v.vendedor_nome)}` : ""}`}
        voltar={{ href: "/vendas", rotulo: "Vendas" }}
        acoes={
          <AcoesVenda
            venda={{ id: v.id, numero: v.numero, empresaId: ctx.empresa.id, saldo: v.saldo_centavos, pago: v.valor_pago_centavos, total: v.valor_total_centavos, clienteNome: v.cliente_nome ?? "Consumidor", clienteCpf: v.cliente_cpf, cancelada, quitada: v.status_financeiro === "quitado", temParcelas: linhasParcelas.length > 0 }}
            cliente={{ telefone: v.cliente_telefone, email: v.cliente_email }}
            permissoes={{ receber: pode.receber(ctx), cancelar: pode.cancelarVenda(ctx), quitar: pode.quitarVenda(ctx) }}
            abrirRecebimento={receber === "1"}
          />
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Selo tom={TOM_STATUS_FINANCEIRO[exibido]}>{NOME_STATUS_FINANCEIRO[exibido]}</Selo>
        {v.forma_pagamento && <Selo>{FORMAS_VENDA[v.forma_pagamento as FormaVenda]}{v.parcelas > 1 ? ` · ${v.parcelas}x` : ""}</Selo>}
        {v.orcamento_id && (
          <Link href={`/orcamentos/${v.orcamento_id}`} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:underline">
            <FileText className="size-3.5" /> do orçamento {v.orcamento_numero}
          </Link>
        )}
      </div>

      {cancelada && (
        <div className="mb-5 rounded-2xl border border-atraso/30 bg-atraso-suave p-4 text-sm text-atraso">
          Cancelada em {v.cancelado_em ? dataCurta(v.cancelado_em) : ""}: {v.motivo_cancelamento}
          {v.devolvido_centavos ? ` · devolvido ${formatarCentavos(v.devolvido_centavos)}` : ""}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="grid content-start gap-5">
          <section className="overflow-hidden rounded-2xl border border-border bg-card">
            <ul className="divide-y divide-border">
              {(itens ?? []).map((i) => {
                const foto = urlFotoProduto(um(i.produto as unknown as { foto_path: string | null } | null)?.foto_path);
                return (
                  <li key={i.id} className="flex items-center gap-3 px-4 py-3">
                    <span className="size-11 shrink-0 overflow-hidden rounded-lg bg-muted">
                      {foto ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={foto} alt="" className="size-full object-cover" />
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
                );
              })}
            </ul>
            <div className="grid gap-1.5 border-t border-dashed border-border bg-muted/30 px-4 py-4 text-sm text-muted-foreground">
              <Linha rotulo="Subtotal" valor={formatarCentavos(v.subtotal_centavos)} />
              {v.desconto_aplicado_centavos > 0 && <Linha rotulo="Desconto" valor={`- ${formatarCentavos(v.desconto_aplicado_centavos)}`} />}
              {(v.frete_centavos > 0 || v.frete_cortesia) && (
                <Linha
                  rotulo={
                    <span className="flex items-center gap-1.5">
                      <Truck className="size-3.5" /> Frete
                    </span>
                  }
                  valor={v.frete_cortesia ? "Cortesia" : `+ ${formatarCentavos(v.frete_centavos)}`}
                />
              )}
              <div className="mt-1 flex items-baseline justify-between border-t border-border pt-2 text-foreground">
                <span className="font-semibold">Total</span>
                <span className={cn("text-2xl font-semibold codigo", cancelada && "line-through opacity-60")}>{formatarCentavos(v.valor_total_centavos)}</span>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-border bg-card p-4">
            <h2 className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Pagamentos</h2>
            <ListaPagamentos
              pagamentos={(pagamentos ?? []).map((p) => ({ ...p, recibo: reciboPorPagamento.get(p.id) ?? null }))}
              podeEstornar={pode.estornar(ctx) && !cancelada}
              podeEmitir={pode.receber(ctx)}
            />
          </section>

          {v.observacoes && (
            <section className="rounded-2xl border border-border bg-card p-4 text-sm">
              <h2 className="mb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Observações</h2>
              <p className="whitespace-pre-line">{v.observacoes}</p>
            </section>
          )}
        </div>

        <aside className="grid content-start gap-5">
          <section className="grid gap-2 rounded-2xl border border-border bg-card p-4">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Pago</span>
              <span className="font-medium codigo">{formatarCentavos(v.valor_pago_centavos)}</span>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-sm text-muted-foreground">Saldo</span>
              <span className={cn("text-xl font-semibold codigo", v.saldo_centavos > 0 && !cancelada ? (v.em_atraso ? "text-atraso" : "text-foreground") : "text-ok")}>{formatarCentavos(Math.max(v.saldo_centavos, 0))}</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-ok" style={{ width: `${v.valor_total_centavos ? Math.min(100, (v.valor_pago_centavos / v.valor_total_centavos) * 100) : 100}%` }} />
            </div>
          </section>

          <section className="grid gap-2 rounded-2xl border border-border bg-card p-4">
            <h2 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Cliente</h2>
            {v.cliente_id ? (
              <>
                <Link href={`/clientes/${v.cliente_id}`} className="font-medium hover:underline">
                  {v.cliente_nome}
                </Link>
                {v.cliente_telefone && <span className="-mt-1 text-sm text-muted-foreground codigo">{formatarTelefone(v.cliente_telefone)}</span>}
                <ContatoRapido telefone={v.cliente_telefone} email={v.cliente_email} compacto />
              </>
            ) : (
              <span className="text-sm text-muted-foreground">Consumidor sem cadastro</span>
            )}
          </section>

          {linhasParcelas.length > 0 && (
            <section className="rounded-2xl border border-border bg-card p-4">
              <h2 className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Parcelas</h2>
              <ul className="grid gap-1.5 text-sm">
                {linhasParcelas.map((p) => (
                  <li key={p.id} className={cn("flex items-center justify-between gap-2", p.paga && "text-muted-foreground line-through", p.atrasada && "font-medium text-atraso")}>
                    <span className="flex items-center gap-1.5">
                      <CalendarClock className="size-3.5" />
                      {p.numero}ª · {dataCurta(p.vencimento)}
                    </span>
                    <span className="codigo">{formatarCentavos(p.valor_centavos)}</span>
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

function Linha({ rotulo, valor }: { rotulo: React.ReactNode; valor: string }) {
  return (
    <div className="flex items-baseline justify-between">
      <span>{rotulo}</span>
      <span className="codigo">{valor}</span>
    </div>
  );
}

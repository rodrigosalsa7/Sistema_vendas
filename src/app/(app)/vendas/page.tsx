import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Cabecalho } from "@/components/cabecalho";
import { Busca, Filtros } from "@/components/comum/busca";
import { Selo, TOM_STATUS_FINANCEIRO } from "@/components/comum/selo";
import { Vazio } from "@/components/comum/vazio";
import { Button } from "@/components/ui/button";
import { contextoComEmpresa } from "@/lib/contexto";
import { FORMAS_VENDA, NOME_STATUS_FINANCEIRO, dataCurta, hojeSP, pode, primeiroDoMes, somarDias, statusFinanceiroExibido, type FormaVenda } from "@/lib/dominio";
import { termoBusca } from "@/lib/erros-banco";
import { formatarCentavos } from "@/lib/formatacao";
import { supabaseServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Vendas" };

const PERIODOS = [
  { valor: "", rotulo: "Este mês" },
  { valor: "hoje", rotulo: "Hoje" },
  { valor: "7", rotulo: "7 dias" },
  { valor: "90", rotulo: "90 dias" },
  { valor: "tudo", rotulo: "Tudo" },
];

export default async function Vendas({ searchParams }: { searchParams: Promise<{ q?: string; ver?: string; periodo?: string }> }) {
  const { q, ver = "", periodo = "" } = await searchParams;
  const ctx = await contextoComEmpresa();
  if (!pode.verValores(ctx)) redirect("/inicio?aviso=sem-permissao");
  const supabase = await supabaseServidor();
  const hoje = hojeSP();
  const termo = termoBusca(q);
  const inicio = periodo === "hoje" ? hoje : periodo === "7" ? somarDias(hoje, -6) : periodo === "90" ? somarDias(hoje, -89) : periodo === "tudo" ? null : primeiroDoMes(hoje);

  let consulta = supabase
    .from("venda_v")
    .select("id, numero, criado_em, status, status_financeiro, em_atraso, forma_pagamento, parcelas, quantidade_itens, valor_total_centavos, saldo_centavos, cliente_nome, vendedor_nome, orcamento_numero")
    .eq("empresa_id", ctx.empresa.id)
    .is("arquivado_em", null)
    .order("criado_em", { ascending: false })
    .limit(500);
  // Atrasos e "a receber" olham todas as datas.
  if (inicio && !termo && ver !== "atraso" && ver !== "aguardando") consulta = consulta.gte("criado_em", `${inicio}T00:00:00-03:00`);
  if (termo) consulta = consulta.or(`numero.ilike.%${termo}%,cliente_nome.ilike.%${termo}%`);
  const { data } = await consulta;

  const todas = (data ?? []).map((v) => ({ ...v, exibido: statusFinanceiroExibido(v) }));
  const filtro = (s: string) => (s === "aguardando" ? todas.filter((v) => v.status !== "cancelada" && v.saldo_centavos > 0) : todas.filter((v) => v.exibido === s));
  const lista = ver ? filtro(ver) : todas;
  const validas = lista.filter((v) => v.status !== "cancelada");
  const total = validas.reduce((t, v) => t + v.valor_total_centavos, 0);

  return (
    <div className="max-w-4xl">
      <Cabecalho
        titulo="Vendas"
        descricao={`${validas.length} venda(s) · ${formatarCentavos(total)}`}
        acoes={
          pode.vender(ctx) && (
            <Button render={<Link href="/vender" />}>
              <Plus /> Nova venda
            </Button>
          )
        }
      />
      <div className="mb-4 grid gap-3">
        <Busca placeholder="Número da venda ou nome do cliente" />
        <Filtros parametro="periodo" atual={periodo} opcoes={PERIODOS} />
        <Filtros
          parametro="ver"
          atual={ver}
          opcoes={[
            { valor: "", rotulo: "Todas", contagem: todas.length },
            { valor: "aguardando", rotulo: "A receber", contagem: filtro("aguardando").length },
            { valor: "atraso", rotulo: "Em atraso", contagem: filtro("atraso").length },
            { valor: "quitado", rotulo: "Quitadas", contagem: filtro("quitado").length },
            { valor: "cancelada", rotulo: "Canceladas", contagem: filtro("cancelada").length },
          ]}
        />
      </div>

      {lista.length === 0 ? (
        <Vazio titulo="Nenhuma venda por aqui" descricao={termo || ver ? "Tente outro filtro ou período." : "As vendas do balcão e os orçamentos aprovados aparecem aqui."}>
          {pode.vender(ctx) && !termo && !ver && (
            <Button render={<Link href="/vender" />}>
              <Plus /> Fazer uma venda
            </Button>
          )}
        </Vazio>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
          {lista.map((v) => (
            <li key={v.id}>
              <Link href={`/vendas/${v.id}`} className="flex min-h-16 items-center gap-3 px-4 py-2.5 hover:bg-muted/40">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{v.cliente_nome ?? "Consumidor"}</span>
                  <span className="block truncate text-sm text-muted-foreground">
                    <span className="codigo">{v.numero}</span> · {dataCurta(v.criado_em)} · {v.quantidade_itens} item(ns)
                    {v.forma_pagamento ? ` · ${FORMAS_VENDA[v.forma_pagamento as FormaVenda]}${v.parcelas > 1 ? ` ${v.parcelas}x` : ""}` : ""}
                  </span>
                </span>
                <span className="flex flex-col items-end gap-1">
                  <span className={v.status === "cancelada" ? "font-medium text-muted-foreground line-through codigo" : "font-medium codigo"}>{formatarCentavos(v.valor_total_centavos)}</span>
                  <Selo tom={TOM_STATUS_FINANCEIRO[v.exibido]}>
                    {NOME_STATUS_FINANCEIRO[v.exibido]}
                    {v.exibido !== "quitado" && v.exibido !== "cancelada" && v.saldo_centavos > 0 ? ` · ${formatarCentavos(v.saldo_centavos)}` : ""}
                  </Selo>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

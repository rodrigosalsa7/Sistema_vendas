import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Cabecalho } from "@/components/cabecalho";
import { Busca, Filtros } from "@/components/comum/busca";
import { Selo, TOM_STATUS_ORCAMENTO } from "@/components/comum/selo";
import { Vazio } from "@/components/comum/vazio";
import { Button } from "@/components/ui/button";
import { contextoComEmpresa } from "@/lib/contexto";
import { NOME_STATUS_ORCAMENTO, dataCurta, numeroComRevisao, hojeSP, pode, statusEfetivoOrcamento, type StatusOrcamento } from "@/lib/dominio";
import { termoBusca } from "@/lib/erros-banco";
import { formatarCentavos } from "@/lib/formatacao";
import { supabaseServidor } from "@/lib/supabase/server";
import { um } from "@/lib/utils";

export const metadata: Metadata = { title: "Orçamentos" };

export default async function Orcamentos({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  const { q, status = "" } = await searchParams;
  const ctx = await contextoComEmpresa();
  if (!pode.verValores(ctx)) redirect("/inicio?aviso=sem-permissao");
  const supabase = await supabaseServidor();
  const hoje = hojeSP();
  const termo = termoBusca(q);

  let consulta = supabase
    .from("orcamento")
    .select("id, numero, revisao, status, validade, quantidade_itens, valor_total_centavos, atualizado_em, cliente:cliente_id(nome)")
    .eq("empresa_id", ctx.empresa.id)
    .eq("atual", true)
    .is("arquivado_em", null)
    .order("atualizado_em", { ascending: false })
    .limit(300);
  if (termo) {
    const { data: clientes } = await supabase.from("cliente").select("id").eq("empresa_id", ctx.empresa.id).ilike("nome", `%${termo}%`).limit(50);
    const ids = (clientes ?? []).map((c) => c.id);
    consulta = consulta.or([`numero.ilike.%${termo}%`, ids.length && `cliente_id.in.(${ids.join(",")})`].filter(Boolean).join(","));
  }
  const { data } = await consulta;
  const todos = (data ?? []).map((o) => ({ ...o, efetivo: statusEfetivoOrcamento(o.status, o.validade, hoje) }));
  const contagem = (s: StatusOrcamento) => todos.filter((o) => o.efetivo === s).length;
  const lista = status ? todos.filter((o) => o.efetivo === status) : todos;
  const vencendo = todos.filter((o) => o.efetivo === "enviado" && o.validade && o.validade <= hoje.slice(0, 8) + "31" && o.validade >= hoje).length;

  return (
    <div className="max-w-4xl">
      <Cabecalho
        titulo="Orçamentos"
        descricao={vencendo ? `${vencendo} enviado(s) vencendo este mês.` : "A revisão mais recente de cada orçamento."}
        acoes={
          pode.montarOrcamento(ctx) && (
            <Button render={<Link href="/orcamentos/novo" />}>
              <Plus /> Novo orçamento
            </Button>
          )
        }
      />
      <div className="mb-4 grid gap-3">
        <Busca placeholder="Número ou nome do cliente" />
        <Filtros
          parametro="status"
          atual={status}
          opcoes={[
            { valor: "", rotulo: "Todos", contagem: todos.length },
            ...(["rascunho", "enviado", "vencido", "aprovado", "recusado"] as StatusOrcamento[]).map((s) => ({ valor: s, rotulo: NOME_STATUS_ORCAMENTO[s], contagem: contagem(s) })),
          ]}
        />
      </div>
      {lista.length === 0 ? (
        <Vazio titulo={termo || status ? "Nenhum orçamento encontrado" : "Nenhum orçamento ainda"} descricao={termo || status ? undefined : "Monte o primeiro em segundos tocando nos produtos, e mande o PDF pelo WhatsApp."}>
          {pode.montarOrcamento(ctx) && !termo && !status && (
            <Button render={<Link href="/orcamentos/novo" />}>
              <Plus /> Novo orçamento
            </Button>
          )}
        </Vazio>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
          {lista.map((o) => (
            <li key={o.id}>
              <Link href={`/orcamentos/${o.id}`} className="flex min-h-16 items-center gap-3 px-4 py-2.5 hover:bg-muted/40">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{um(o.cliente as { nome: string } | { nome: string }[] | null)?.nome ?? "Cliente"}</span>
                  <span className="block truncate text-sm text-muted-foreground numeros">
                    {numeroComRevisao(o.numero, o.revisao)} · {o.quantidade_itens} item(ns)
                    {o.validade ? ` · até ${dataCurta(o.validade)}` : ""}
                  </span>
                </span>
                <span className="flex flex-col items-end gap-1">
                  <span className="font-medium numeros">{formatarCentavos(o.valor_total_centavos)}</span>
                  <Selo tom={TOM_STATUS_ORCAMENTO[o.efetivo]}>{NOME_STATUS_ORCAMENTO[o.efetivo]}</Selo>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

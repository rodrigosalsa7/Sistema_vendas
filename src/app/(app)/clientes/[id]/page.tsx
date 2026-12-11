import { Download, FilePlus2, FileText, ShoppingBag } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AcoesCliente, DadosCliente } from "./dados";
import { Cabecalho } from "@/components/cabecalho";
import { AbasLink } from "@/components/comum/abas";
import { ContatoRapido } from "@/components/comum/contato";
import { Selo, TOM_STATUS_FINANCEIRO, TOM_STATUS_ORCAMENTO } from "@/components/comum/selo";
import { Vazio } from "@/components/comum/vazio";
import { Button } from "@/components/ui/button";
import { registrarEvento } from "@/lib/auditoria";
import { contextoComEmpresa } from "@/lib/contexto";
import {
  FORMAS_PAGAMENTO,
  FORMAS_VENDA,
  NOME_STATUS_FINANCEIRO,
  NOME_STATUS_ORCAMENTO,
  dataCurta,
  diaSP,
  hojeSP,
  numeroComRevisao,
  pode,
  statusEfetivoOrcamento,
  statusFinanceiroExibido,
  type FormaPagamento,
  type FormaVenda,
} from "@/lib/dominio";
import { formatarCentavos, formatarCpf, formatarTelefone, primeiroNome } from "@/lib/formatacao";
import { supabaseServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Cliente" };

const ABAS = [
  { id: "compras", nome: "Compras" },
  { id: "orcamentos", nome: "Orçamentos" },
  { id: "pagamentos", nome: "Pagamentos e recibos" },
  { id: "dados", nome: "Dados" },
];

const linkDiscreto = "underline-offset-4 hover:underline";

export default async function FichaCliente({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ aba?: string }> }) {
  const { id } = await params;
  const { aba = "compras" } = await searchParams;
  const ctx = await contextoComEmpresa();
  if (!pode.verClientes(ctx)) redirect("/inicio?aviso=sem-permissao");
  const supabase = await supabaseServidor();

  const { data: cliente } = await supabase
    .from("cliente")
    .select("id, nome, cpf, data_nascimento, telefone, email, instagram, cep, logradouro, numero, complemento, bairro, cidade, uf, observacoes, consentimento_lgpd, consentimento_em, anonimizado_em, arquivado_em")
    .eq("id", id)
    .eq("empresa_id", ctx.empresa.id)
    .maybeSingle();
  if (!cliente) notFound();

  // LGPD: registra quem abriu a ficha com dados pessoais.
  await registrarEvento({ acao: "ver_dados_pessoais", usuarioId: ctx.usuario.id, empresaId: ctx.empresa.id, tabela: "cliente", registroId: id });

  const [{ data: vendas }, { data: orcamentos }] = await Promise.all([
    supabase
      .from("venda_v")
      .select("id, numero, criado_em, status, status_financeiro, em_atraso, forma_pagamento, parcelas, quantidade_itens, valor_total_centavos, valor_pago_centavos, saldo_centavos, proximo_vencimento")
      .eq("cliente_id", id)
      .is("arquivado_em", null)
      .order("criado_em", { ascending: false }),
    supabase
      .from("orcamento")
      .select("id, numero, revisao, status, validade, quantidade_itens, valor_total_centavos, criado_em, venda_id")
      .eq("cliente_id", id)
      .eq("atual", true)
      .is("arquivado_em", null)
      .order("criado_em", { ascending: false }),
  ]);
  const idsVendas = (vendas ?? []).map((v) => v.id);
  const [{ data: pagamentos }, { data: recibos }] = await Promise.all([
    idsVendas.length
      ? supabase.from("pagamento").select("id, venda_id, data, valor_centavos, forma, parcelas_cartao, estornado, pagador_nome").in("venda_id", idsVendas).order("data", { ascending: false })
      : Promise.resolve({ data: [] as { id: string; venda_id: string; data: string; valor_centavos: number; forma: string; parcelas_cartao: number; estornado: boolean; pagador_nome: string }[] }),
    idsVendas.length
      ? supabase.from("recibo").select("id, numero, pagamento_id").in("venda_id", idsVendas).is("arquivado_em", null)
      : Promise.resolve({ data: [] as { id: string; numero: string; pagamento_id: string }[] }),
  ]);
  const reciboDe = new Map((recibos ?? []).map((r) => [r.pagamento_id, r]));
  const numeroVenda = new Map((vendas ?? []).map((v) => [v.id, v.numero]));
  const hoje = hojeSP();

  const ativas = (vendas ?? []).filter((v) => v.status !== "cancelada");
  const totalComprado = ativas.reduce((t, v) => t + v.valor_total_centavos, 0);
  const aReceber = ativas.reduce((t, v) => t + Math.max(v.saldo_centavos, 0), 0);
  const ticket = ativas.length ? Math.round(totalComprado / ativas.length) : 0;
  const ultima = ativas[0];
  const emAtraso = ativas.some((v) => v.em_atraso);

  const aniversario = cliente.data_nascimento ? dataCurta(cliente.data_nascimento).slice(0, 5) : null;
  const ehAniversario = aniversario !== null && cliente.data_nascimento!.slice(5, 10) === hoje.slice(5, 10);
  const ativo = !cliente.anonimizado_em && !cliente.arquivado_em;
  const saudacao = `Olá, ${primeiroNome(cliente.nome)}! Aqui é da ${ctx.empresa.nome_fantasia}.`;

  return (
    <div className="max-w-4xl">
      <Cabecalho
        titulo={cliente.nome}
        descricao={
          [formatarCpf(cliente.cpf), formatarTelefone(cliente.telefone), cliente.email, cliente.instagram && `@${cliente.instagram}`, aniversario && `aniversário ${aniversario}`]
            .filter(Boolean)
            .join(" · ") || undefined
        }
        voltar={{ href: "/clientes", rotulo: "Clientes" }}
        acoes={
          <>
            {pode.vender(ctx) && ativo && (
              <Button render={<Link href={`/vender?cliente=${cliente.id}`} />}>
                <ShoppingBag /> Nova venda
              </Button>
            )}
            {pode.montarOrcamento(ctx) && ativo && (
              <Button variant="outline" render={<Link href={`/orcamentos/novo?cliente=${cliente.id}`} />}>
                <FilePlus2 /> <span className="hidden sm:inline">Novo orçamento</span>
                <span className="sm:hidden">Orçar</span>
              </Button>
            )}
            <AcoesCliente id={cliente.id} nome={cliente.nome} admin={pode.administrar(ctx)} arquivado={Boolean(cliente.arquivado_em)} anonimizado={Boolean(cliente.anonimizado_em)} />
          </>
        }
      />

      {!cliente.anonimizado_em && (
        <ContatoRapido
          telefone={cliente.telefone}
          email={cliente.email}
          mensagem={ehAniversario ? `${saudacao} Feliz aniversário! 🎉` : saudacao}
          assunto={ctx.empresa.nome_fantasia}
          className="mb-5"
        />
      )}
      {ehAniversario && <p className="mb-4 rounded-lg bg-primary/10 px-3 py-2 text-sm">Hoje é aniversário de {primeiroNome(cliente.nome)}. Que tal mandar uma mensagem?</p>}
      {cliente.arquivado_em && <p className="mb-4 rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">Cliente arquivado. Ele não aparece nas buscas.</p>}

      <dl className="mb-6 grid grid-cols-2 overflow-hidden rounded-xl border border-border bg-card md:grid-cols-4">
        {[
          { rotulo: "Total comprado", valor: formatarCentavos(totalComprado), dica: `${ativas.length} ${ativas.length === 1 ? "compra" : "compras"}` },
          { rotulo: "A receber", valor: formatarCentavos(aReceber), dica: emAtraso ? "tem parcela em atraso" : aReceber ? "em dia" : "nada pendente", alerta: emAtraso },
          { rotulo: "Ticket médio", valor: formatarCentavos(ticket) },
          { rotulo: "Última compra", valor: ultima ? dataCurta(diaSP(ultima.criado_em)) : "—", dica: ultima?.numero },
        ].map((c, i) => (
          <div key={c.rotulo} className={`space-y-1 border-border p-4 ${i % 2 ? "border-l" : ""} ${i > 1 ? "border-t md:border-t-0" : ""} ${i === 2 ? "md:border-l" : ""}`}>
            <dt className="text-xs font-medium text-muted-foreground">{c.rotulo}</dt>
            <dd className={`text-xl font-semibold codigo ${c.alerta ? "text-destructive" : ""}`}>{c.valor}</dd>
            {c.dica && <dd className={`text-xs ${c.alerta ? "text-destructive" : "text-muted-foreground"}`}>{c.dica}</dd>}
          </div>
        ))}
      </dl>

      <AbasLink
        base={`/clientes/${id}`}
        atual={aba}
        abas={ABAS.map((a) => ({ ...a, contagem: a.id === "compras" ? vendas?.length : a.id === "orcamentos" ? orcamentos?.length : a.id === "pagamentos" ? pagamentos?.length : undefined }))}
      />

      {aba !== "dados" && (vendas?.length || orcamentos?.length) ? (
        <div className="-mt-3 mb-3 flex justify-end">
          <Button variant="ghost" size="sm" render={<a href={`/clientes/${id}/exportar?formato=xlsx`} download />}>
            <Download /> Baixar histórico (Excel)
          </Button>
        </div>
      ) : null}

      {aba === "compras" &&
        (vendas?.length ? (
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
            {vendas.map((v) => {
              const st = statusFinanceiroExibido(v);
              return (
                <li key={v.id} className="flex items-center gap-1 pr-2">
                  <Link href={`/vendas/${v.id}`} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 px-4 py-2 hover:bg-muted/40">
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium codigo">{v.numero}</span>
                      <span className="block truncate text-sm text-muted-foreground">
                        {dataCurta(diaSP(v.criado_em))} · {v.quantidade_itens} {v.quantidade_itens === 1 ? "item" : "itens"}
                        {v.forma_pagamento && ` · ${FORMAS_VENDA[v.forma_pagamento as FormaVenda]}${v.parcelas > 1 ? ` ${v.parcelas}x` : ""}`}
                        {v.saldo_centavos > 0 && v.status !== "cancelada" && ` · falta ${formatarCentavos(v.saldo_centavos)}`}
                        {v.proximo_vencimento && v.status !== "cancelada" && ` · vence ${dataCurta(v.proximo_vencimento)}`}
                      </span>
                    </span>
                    <span className="text-right">
                      <span className={`block font-medium codigo ${v.status === "cancelada" ? "text-muted-foreground line-through" : ""}`}>{formatarCentavos(v.valor_total_centavos)}</span>
                      <Selo tom={TOM_STATUS_FINANCEIRO[st]}>{NOME_STATUS_FINANCEIRO[st]}</Selo>
                    </span>
                  </Link>
                  <Button variant="ghost" size="icon" aria-label={`PDF da venda ${v.numero}`} title="Baixar PDF" render={<a href={`/vendas/${v.id}/pdf`} target="_blank" rel="noopener" />}>
                    <FileText />
                  </Button>
                </li>
              );
            })}
          </ul>
        ) : (
          <Vazio titulo="Nenhuma compra ainda" descricao="As vendas deste cliente aparecem aqui.">
            {pode.vender(ctx) && ativo && (
              <Button render={<Link href={`/vender?cliente=${cliente.id}`} />}>
                <ShoppingBag /> Fazer a primeira venda
              </Button>
            )}
          </Vazio>
        ))}

      {aba === "orcamentos" &&
        (orcamentos?.length ? (
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
            {orcamentos.map((o) => {
              const st = statusEfetivoOrcamento(o.status, o.validade, hoje);
              return (
                <li key={o.id} className="flex items-center gap-1 pr-2">
                  <Link href={`/orcamentos/${o.id}`} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 px-4 py-2 hover:bg-muted/40">
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium codigo">{numeroComRevisao(o.numero, o.revisao)}</span>
                      <span className="block truncate text-sm text-muted-foreground">
                        {dataCurta(diaSP(o.criado_em))} · {o.quantidade_itens} {o.quantidade_itens === 1 ? "item" : "itens"}
                        {o.validade && o.status !== "aprovado" && ` · válido até ${dataCurta(o.validade)}`}
                      </span>
                    </span>
                    <span className="text-right">
                      <span className="block font-medium codigo">{formatarCentavos(o.valor_total_centavos)}</span>
                      <Selo tom={TOM_STATUS_ORCAMENTO[st]}>{NOME_STATUS_ORCAMENTO[st]}</Selo>
                    </span>
                  </Link>
                  <Button variant="ghost" size="icon" aria-label={`PDF do orçamento ${o.numero}`} title="Baixar PDF" render={<a href={`/orcamentos/${o.id}/pdf`} target="_blank" rel="noopener" />}>
                    <FileText />
                  </Button>
                </li>
              );
            })}
          </ul>
        ) : (
          <Vazio titulo="Nenhum orçamento para este cliente">
            {pode.montarOrcamento(ctx) && ativo && (
              <Button variant="outline" render={<Link href={`/orcamentos/novo?cliente=${cliente.id}`} />}>
                <FilePlus2 /> Montar orçamento
              </Button>
            )}
          </Vazio>
        ))}

      {aba === "pagamentos" &&
        (pagamentos?.length ? (
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
            {pagamentos.map((p) => {
              const recibo = reciboDe.get(p.id);
              return (
                <li key={p.id} className="flex min-h-14 items-center gap-3 px-4 py-2">
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">
                      {dataCurta(p.data)} · {FORMAS_PAGAMENTO[p.forma as FormaPagamento]}
                      {p.parcelas_cartao > 1 && ` ${p.parcelas_cartao}x`}
                    </span>
                    <span className="block text-sm text-muted-foreground">
                      <Link href={`/vendas/${p.venda_id}`} className={linkDiscreto}>
                        {numeroVenda.get(p.venda_id)}
                      </Link>
                      {" · "}
                      {recibo ? (
                        <Link href={`/recibos/${recibo.id}`} className={linkDiscreto}>
                          {recibo.numero}
                        </Link>
                      ) : p.estornado ? (
                        "estornado"
                      ) : (
                        <Link href={`/recibos/novo?pagamento=${p.id}`} className={`${linkDiscreto} text-primary`}>
                          emitir recibo
                        </Link>
                      )}
                    </span>
                  </span>
                  <span className="text-right">
                    <span className={`block font-medium codigo ${p.estornado ? "text-muted-foreground line-through" : ""}`}>{formatarCentavos(p.valor_centavos)}</span>
                    {p.estornado && <Selo tom="atraso">Estornado</Selo>}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <Vazio titulo="Nenhum pagamento registrado" />
        ))}

      {aba === "dados" && <DadosCliente cliente={cliente} podeEditar={pode.editarClientes(ctx) && !cliente.anonimizado_em} />}
    </div>
  );
}

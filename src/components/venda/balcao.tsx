"use client";

import { CalendarClock, Check, FileText, ShoppingBag, UserPlus, UserRound, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { salvarOrcamento } from "@/app/(app)/orcamentos/acoes";
import { cadastrarClienteRapido, registrarVendaBalcao } from "@/app/(app)/vendas/acoes";
import { Campo } from "@/components/campo";
import { BuscaCliente } from "@/components/comum/busca-cliente";
import { CampoDinheiro } from "@/components/comum/campo-dinheiro";
import { CompartilharPdf } from "@/components/comum/compartilhar";
import { Painel } from "@/components/painel";
import { Selecao } from "@/components/selecao";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useMedia } from "@/hooks/use-media";
import { dividirEmParcelas, troco, valorLiquido } from "@/lib/calculos";
import { FORMAS_VENDA, dataCurta, hojeSP, somarDias, somarMeses, type FormaVenda } from "@/lib/dominio";
import { formatarCentavos, formatarTelefone, nomeArquivoDocumento, primeiroNome } from "@/lib/formatacao";
import { cn } from "@/lib/utils";
import { AjustesCarrinho, ItensCarrinho, LinhaTotal } from "./carrinho";
import { AJUSTES_VAZIOS, novaChave, totaisDoCarrinho, type Ajustes, type ClienteBalcao, type LinhaCarrinho, type Pagamento, type ProdutoBalcao } from "./tipos";
import { Vitrine } from "./vitrine";

export interface OrcamentoInicial {
  id: string | null;
  numero?: string;
  linhas: LinhaCarrinho[];
  ajustes: Ajustes;
  forma: FormaVenda | null;
  parcelas: number;
  validade: string | null;
  obsCliente: string;
  obsInternas: string;
}

interface Props {
  modo: "venda" | "orcamento";
  empresaId: string;
  produtos: ProdutoBalcao[];
  venderSemEstoque: boolean;
  clienteInicial: ClienteBalcao | null;
  orcamento?: OrcamentoInicial;
  podeOrcar: boolean;
  podeCadastrarCliente: boolean;
}

interface Concluida {
  vendaId: string;
  reciboId: string | null;
  total: number;
  troco: number;
  cliente: ClienteBalcao | null;
  forma: FormaVenda;
}

const PAGAMENTO_INICIAL: Pagamento = { forma: null, parcelas: 1, taxaPct: "", recebidoCentavos: null, primeiroVencimento: "", emitirRecibo: false };

/**
 * O balcão: vitrine de produtos + carrinho + pagamento, numa tela só.
 * Também monta orçamentos (modo "orcamento"), com os mesmos itens, brindes, desconto e frete.
 */
export function Balcao({ modo, empresaId, produtos, venderSemEstoque, clienteInicial, orcamento, podeOrcar, podeCadastrarCliente }: Props) {
  const router = useRouter();
  const grande = useMedia("(min-width: 1024px)");
  const chaveRascunho = `vf-carrinho-${empresaId}`;
  const ehOrcamento = modo === "orcamento";

  const [linhas, setLinhas] = useState<LinhaCarrinho[]>(orcamento?.linhas ?? []);
  const [ajustes, setAjustes] = useState<Ajustes>(orcamento?.ajustes ?? AJUSTES_VAZIOS);
  const [cliente, setCliente] = useState<ClienteBalcao | null>(clienteInicial);
  const [pagamento, setPagamento] = useState<Pagamento>({ ...PAGAMENTO_INICIAL, forma: orcamento?.forma ?? null, parcelas: orcamento?.parcelas ?? 1 });
  const [observacoes, setObservacoes] = useState(orcamento?.obsCliente ?? "");
  const [obsInternas, setObsInternas] = useState(orcamento?.obsInternas ?? "");
  const [validade, setValidade] = useState(orcamento?.validade ?? "");
  const [carrinhoAberto, setCarrinhoAberto] = useState(false);
  const [buscandoCliente, setBuscandoCliente] = useState(false);
  const [novoCliente, setNovoCliente] = useState<{ nome: string; telefone: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [concluida, setConcluida] = useState<Concluida | null>(null);
  const [restaurado, setRestaurado] = useState(ehOrcamento);

  // Carrinho guardado no aparelho: sair da tela sem querer não perde a venda.
  useEffect(() => {
    if (ehOrcamento) return;
    /* eslint-disable react-hooks/set-state-in-effect -- o carrinho salvo só existe no navegador (localStorage) */
    try {
      const salvo = JSON.parse(localStorage.getItem(chaveRascunho) ?? "null") as { linhas: LinhaCarrinho[]; ajustes: Ajustes; cliente: ClienteBalcao | null } | null;
      if (salvo?.linhas?.length) {
        const validos = salvo.linhas.filter((l) => !l.produto_id || produtos.some((p) => p.id === l.produto_id));
        setLinhas(validos);
        setAjustes(salvo.ajustes ?? AJUSTES_VAZIOS);
        if (!clienteInicial && salvo.cliente) setCliente(salvo.cliente);
        if (validos.length) toast.message("Continuando a venda que estava em andamento.");
      }
    } catch {}
    setRestaurado(true);
    /* eslint-enable react-hooks/set-state-in-effect */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (ehOrcamento || !restaurado) return;
    if (linhas.length) localStorage.setItem(chaveRascunho, JSON.stringify({ linhas, ajustes, cliente }));
    else localStorage.removeItem(chaveRascunho);
  }, [linhas, ajustes, cliente, ehOrcamento, restaurado, chaveRascunho]);

  const estoque = useMemo(() => new Map(produtos.map((p) => [p.id, p.estoque])), [produtos]);
  const noCarrinho = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of linhas) if (l.produto_id) m.set(l.produto_id, (m.get(l.produto_id) ?? 0) + l.quantidade);
    return m;
  }, [linhas]);
  const totais = totaisDoCarrinho(linhas, ajustes);
  const limitarEstoque = !ehOrcamento && !venderSemEstoque;

  const adicionar = (p: ProdutoBalcao) => {
    setLinhas((atual) => {
      const existente = atual.find((l) => l.produto_id === p.id && !l.brinde);
      if (existente) {
        if (limitarEstoque && (noCarrinho.get(p.id) ?? 0) >= p.estoque) {
          toast.error(`Só há ${p.estoque} un de ${p.nome} em estoque.`);
          return atual;
        }
        return atual.map((l) => (l.chave === existente.chave ? { ...l, quantidade: l.quantidade + 1 } : l));
      }
      return [...atual, { chave: novaChave(), produto_id: p.id, codigo: p.codigo, descricao: p.nome, quantidade: 1, preco: p.preco_centavos, brinde: false, foto_url: p.foto_url }];
    });
    if (navigator.vibrate) navigator.vibrate(8);
  };

  const mudarLinha = (chave: string, campos: Partial<LinhaCarrinho>) => setLinhas((a) => a.map((l) => (l.chave === chave ? { ...l, ...campos } : l)));
  const removerLinha = (chave: string) => setLinhas((a) => a.filter((l) => l.chave !== chave));
  const mudarPagamento = (c: Partial<Pagamento>) => setPagamento((p) => ({ ...p, ...c }));

  const limpar = () => {
    setLinhas([]);
    setAjustes(AJUSTES_VAZIOS);
    setCliente(null);
    setPagamento(PAGAMENTO_INICIAL);
    setObservacoes("");
    localStorage.removeItem(chaveRascunho);
  };

  const criarClienteRapido = async () => {
    if (!novoCliente) return;
    setOcupado(true);
    const r = await cadastrarClienteRapido(novoCliente.nome, novoCliente.telefone);
    setOcupado(false);
    if (!r.ok) return void toast.error(r.erro);
    setCliente(r.dados!);
    setNovoCliente(null);
    setBuscandoCliente(false);
    toast.success(r.mensagem);
  };

  // ---------------------------------------------------------------------------
  const finalizarVenda = async () => {
    if (!linhas.length) return void toast.error("Adicione pelo menos um produto.");
    if (!pagamento.forma) return void toast.error("Escolha a forma de pagamento.");
    if (pagamento.forma === "a_prazo" && !cliente) return void toast.error("Venda a prazo precisa de cliente identificado.");
    if (pagamento.forma === "dinheiro" && pagamento.recebidoCentavos !== null && pagamento.recebidoCentavos < totais.total) return void toast.error("O valor recebido é menor que o total.");
    const linhasValidas = linhas.filter((l) => l.produto_id);
    setOcupado(true);
    const r = await registrarVendaBalcao({
      cliente_id: cliente?.id ?? null,
      itens: linhasValidas.map((l) => ({ produto_id: l.produto_id!, quantidade: l.quantidade, brinde: l.brinde, preco_unitario_centavos: l.preco })),
      desconto_tipo: ajustes.descontoTipo,
      desconto_centavos: ajustes.descontoCentavos,
      desconto_pct: ajustes.descontoPct,
      frete_centavos: ajustes.freteCentavos,
      frete_cortesia: ajustes.freteCortesia,
      forma: pagamento.forma,
      parcelas: pagamento.forma === "credito" || pagamento.forma === "a_prazo" ? pagamento.parcelas : 1,
      taxa_pct: Number(pagamento.taxaPct.replace(",", ".")) || 0,
      troco_centavos: pagamento.forma === "dinheiro" ? troco(totais.total, pagamento.recebidoCentavos) : 0,
      primeiro_vencimento: pagamento.forma === "a_prazo" ? pagamento.primeiroVencimento || somarDias(hojeSP(), 30) : null,
      observacoes: observacoes.trim() || null,
      emitir_recibo: pagamento.emitirRecibo && pagamento.forma !== "a_prazo",
    });
    setOcupado(false);
    if (!r.ok) return void toast.error(r.erro);
    setConcluida({ vendaId: r.dados!.vendaId, reciboId: r.dados!.reciboId, total: totais.total, troco: pagamento.forma === "dinheiro" ? troco(totais.total, pagamento.recebidoCentavos) : 0, cliente, forma: pagamento.forma });
    setCarrinhoAberto(false);
    limpar();
    router.refresh();
  };

  const gravarOrcamento = async () => {
    if (!linhas.length) return void toast.error("Adicione pelo menos um produto.");
    if (!cliente) {
      setBuscandoCliente(true);
      if (!grande) setCarrinhoAberto(true);
      return void toast.error("Escolha o cliente do orçamento.");
    }
    setOcupado(true);
    const r = await salvarOrcamento(orcamento?.id ?? null, {
      cliente_id: cliente.id,
      itens: linhas.map((l) => ({ produto_id: l.produto_id, descricao: l.descricao, quantidade: l.quantidade, preco_unitario_centavos: l.preco, brinde: l.brinde })),
      desconto_tipo: ajustes.descontoTipo,
      desconto_centavos: ajustes.descontoCentavos,
      desconto_pct: ajustes.descontoPct,
      frete_centavos: ajustes.freteCentavos,
      frete_cortesia: ajustes.freteCortesia,
      forma_pagamento: pagamento.forma,
      parcelas: pagamento.forma === "credito" || pagamento.forma === "a_prazo" ? Math.min(pagamento.parcelas, 12) : 1,
      validade: validade || null,
      observacoes_cliente: observacoes,
      observacoes_internas: obsInternas,
    });
    setOcupado(false);
    if (!r.ok) return void toast.error(r.erro);
    toast.success(r.mensagem);
    if (!ehOrcamento) limpar();
    router.push(`/orcamentos/${r.dados!.id}${orcamento?.id ? "" : "?enviar=1"}`);
    router.refresh();
  };

  // ---------------------------------------------------------------------------
  const quantidade = totais.quantidade;
  const forma = pagamento.forma;
  const parcelado = forma === "credito" || forma === "a_prazo";
  const cartao = forma === "credito" || forma === "debito";
  const taxaNum = Number(pagamento.taxaPct.replace(",", ".")) || 0;
  const trocoValor = forma === "dinheiro" ? troco(totais.total, pagamento.recebidoCentavos) : 0;
  const valoresParcelas = parcelado ? dividirEmParcelas(totais.total, pagamento.parcelas) : [];
  const primeiroVenc = pagamento.primeiroVencimento || somarDias(hojeSP(), 30);

  const blocoCliente = (
    <section className="grid gap-2">
      <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Cliente</h3>
      {cliente && !buscandoCliente ? (
        <div className="flex items-center gap-3 rounded-xl border border-border bg-card px-3 py-2.5">
          <UserRound className="size-5 text-muted-foreground" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{cliente.nome}</span>
            {cliente.telefone && <span className="block text-xs text-muted-foreground codigo">{formatarTelefone(cliente.telefone)}</span>}
          </span>
          <Button variant="ghost" size="sm" onClick={() => setBuscandoCliente(true)}>
            Trocar
          </Button>
          {!ehOrcamento && (
            <Button variant="ghost" size="icon-sm" aria-label="Vender sem cliente" onClick={() => setCliente(null)}>
              <X />
            </Button>
          )}
        </div>
      ) : novoCliente ? (
        <div className="grid gap-2 rounded-xl border border-border bg-card p-3">
          <Input autoFocus placeholder="Nome do cliente" value={novoCliente.nome} onChange={(e) => setNovoCliente({ ...novoCliente, nome: e.target.value })} aria-label="Nome do cliente" />
          <Input placeholder="WhatsApp com DDD" inputMode="tel" value={novoCliente.telefone} onChange={(e) => setNovoCliente({ ...novoCliente, telefone: formatarTelefone(e.target.value) })} aria-label="Telefone" />
          <div className="flex gap-2">
            <Button size="sm" disabled={ocupado} onClick={() => void criarClienteRapido()}>
              Cadastrar
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setNovoCliente(null)}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : buscandoCliente || ehOrcamento ? (
        <div className="grid gap-2">
          <BuscaCliente
            autoFocus={buscandoCliente}
            aoEscolher={(c) => {
              setCliente({ id: c.id, nome: c.nome, telefone: c.telefone ?? null, cpf: c.cpf ?? null, email: "email" in c ? ((c as { email?: string | null }).email ?? null) : null });
              setBuscandoCliente(false);
            }}
          />
          <div className="flex gap-2">
            {podeCadastrarCliente && (
              <Button size="sm" variant="outline" onClick={() => setNovoCliente({ nome: "", telefone: "" })}>
                <UserPlus /> Cliente novo
              </Button>
            )}
            {buscandoCliente && (cliente || !ehOrcamento) && (
              <Button size="sm" variant="ghost" onClick={() => setBuscandoCliente(false)}>
                Cancelar
              </Button>
            )}
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setBuscandoCliente(true)} className="flex min-h-11 items-center gap-3 rounded-xl border border-dashed border-border px-3 text-left text-sm text-muted-foreground hover:border-foreground/30 hover:text-foreground">
          <UserRound className="size-5" />
          <span className="flex-1">Consumidor (sem cadastro)</span>
          <span className="text-primary">Identificar</span>
        </button>
      )}
    </section>
  );

  const blocoPagamento = (
    <section className="grid gap-3">
      <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{ehOrcamento ? "Condição de pagamento" : "Pagamento"}</h3>
      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Forma de pagamento">
        {(Object.keys(FORMAS_VENDA) as FormaVenda[]).map((f) => (
          <button
            key={f}
            type="button"
            role="radio"
            aria-checked={forma === f}
            onClick={() => mudarPagamento({ forma: forma === f && ehOrcamento ? null : f, parcelas: 1 })}
            className={cn(
              "h-11 rounded-xl border text-sm font-medium transition-colors",
              forma === f ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:border-foreground/30",
            )}
          >
            {FORMAS_VENDA[f]}
          </button>
        ))}
      </div>

      {parcelado && (
        <div className="grid grid-cols-2 gap-3">
          <Campo id="bal-parcelas" rotulo={forma === "credito" ? "Parcelas no cartão" : "Parcelas"}>
            <Selecao id="bal-parcelas" value={pagamento.parcelas} onChange={(e) => mudarPagamento({ parcelas: Number(e.target.value) })}>
              {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n}x {totais.total ? `de ${formatarCentavos(dividirEmParcelas(totais.total, n)[0])}` : ""}
                </option>
              ))}
            </Selecao>
          </Campo>
          {forma === "a_prazo" && !ehOrcamento && (
            <Campo id="bal-venc" rotulo="1º vencimento">
              <Input id="bal-venc" type="date" value={primeiroVenc} min={hojeSP()} onChange={(e) => mudarPagamento({ primeiroVencimento: e.target.value })} />
            </Campo>
          )}
        </div>
      )}

      {cartao && !ehOrcamento && (
        <Campo id="bal-taxa" rotulo="Taxa da maquininha (%)" opcional dica={taxaNum ? `Você recebe ${formatarCentavos(valorLiquido(totais.total, taxaNum))}` : undefined}>
          <Input id="bal-taxa" inputMode="decimal" placeholder="0" value={pagamento.taxaPct} onChange={(e) => mudarPagamento({ taxaPct: e.target.value.replace(/[^\d,]/g, "") })} />
        </Campo>
      )}

      {forma === "dinheiro" && !ehOrcamento && (
        <div className="grid grid-cols-2 items-end gap-3">
          <Campo id="bal-recebido" rotulo="Valor recebido" opcional>
            <CampoDinheiro id="bal-recebido" valor={pagamento.recebidoCentavos} aoMudar={(v) => mudarPagamento({ recebidoCentavos: v })} />
          </Campo>
          <div className={cn("grid h-10 place-items-center rounded-lg text-sm", trocoValor > 0 ? "bg-ok-suave font-semibold text-ok" : "bg-muted text-muted-foreground")}>
            {trocoValor > 0 ? `Troco ${formatarCentavos(trocoValor)}` : "Sem troco"}
          </div>
        </div>
      )}

      {forma === "a_prazo" && !ehOrcamento && valoresParcelas.length > 0 && (
        <ul className="grid gap-1 rounded-xl bg-muted/50 p-3 text-sm">
          {valoresParcelas.map((v, i) => (
            <li key={i} className="flex justify-between">
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <CalendarClock className="size-3.5" /> {i + 1}ª · {dataCurta(somarMeses(primeiroVenc, i))}
              </span>
              <span className="codigo">{formatarCentavos(v)}</span>
            </li>
          ))}
        </ul>
      )}

      {!ehOrcamento && forma && forma !== "a_prazo" && (
        <label className="flex min-h-11 items-center gap-3 rounded-xl border border-border bg-card px-3 text-sm">
          <Switch checked={pagamento.emitirRecibo} onCheckedChange={(v) => mudarPagamento({ emitirRecibo: v })} />
          Emitir recibo assinável
        </label>
      )}
    </section>
  );

  const resumo = (
    <div className="grid gap-5">
      <section className="grid gap-1">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Itens {quantidade > 0 && <span className="codigo">· {quantidade}</span>}
          </h3>
          {linhas.length > 0 && (
            <button type="button" className="text-xs text-muted-foreground hover:text-atraso" onClick={() => setLinhas([])}>
              Limpar
            </button>
          )}
        </div>
        <ItensCarrinho linhas={linhas} estoque={estoque} limitarEstoque={limitarEstoque} aoMudar={mudarLinha} aoRemover={removerLinha} />
      </section>

      {linhas.length > 0 && (
        <>
          <AjustesCarrinho ajustes={ajustes} aoMudar={(a) => setAjustes((x) => ({ ...x, ...a }))} />
          {blocoCliente}
          {blocoPagamento}
          {ehOrcamento ? (
            <section className="grid gap-3">
              <Campo id="bal-validade" rotulo="Válido até" opcional dica={validade ? undefined : "Em branco: usa o prazo padrão da empresa."}>
                <Input id="bal-validade" type="date" value={validade} min={hojeSP()} onChange={(e) => setValidade(e.target.value)} />
              </Campo>
              <Campo id="bal-obs" rotulo="Observações para o cliente" opcional>
                <Textarea id="bal-obs" rows={2} value={observacoes} onChange={(e) => setObservacoes(e.target.value)} placeholder="Ex.: prazo de entrega, personalização" />
              </Campo>
              <Campo id="bal-obs-int" rotulo="Anotações internas" opcional dica="Não aparecem no PDF.">
                <Textarea id="bal-obs-int" rows={2} value={obsInternas} onChange={(e) => setObsInternas(e.target.value)} />
              </Campo>
            </section>
          ) : (
            <Campo id="bal-obs" rotulo="Observações" opcional>
              <Textarea id="bal-obs" rows={2} value={observacoes} onChange={(e) => setObservacoes(e.target.value)} placeholder="Ex.: entregar sábado, embrulhar para presente" />
            </Campo>
          )}

          <section className="picote grid gap-1.5 rounded-xl bg-card p-4 shadow-sm ring-1 ring-border">
            <LinhaTotal rotulo="Subtotal" valor={totais.subtotal} />
            {totais.desconto > 0 && <LinhaTotal rotulo="Desconto" valor={totais.desconto} sinal="-" />}
            {(ajustes.freteCentavos > 0 || ajustes.freteCortesia) && (
              <div className="flex items-baseline justify-between text-sm text-muted-foreground">
                <span>Frete</span>
                <span className="codigo">{ajustes.freteCortesia ? "Cortesia" : `+ ${formatarCentavos(totais.frete)}`}</span>
              </div>
            )}
            {linhas.some((l) => l.brinde) && (
              <p className="text-xs text-ok">
                {linhas.filter((l) => l.brinde).reduce((t, l) => t + l.quantidade, 0)} item(ns) de brinde ({formatarCentavos(linhas.filter((l) => l.brinde).reduce((t, l) => t + l.quantidade * l.preco, 0))})
              </p>
            )}
            <div className="mt-1 border-t border-dashed border-border pt-2">
              <LinhaTotal rotulo="Total" valor={totais.total} destaque />
              {parcelado && pagamento.parcelas > 1 && (
                <p className="text-right text-sm text-muted-foreground codigo">
                  {pagamento.parcelas}x de {formatarCentavos(valoresParcelas[0] ?? 0)}
                </p>
              )}
            </div>
          </section>

          <div className="grid gap-2">
            {ehOrcamento ? (
              <Button size="lg" className="h-12 text-base" disabled={ocupado} onClick={() => void gravarOrcamento()}>
                <FileText /> {ocupado ? "Salvando…" : orcamento?.id ? "Salvar orçamento" : "Criar orçamento"}
              </Button>
            ) : (
              <>
                <Button size="lg" className="h-12 text-base" disabled={ocupado || !forma} onClick={() => void finalizarVenda()}>
                  <Check /> {ocupado ? "Registrando…" : forma ? `Finalizar · ${formatarCentavos(totais.total)}` : "Escolha a forma de pagamento"}
                </Button>
                {podeOrcar && (
                  <Button variant="outline" disabled={ocupado} onClick={() => void gravarOrcamento()}>
                    <FileText /> Salvar como orçamento
                  </Button>
                )}
              </>
            )}
          </div>
        </>
      )}
    </div>
  );

  return (
    <>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start">
        <Vitrine produtos={produtos} noCarrinho={noCarrinho} venderSemEstoque={venderSemEstoque} ignorarEstoque={ehOrcamento} aoEscolher={adicionar} />
        {grande && <aside className="sticky top-4 max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border border-border bg-background/60 p-4">{resumo}</aside>}
      </div>

      {!grande && (
        <>
          <div className="h-20" aria-hidden />
          <div data-barra-fixa className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40 px-3 pb-2 md:inset-x-auto md:right-8 md:bottom-6 md:w-96 md:px-0 md:pb-0">
            <button
              type="button"
              onClick={() => setCarrinhoAberto(true)}
              className="flex h-14 w-full items-center gap-3 rounded-2xl bg-sidebar px-4 text-sidebar-foreground shadow-lg shadow-black/20 transition-transform active:scale-[0.99]"
            >
              <span className="relative">
                <ShoppingBag className="size-5" />
                {quantidade > 0 && <span className="absolute -top-2 -right-2.5 grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[11px] font-semibold text-primary-foreground codigo">{quantidade}</span>}
              </span>
              <span className="flex-1 text-left text-sm font-medium">{quantidade ? (ehOrcamento ? "Ver orçamento" : "Ver carrinho e pagar") : "Carrinho vazio"}</span>
              <span className="text-lg font-semibold codigo">{formatarCentavos(totais.total)}</span>
            </button>
          </div>
          <Painel aberto={carrinhoAberto} aoMudar={setCarrinhoAberto} titulo={ehOrcamento ? (orcamento?.numero ? `Orçamento ${orcamento.numero}` : "Novo orçamento") : "Carrinho"}>
            {resumo}
          </Painel>
        </>
      )}

      {concluida && (
        <Painel aberto aoMudar={(v) => !v && setConcluida(null)} titulo="Venda registrada!" descricao={concluida.cliente ? concluida.cliente.nome : "Consumidor"}>
          <div className="grid gap-4">
            <div className="grid place-items-center gap-1 rounded-2xl bg-ok-suave py-6 text-ok">
              <Check className="size-8" />
              <span className="text-3xl font-semibold codigo">{formatarCentavos(concluida.total)}</span>
              <span className="text-sm">{FORMAS_VENDA[concluida.forma]}</span>
              {concluida.troco > 0 && <span className="mt-1 rounded-full bg-background px-3 py-1 text-sm font-semibold text-foreground">Troco: {formatarCentavos(concluida.troco)}</span>}
            </div>
            <p className="text-sm text-muted-foreground">Envie o comprovante para o cliente:</p>
            <CompartilharPdf
              url={concluida.reciboId ? `/recibos/${concluida.reciboId}/pdf` : `/vendas/${concluida.vendaId}/pdf`}
              nomeArquivo={nomeArquivoDocumento(concluida.reciboId ? "Recibo" : "Comprovante de compra", "", concluida.cliente?.nome)}
              mensagem={`Olá${concluida.cliente ? `, ${primeiroNome(concluida.cliente.nome)}` : ""}! Obrigado pela compra. Segue o comprovante no valor de ${formatarCentavos(concluida.total)}.`}
              telefone={concluida.cliente?.telefone}
              email={concluida.cliente?.email}
            />
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" render={<Link href={concluida.reciboId ? `/recibos/${concluida.reciboId}` : `/vendas/${concluida.vendaId}`} />}>
                {concluida.reciboId ? "Ver recibo" : "Ver venda"}
              </Button>
              <Button onClick={() => setConcluida(null)}>Nova venda</Button>
            </div>
          </div>
        </Painel>
      )}
    </>
  );
}

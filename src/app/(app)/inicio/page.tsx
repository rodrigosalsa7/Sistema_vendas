import { ArrowRight, Cake, CalendarClock, Check, CircleAlert, FilePlus2, FileClock, PackageMinus, PackageX, ScanBarcode, TriangleAlert, UserPlus, WalletCards } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { GraficoCaixa, GraficoVendas, Ranking, type PontoDia } from "./grafico";
import { Filtros } from "@/components/comum/busca";
import { GradeModulos } from "@/components/shell/barra-inferior";
import { Button } from "@/components/ui/button";
import { obterContexto } from "@/lib/contexto";
import { MESES, dataCurta, diaSP, hojeSP, nomeMes, pode, primeiroDoMes, somarDias, somarMeses, ultimoDoMes } from "@/lib/dominio";
import { formatarCentavos, formatarData, primeiroNome, saudacao } from "@/lib/formatacao";
import { supabaseServidor } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Início" };

async function primeirosPassos(empresaId: string, usuarioId: string) {
  const supabase = await supabaseServidor();
  const [{ data: e }, { count: equipe }, { count: produtos }] = await Promise.all([
    supabase.from("empresa").select("cnpj, logo_path, chave_pix, responsavel_nome, responsavel_cpf, cidade").eq("id", empresaId).maybeSingle(),
    supabase.from("usuario_empresa").select("id", { count: "exact", head: true }).eq("empresa_id", empresaId).neq("usuario_id", usuarioId).is("arquivado_em", null),
    supabase.from("produto").select("id", { count: "exact", head: true }).eq("empresa_id", empresaId).is("arquivado_em", null),
  ]);
  if (!e) return [];
  return [
    { feito: (produtos ?? 0) > 0, texto: "Cadastrar os produtos (com foto e estoque)", href: "/produtos/novo" },
    { feito: Boolean(e.cnpj && e.cidade), texto: "Completar CNPJ e endereço da empresa", href: "/configuracoes/empresa#identificacao" },
    { feito: Boolean(e.logo_path), texto: "Enviar o logo (vai nos orçamentos, recibos e catálogos)", href: "/configuracoes/empresa#marca" },
    { feito: Boolean(e.responsavel_nome && e.responsavel_cpf), texto: "Informar quem assina os recibos", href: "/configuracoes/empresa#recibos" },
    { feito: Boolean(e.chave_pix), texto: "Cadastrar a chave Pix", href: "/configuracoes/empresa#recibos" },
    { feito: (equipe ?? 0) > 0, texto: "Convidar a equipe", href: "/configuracoes/acessos?convidar=1" },
  ];
}

interface Resumo {
  vendas: number;
  faturado_centavos: number;
  itens: number;
  ticket_medio_centavos: number | null;
  a_receber_centavos: number;
  cartao_a_receber_centavos: number | null;
  recebido_centavos: number | null;
  despesas_centavos: number | null;
  saldo_caixa_centavos: number | null;
  lucro_bruto_centavos: number | null;
  orcamentos_enviados: number;
  orcamentos_aprovados: number;
  conversao_pct: number | null;
}

interface Giro {
  produto_id: string;
  codigo: string;
  nome: string;
  estoque: number;
  quantidade: number;
  faturado_centavos: number;
  ultima_venda: string | null;
}

function periodo(chave: string, hoje: string) {
  const mes = primeiroDoMes(hoje);
  switch (chave) {
    case "hoje":
      return { inicio: hoje, fim: hoje, nome: "Hoje" };
    case "7dias":
      return { inicio: somarDias(hoje, -6), fim: hoje, nome: "Últimos 7 dias" };
    case "anterior":
      return { inicio: somarMeses(mes, -1), fim: ultimoDoMes(somarMeses(mes, -1)), nome: nomeMes(somarMeses(mes, -1)) };
    default:
      return { inicio: mes, fim: hoje, nome: nomeMes(mes) };
  }
}

function Numero({ rotulo, valor, nota, tom }: { rotulo: string; valor: string; nota?: string; tom?: "ok" | "atraso" }) {
  return (
    <div className="space-y-1 bg-card p-4">
      <p className="text-xs font-medium text-muted-foreground">{rotulo}</p>
      <p className={cn("text-xl font-semibold tracking-tight numeros md:text-2xl", tom === "ok" && "text-ok", tom === "atraso" && "text-atraso")}>{valor}</p>
      {nota && <p className="text-xs text-muted-foreground numeros">{nota}</p>}
    </div>
  );
}

const TOM_ALERTA = {
  marca: "bg-marca-suave",
  atraso: "bg-atraso-suave text-atraso",
  parcial: "bg-parcial-suave text-parcial",
} as const;

function Alerta({ href, tom, icone, children }: { href: string; tom: keyof typeof TOM_ALERTA; icone: ReactNode; children: ReactNode }) {
  return (
    <Link href={href} className={cn("flex min-h-12 items-center gap-3 rounded-xl px-4 py-2 text-sm", TOM_ALERTA[tom])}>
      {icone}
      <span className="flex-1">{children}</span>
      <ArrowRight className="size-4 shrink-0" />
    </Link>
  );
}

export default async function Inicio({ searchParams }: { searchParams: Promise<{ aviso?: string; periodo?: string }> }) {
  const { aviso, periodo: chavePeriodo = "mes" } = await searchParams;
  const ctx = await obterContexto();
  const agora = new Date();
  const hoje = hojeSP();
  const admin = ctx.superAdmin || ctx.perfil === "administrador";
  const comEmpresa = Boolean(ctx.empresa);
  const verValores = comEmpresa && pode.verValores(ctx);
  const verCaixa = comEmpresa && pode.mexerNoCaixa(ctx);
  const verCusto = comEmpresa && pode.verCusto(ctx);
  const vender = comEmpresa && pode.vender(ctx);
  const supabase = await supabaseServidor();
  const p = periodo(chavePeriodo, hoje);
  const empresaId = ctx.empresa?.id ?? "";

  const { data: emp } = comEmpresa ? await supabase.from("empresa").select("dias_produto_parado").eq("id", empresaId).maybeSingle() : { data: null };
  const diasParado = emp?.dias_produto_parado ?? 60;

  const [passos, resumo, atrasadas, vencendoParcelas, orcVencendo, produtos, giroPeriodo, giroParado, vendasPeriodo, caixa12, aniversariantes] = comEmpresa
    ? await Promise.all([
        admin ? primeirosPassos(empresaId, ctx.usuario.id) : Promise.resolve([]),
        verValores ? supabase.rpc("resumo_painel", { p_empresa: empresaId, p_inicio: p.inicio, p_fim: p.fim }) : Promise.resolve({ data: null }),
        verValores ? supabase.from("venda_v").select("id, saldo_centavos").eq("empresa_id", empresaId).eq("em_atraso", true).is("arquivado_em", null) : Promise.resolve({ data: [] }),
        verValores
          ? supabase.from("venda_v").select("id, saldo_centavos").eq("empresa_id", empresaId).eq("em_atraso", false).neq("status", "cancelada").is("arquivado_em", null).gte("proximo_vencimento", hoje).lte("proximo_vencimento", somarDias(hoje, 7))
          : Promise.resolve({ data: [] }),
        verValores
          ? supabase.from("orcamento").select("id", { count: "exact", head: true }).eq("empresa_id", empresaId).eq("atual", true).eq("status", "enviado").is("arquivado_em", null).gte("validade", hoje).lte("validade", somarDias(hoje, 3))
          : Promise.resolve({ count: 0 }),
        supabase.from("produto").select("id, codigo, nome, estoque, estoque_minimo, criado_em").eq("empresa_id", empresaId).eq("ativo", true).is("arquivado_em", null),
        verValores ? supabase.rpc("giro_produtos", { p_empresa: empresaId, p_inicio: p.inicio, p_fim: p.fim }) : Promise.resolve({ data: [] }),
        supabase.rpc("giro_produtos", { p_empresa: empresaId, p_inicio: somarDias(hoje, -diasParado), p_fim: hoje }),
        verValores
          ? supabase.from("venda").select("criado_em, valor_total_centavos").eq("empresa_id", empresaId).neq("status", "cancelada").is("arquivado_em", null).gte("criado_em", `${p.inicio}T00:00:00-03:00`).lte("criado_em", `${p.fim}T23:59:59.999-03:00`)
          : Promise.resolve({ data: [] }),
        verCaixa ? supabase.from("lancamento_caixa").select("data, tipo, valor_centavos").eq("empresa_id", empresaId).is("arquivado_em", null).gte("data", somarMeses(primeiroDoMes(hoje), -11)).lte("data", ultimoDoMes(hoje)) : Promise.resolve({ data: [] }),
        verValores ? supabase.from("cliente").select("id, nome, data_nascimento").eq("empresa_id", empresaId).is("arquivado_em", null).is("anonimizado_em", null).not("data_nascimento", "is", null) : Promise.resolve({ data: [] }),
      ])
    : [[], { data: null }, { data: [] }, { data: [] }, { count: 0 }, { data: [] }, { data: [] }, { data: [] }, { data: [] }, { data: [] }, { data: [] }];

  const cadastros = ctx.superAdmin ? ((await supabase.from("solicitacao_acesso").select("id", { count: "exact", head: true }).eq("status", "pendente")).count ?? 0) : 0;
  const r = resumo.data as Resumo | null;
  const pendentes = passos.filter((x) => !x.feito);
  const emAtraso = atrasadas.data ?? [];
  const aVencer = vencendoParcelas.data ?? [];
  const nOrcVencendo = orcVencendo.count ?? 0;

  // Estoque
  const listaProdutos = produtos.data ?? [];
  const zerados = listaProdutos.filter((x) => x.estoque <= 0);
  const baixos = listaProdutos.filter((x) => x.estoque > 0 && x.estoque <= x.estoque_minimo);
  const limiteParado = somarDias(hoje, -diasParado);
  const antigos = new Set(listaProdutos.filter((x) => diaSP(x.criado_em) <= limiteParado).map((x) => x.id));
  const parados = ((giroParado.data ?? []) as Giro[]).filter((g) => Number(g.quantidade) === 0 && g.estoque > 0 && antigos.has(g.produto_id));

  // Gráfico por dia
  const dias: string[] = [];
  for (let d = p.inicio; d <= p.fim && dias.length < 62; d = somarDias(d, 1)) dias.push(d);
  const porDia = new Map<string, { valor: number; vendas: number }>();
  for (const v of vendasPeriodo.data ?? []) {
    const d = diaSP(v.criado_em);
    const a = porDia.get(d) ?? { valor: 0, vendas: 0 };
    porDia.set(d, { valor: a.valor + v.valor_total_centavos, vendas: a.vendas + 1 });
  }
  const serieDias: PontoDia[] = dias.map((d) => ({ dia: d.slice(8), rotulo: dataCurta(d).slice(0, 5), valor: porDia.get(d)?.valor ?? 0, vendas: porDia.get(d)?.vendas ?? 0 }));

  const top = ((giroPeriodo.data ?? []) as Giro[])
    .filter((g) => Number(g.quantidade) > 0)
    .sort((a, b) => Number(b.quantidade) - Number(a.quantidade))
    .slice(0, 5)
    .map((g) => ({ nome: g.nome, quantidade: Number(g.quantidade), nota: formatarCentavos(Number(g.faturado_centavos)) }));

  const meses = Array.from({ length: 12 }, (_, i) => somarMeses(primeiroDoMes(hoje), i - 11));
  const doMes = (m: string, tipo: string) => (caixa12.data ?? []).filter((l) => l.tipo === tipo && l.data.slice(0, 7) === m.slice(0, 7)).reduce((t, l) => t + l.valor_centavos, 0);
  const serieMeses = meses.map((m) => ({ mes: MESES[Number(m.slice(5, 7)) - 1].slice(0, 3), rotulo: nomeMes(m), entradas: doMes(m, "receita"), saidas: doMes(m, "despesa") }));

  // Aniversariantes do mês (dia e mês, qualquer ano), a partir de hoje.
  const mesAtual = hoje.slice(5, 7);
  const aniversarios = (aniversariantes.data ?? [])
    .filter((c) => (c.data_nascimento as string).slice(5, 7) === mesAtual && (c.data_nascimento as string).slice(8) >= hoje.slice(8))
    .sort((a, b) => (a.data_nascimento as string).slice(8).localeCompare((b.data_nascimento as string).slice(8)));

  const temAlerta = cadastros > 0 || emAtraso.length > 0 || aVencer.length > 0 || nOrcVencendo > 0 || zerados.length > 0 || baixos.length > 0 || parados.length > 0 || aniversarios.length > 0;

  return (
    <div className="space-y-8">
      {aviso === "sem-permissao" && (
        <p role="alert" className="flex items-center gap-2 rounded-lg bg-parcial-suave px-3 py-2.5 text-sm text-parcial">
          <CircleAlert className="size-4 shrink-0" /> Seu perfil nesta empresa não tem acesso àquela tela.
        </p>
      )}

      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-sm text-muted-foreground capitalize">{formatarData(agora, { weekday: "long", day: "numeric", month: "long", year: undefined })}</p>
          <h1 className="font-display text-[2.4rem] leading-none tracking-tight md:text-5xl">
            {saudacao(agora)}, {primeiroNome(ctx.usuario.nome)}
          </h1>
          {r && (
            <p className="pt-1 text-muted-foreground">
              {chavePeriodo === "hoje" ? (r.vendas ? `${r.vendas} venda(s) hoje, ${formatarCentavos(r.faturado_centavos)}.` : "Nenhuma venda hoje ainda. Bora abrir o balcão?") : `${r.vendas} venda(s) em ${p.nome.toLowerCase()}.`}
            </p>
          )}
        </div>
        {comEmpresa && (
          <div className="flex flex-wrap gap-2">
            {vender && (
              <Button size="lg" render={<Link href="/vender" />}>
                <ScanBarcode /> Nova venda
              </Button>
            )}
            {pode.montarOrcamento(ctx) && (
              <Button size="lg" variant="outline" render={<Link href="/orcamentos/novo" />}>
                <FilePlus2 /> Novo orçamento
              </Button>
            )}
            {pode.receber(ctx) && (
              <Button size="lg" variant="outline" render={<Link href="/receber" />}>
                <WalletCards /> Receber
              </Button>
            )}
          </div>
        )}
      </section>

      {temAlerta && (
        <section aria-label="Alertas" className="grid gap-2 md:grid-cols-2">
          {cadastros > 0 && (
            <Alerta href="/empresas/cadastros" tom="marca" icone={<UserPlus className="size-4 shrink-0 text-primary" />}>
              {cadastros === 1 ? "1 cadastro novo esperando" : `${cadastros} cadastros novos esperando`} sua aprovação
            </Alerta>
          )}
          {emAtraso.length > 0 && (
            <Alerta href="/receber?ver=atraso" tom="atraso" icone={<TriangleAlert className="size-4 shrink-0" />}>
              {emAtraso.length} venda(s) com parcela vencida · {formatarCentavos(emAtraso.reduce((t, e) => t + e.saldo_centavos, 0))} em aberto
            </Alerta>
          )}
          {aVencer.length > 0 && (
            <Alerta href="/receber?ver=semana" tom="parcial" icone={<CalendarClock className="size-4 shrink-0" />}>
              {aVencer.length} parcela(s) vencem nos próximos 7 dias. Vale lembrar o cliente.
            </Alerta>
          )}
          {nOrcVencendo > 0 && (
            <Alerta href="/orcamentos?status=enviado" tom="parcial" icone={<FileClock className="size-4 shrink-0" />}>
              {nOrcVencendo} orçamento(s) enviado(s) vencem em até 3 dias. Hora de chamar no WhatsApp.
            </Alerta>
          )}
          {zerados.length > 0 && (
            <Alerta href="/produtos?ver=zerados" tom="atraso" icone={<PackageX className="size-4 shrink-0" />}>
              {zerados.length === 1 ? `${zerados[0].nome} está sem estoque` : `${zerados.length} produtos sem estoque`}
            </Alerta>
          )}
          {baixos.length > 0 && (
            <Alerta href="/produtos?ver=baixo" tom="parcial" icone={<PackageMinus className="size-4 shrink-0" />}>
              {baixos.length === 1 ? `${baixos[0].nome} chegou no estoque mínimo (${baixos[0].estoque})` : `${baixos.length} produtos no estoque mínimo. Hora de repor.`}
            </Alerta>
          )}
          {parados.length > 0 && (
            <Alerta href="/produtos?ver=parados" tom="marca" icone={<PackageMinus className="size-4 shrink-0 text-primary" />}>
              {parados.length} produto(s) sem venda há {diasParado} dias. Que tal uma promoção ou colocar no catálogo?
            </Alerta>
          )}
          {aniversarios.length > 0 && (
            <Alerta href={`/clientes/${aniversarios[0].id}`} tom="marca" icone={<Cake className="size-4 shrink-0 text-primary" />}>
              Aniversariantes do mês:{" "}
              {aniversarios
                .slice(0, 4)
                .map((c) => `${primeiroNome(c.nome)} (${dataCurta(c.data_nascimento).slice(0, 5)})`)
                .join(", ")}
              {aniversarios.length > 4 && ` e mais ${aniversarios.length - 4}`}. Um mimo ou cupom faz diferença.
            </Alerta>
          )}
        </section>
      )}

      {r && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold first-letter:uppercase">{p.nome}</h2>
            <Filtros
              parametro="periodo"
              atual={chavePeriodo}
              opcoes={[
                { valor: "hoje", rotulo: "Hoje" },
                { valor: "7dias", rotulo: "7 dias" },
                { valor: "mes", rotulo: "Este mês" },
                { valor: "anterior", rotulo: "Mês passado" },
              ]}
            />
          </div>
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border md:grid-cols-4">
            <Numero rotulo="Faturado" valor={formatarCentavos(r.faturado_centavos)} nota={`${r.vendas} venda(s) · ${r.itens} item(ns)`} />
            <Numero rotulo="Ticket médio" valor={r.ticket_medio_centavos ? formatarCentavos(r.ticket_medio_centavos) : "—"} />
            <Numero rotulo="A receber" valor={formatarCentavos(r.a_receber_centavos)} nota={r.cartao_a_receber_centavos ? `+ ${formatarCentavos(r.cartao_a_receber_centavos)} de cartão a cair` : "saldo das vendas"} tom={emAtraso.length ? "atraso" : undefined} />
            <Numero rotulo="Conversão de orçamentos" valor={r.conversao_pct === null ? "—" : `${Number(r.conversao_pct).toLocaleString("pt-BR")}%`} nota={`${r.orcamentos_aprovados} de ${r.orcamentos_enviados} aprovados`} />
            {verCaixa && (
              <>
                <Numero rotulo="Entrou no caixa" valor={formatarCentavos(r.recebido_centavos ?? 0)} tom="ok" />
                <Numero rotulo="Despesas" valor={formatarCentavos(r.despesas_centavos ?? 0)} />
                {verCusto && r.lucro_bruto_centavos !== null ? (
                  <Numero rotulo="Lucro bruto" valor={formatarCentavos(r.lucro_bruto_centavos)} nota="vendas menos custo dos produtos" tom={r.lucro_bruto_centavos < 0 ? "atraso" : undefined} />
                ) : (
                  <Numero rotulo="Saldo do caixa" valor={formatarCentavos(r.saldo_caixa_centavos ?? 0)} />
                )}
                <Link href="/relatorios" className="flex items-center justify-between gap-2 bg-card p-4 text-sm text-primary hover:bg-muted/40">
                  Ver relatórios <ArrowRight className="size-4" />
                </Link>
              </>
            )}
          </div>
        </section>
      )}

      {verValores && (
        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <section className="space-y-3 rounded-xl border border-border bg-card p-4">
            <h2 className="text-sm font-semibold">Vendas por dia</h2>
            <GraficoVendas dados={serieDias} />
          </section>
          <section className="space-y-3 rounded-xl border border-border bg-card p-4">
            <div className="flex items-baseline justify-between">
              <h2 className="text-sm font-semibold">Mais vendidos</h2>
              <span className="text-xs text-muted-foreground">quantidade · faturado</span>
            </div>
            <Ranking dados={top} vazio="Nenhum produto vendido no período." />
          </section>
        </div>
      )}

      {verCaixa && (
        <section className="space-y-3">
          <h2 className="font-semibold">Entradas × saídas por mês</h2>
          <div className="rounded-xl border border-border bg-card p-4">
            <GraficoCaixa dados={serieMeses} />
          </div>
        </section>
      )}

      {!verValores && comEmpresa && (
        <section className="space-y-3 md:max-w-2xl">
          <div className="flex items-baseline justify-between">
            <h2 className="font-semibold">Estoque para repor</h2>
            <Link href="/produtos?entrada=1" className="text-sm text-primary">
              Dar entrada
            </Link>
          </div>
          {[...zerados, ...baixos].length ? (
            <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
              {[...zerados, ...baixos].slice(0, 12).map((x) => (
                <li key={x.id}>
                  <Link href={`/produtos/${x.id}`} className="flex min-h-12 items-center gap-3 px-4 hover:bg-muted/40">
                    <span className="codigo text-xs text-muted-foreground">{x.codigo}</span>
                    <span className="min-w-0 flex-1 truncate">{x.nome}</span>
                    <span className={cn("text-sm font-medium numeros", x.estoque <= 0 ? "text-atraso" : "text-parcial")}>
                      {x.estoque} / mín. {x.estoque_minimo}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">Tudo abastecido. Nenhum produto abaixo do mínimo.</p>
          )}
        </section>
      )}

      {pendentes.length > 0 && (
        <section className="space-y-3 md:max-w-xl">
          <div className="flex items-baseline justify-between">
            <h2 className="font-semibold">Deixe a loja pronta</h2>
            <span className="text-sm text-muted-foreground numeros">
              {passos.length - pendentes.length} de {passos.length}
            </span>
          </div>
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
            {passos.map((x) => (
              <li key={x.texto}>
                {x.feito ? (
                  <span className="flex min-h-12 items-center gap-3 px-4 text-sm text-muted-foreground line-through decoration-border">
                    <Check className="size-4 text-ok" /> {x.texto}
                  </span>
                ) : (
                  <Link href={x.href} className="flex min-h-12 items-center gap-3 px-4 text-sm hover:bg-muted/50">
                    <span className="size-4 rounded-full border-2 border-input" aria-hidden />
                    <span className="flex-1">{x.texto}</span>
                    <ArrowRight className="size-4 text-muted-foreground" />
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="font-semibold">Acesso rápido</h2>
        <GradeModulos perfil={ctx.perfil} superAdmin={ctx.superAdmin} />
      </section>
    </div>
  );
}

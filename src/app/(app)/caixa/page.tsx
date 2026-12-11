import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ExcluirLancamento, FechamentoMes, Lancar } from "./componentes";
import { Cabecalho } from "@/components/cabecalho";
import { AbasLink } from "@/components/comum/abas";
import { Selo } from "@/components/comum/selo";
import { Vazio } from "@/components/comum/vazio";
import { contextoComEmpresa } from "@/lib/contexto";
import { FORMAS_CAIXA, dataCurta, diaSP, hojeSP, nomeMes, pode, primeiroDoMes, somarDias, somarMeses, ultimoDoMes } from "@/lib/dominio";
import { formatarCentavos } from "@/lib/formatacao";
import { supabaseServidor } from "@/lib/supabase/server";
import { cn, um } from "@/lib/utils";

export const metadata: Metadata = { title: "Caixa" };

const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

export default async function Caixa({ searchParams }: { searchParams: Promise<{ mes?: string; aba?: string; despesa?: string }> }) {
  const { mes, aba = "lancamentos", despesa } = await searchParams;
  const ctx = await contextoComEmpresa();
  if (!pode.mexerNoCaixa(ctx)) redirect("/inicio?aviso=sem-permissao");
  const supabase = await supabaseServidor();
  const hoje = hojeSP();
  const inicio = /^\d{4}-\d{2}$/.test(mes ?? "") ? `${mes}-01` : primeiroDoMes(hoje);
  const fim = ultimoDoMes(inicio);
  const rotuloMes = nomeMes(inicio);
  const chave = (d: string) => d.slice(0, 7);

  const [{ data: lancamentos }, { data: categorias }, { data: fechamento }, { data: vendasRecentes }] = await Promise.all([
    supabase
      .from("lancamento_caixa")
      .select("id, tipo, descricao, valor_centavos, data, forma, automatico, estorno_de, venda_id, categoria:categoria_id(nome)")
      .eq("empresa_id", ctx.empresa.id)
      .gte("data", inicio)
      .lte("data", fim)
      .is("arquivado_em", null)
      .order("data", { ascending: false })
      .order("criado_em", { ascending: false }),
    supabase.from("categoria_caixa").select("id, nome, tipo, sistema").eq("empresa_id", ctx.empresa.id).is("arquivado_em", null).is("sistema", null).order("ordem"),
    supabase.from("caixa_fechamento").select("fechado").eq("empresa_id", ctx.empresa.id).eq("competencia", inicio).maybeSingle(),
    supabase.from("venda_v").select("id, numero, criado_em, cliente_nome").eq("empresa_id", ctx.empresa.id).eq("status", "concluida").gte("criado_em", `${somarDias(hoje, -60)}T00:00:00-03:00`).order("criado_em", { ascending: false }).limit(100),
  ]);

  const lista = lancamentos ?? [];
  const clientes = await clientesDasVendas(lista.map((l) => l.venda_id));
  const entradas = lista.filter((l) => l.tipo === "receita").reduce((t, l) => t + l.valor_centavos, 0);
  const saidas = lista.filter((l) => l.tipo === "despesa").reduce((t, l) => t + l.valor_centavos, 0);
  const fechado = Boolean(fechamento?.fechado);
  const mesPassado = inicio < primeiroDoMes(hoje);

  // Agrupa por dia
  const porDia = new Map<string, typeof lista>();
  for (const l of lista) porDia.set(l.data, [...(porDia.get(l.data) ?? []), l]);

  return (
    <div className="max-w-4xl">
      <Cabecalho
        titulo="Caixa"
        descricao="Recebimentos das vendas entram sozinhos. Cartão de crédito entra mês a mês, nas datas em que o dinheiro cai."
        acoes={!fechado && <Lancar empresaId={ctx.empresa.id} categorias={categorias ?? []} vendas={(vendasRecentes ?? []).map((v) => ({ id: v.id, rotulo: [v.numero, v.cliente_nome, dataCurta(diaSP(v.criado_em))].filter(Boolean).join(" · ") }))} abrirDespesa={despesa === "1"} />}
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <Link href={`/caixa?mes=${chave(somarMeses(inicio, -1))}&aba=${aba}`} aria-label="Mês anterior" className="grid size-10 place-items-center rounded-lg hover:bg-muted">
            <ChevronLeft className="size-5" />
          </Link>
          <h2 className="min-w-44 text-center text-lg font-semibold first-letter:uppercase">{rotuloMes}</h2>
          <Link href={`/caixa?mes=${chave(somarMeses(inicio, 1))}&aba=${aba}`} aria-label="Próximo mês" className="grid size-10 place-items-center rounded-lg hover:bg-muted">
            <ChevronRight className="size-5" />
          </Link>
        </div>
        <div className="flex items-center gap-2">
          <FechamentoMes competencia={inicio} fechado={fechado} podeFechar={mesPassado} admin={pode.administrar(ctx)} rotulo={nomeMes(inicio)} />
        </div>
      </div>

      <section className="mb-6 grid grid-cols-3 gap-3">
        {[
          ["Entradas", entradas, "text-ok"],
          ["Saídas", saidas, "text-atraso"],
          ["Resultado", entradas - saidas, entradas - saidas < 0 ? "text-atraso" : ""],
        ].map(([r, v, c]) => (
          <div key={r as string} className="rounded-xl border border-border bg-card p-3 md:p-4">
            <p className="text-xs text-muted-foreground">{r}</p>
            <p className={cn("mt-1 text-base font-semibold codigo md:text-xl", c as string)}>{formatarCentavos(v as number)}</p>
          </div>
        ))}
      </section>

      <AbasLink
        base={`/caixa?mes=${chave(inicio)}`}
        atual={aba}
        abas={[
          { id: "lancamentos", nome: "Lançamentos", contagem: lista.length },
          { id: "previstos", nome: "A receber" },
          { id: "categorias", nome: "Por categoria" },
        ]}
      />

      <div className="mt-4">
        {aba === "previstos" ? (
          <Previstos empresaId={ctx.empresa.id} hoje={hoje} />
        ) : aba === "categorias" ? (
          <PorCategoria lancamentos={lista} />
        ) : lista.length === 0 ? (
          <Vazio titulo="Nada lançado neste mês" />
        ) : (
          <div className="space-y-4">
            {[...porDia.entries()].map(([dia, itens]) => (
              <section key={dia}>
                <h3 className="mb-1.5 text-xs font-medium text-muted-foreground codigo">
                  {dataCurta(dia)} · {DIAS[new Date(`${dia}T12:00:00`).getDay()]}
                </h3>
                <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
                  {itens.map((l) => (
                    <li key={l.id} className="flex min-h-14 items-center gap-3 pl-4">
                      <span className="min-w-0 flex-1 py-2">
                        <span className="block truncate text-sm font-medium">
                          {l.venda_id ? (
                            <Link href={`/vendas/${l.venda_id}`} className="underline-offset-4 hover:underline">
                              {comCliente(l.descricao, clientes.get(l.venda_id))}
                            </Link>
                          ) : (
                            l.descricao
                          )}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {um(l.categoria as unknown as { nome: string } | null)?.nome}
                          {l.forma ? ` · ${FORMAS_CAIXA[l.forma as keyof typeof FORMAS_CAIXA]}` : ""}
                          {l.automatico ? " · automático" : ""}
                        </span>
                      </span>
                      <span className={cn("text-sm font-medium codigo", l.tipo === "despesa" || l.valor_centavos < 0 ? "text-atraso" : "text-ok")}>
                        {l.tipo === "despesa" ? "−" : l.valor_centavos < 0 ? "" : "+"}
                        {formatarCentavos(l.valor_centavos)}
                      </span>
                      {!l.automatico && !fechado ? <ExcluirLancamento id={l.id} descricao={`${l.descricao} · ${formatarCentavos(l.valor_centavos)}`} /> : <span className="w-3" />}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** Nome do cliente das vendas citadas nos lançamentos (pela visão que respeita o perfil). */
async function clientesDasVendas(ids: (string | null)[]) {
  const unicos = [...new Set(ids.filter((i): i is string => Boolean(i)))];
  if (!unicos.length) return new Map<string, string>();
  const supabase = await supabaseServidor();
  const { data } = await supabase.from("venda_v").select("id, cliente_nome").in("id", unicos);
  return new Map((data ?? []).map((c) => [c.id as string, (c.cliente_nome as string | null) ?? ""]));
}

/** "VEN-2026-0001 · Pix" → "VEN-2026-0001 · Camila Gomes · Pix" (sem repetir o nome). */
function comCliente(descricao: string, cliente: string | undefined) {
  if (!cliente || descricao.includes(cliente)) return descricao;
  const m = descricao.match(/^((?:Estorno · |Devolução · )?VEN-\d{4}-\d+)( · )?/);
  return m ? `${m[1]} · ${cliente}${descricao.slice(m[0].length) ? ` · ${descricao.slice(m[0].length)}` : ""}` : `${descricao} · ${cliente}`;
}

type Parcela = { numero: number; vencimento: string; valor_centavos: number; arquivado_em: string | null };

async function Previstos({ empresaId, hoje }: { empresaId: string; hoje: string }) {
  const supabase = await supabaseServidor();
  const [{ data: cartao }, { data: vendas }] = await Promise.all([
    supabase.from("lancamento_caixa").select("id, descricao, valor_centavos, data, venda_id").eq("empresa_id", empresaId).eq("forma", "credito").eq("tipo", "receita").gt("data", hoje).is("arquivado_em", null).order("data"),
    supabase
      .from("venda")
      .select("id, numero, criado_em, valor_pago_centavos, saldo_centavos, cliente:cliente_id(nome), parcela_prevista(numero, vencimento, valor_centavos, arquivado_em)")
      .eq("empresa_id", empresaId)
      .eq("status", "concluida")
      .neq("status_financeiro", "quitado")
      .gt("saldo_centavos", 0)
      .is("arquivado_em", null)
      .order("criado_em"),
  ]);
  const clientes = await clientesDasVendas((cartao ?? []).map((c) => c.venda_id));
  type Linha = { chave: string; data: string; descricao: string; valor: number; atrasada: boolean; href: string };
  const parcelas: Linha[] = [];
  for (const v of vendas ?? []) {
    const cliente = um(v.cliente as unknown as { nome: string } | null)?.nome;
    const ps = ((v.parcela_prevista as Parcela[]) ?? []).filter((p) => !p.arquivado_em).sort((a, b) => a.numero - b.numero);
    let restantePago = v.valor_pago_centavos;
    if (!ps.length) {
      parcelas.push({ chave: v.id, data: diaSP(v.criado_em), descricao: [v.numero, cliente, "saldo sem parcelas"].filter(Boolean).join(" · "), valor: v.saldo_centavos, atrasada: false, href: `/vendas/${v.id}` });
      continue;
    }
    for (const p of ps) {
      const coberto = Math.min(restantePago, p.valor_centavos);
      restantePago -= coberto;
      const falta = p.valor_centavos - coberto;
      if (falta > 0) parcelas.push({ chave: `${v.id}-${p.numero}`, data: p.vencimento, descricao: [v.numero, cliente, `parcela ${p.numero}/${ps.length}`].filter(Boolean).join(" · "), valor: falta, atrasada: p.vencimento < hoje, href: `/vendas/${v.id}` });
    }
  }
  parcelas.sort((a, b) => a.data.localeCompare(b.data));
  const totalParcelas = parcelas.reduce((t, p) => t + p.valor, 0);
  const totalCartao = (cartao ?? []).reduce((t, c) => t + c.valor_centavos, 0);

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <section className="space-y-2">
        <div className="flex items-baseline justify-between">
          <h3 className="font-semibold">Clientes a pagar</h3>
          <span className="text-sm codigo">{formatarCentavos(totalParcelas)}</span>
        </div>
        {parcelas.length ? (
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
            {parcelas.map((p) => (
              <li key={p.chave}>
                <Link href={p.href} className="flex min-h-12 items-center gap-3 px-4 text-sm hover:bg-muted/40">
                  <span className="w-20 codigo">{dataCurta(p.data)}</span>
                  <span className="min-w-0 flex-1 truncate">{p.descricao}</span>
                  <span className="font-medium codigo">{formatarCentavos(p.valor)}</span>
                  {p.atrasada && <Selo tom="atraso">Atraso</Selo>}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <Vazio titulo="Nada a receber de clientes" />
        )}
      </section>
      <section className="space-y-2">
        <div className="flex items-baseline justify-between">
          <h3 className="font-semibold">Cartão a cair</h3>
          <span className="text-sm codigo">{formatarCentavos(totalCartao)}</span>
        </div>
        {cartao?.length ? (
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
            {cartao.map((c) => (
              <li key={c.id} className="flex min-h-12 items-center gap-3 px-4 text-sm">
                <span className="w-20 codigo">{dataCurta(c.data)}</span>
                <span className="min-w-0 flex-1 truncate">{comCliente(c.descricao, clientes.get(c.venda_id ?? ""))}</span>
                <span className="font-medium codigo">{formatarCentavos(c.valor_centavos)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <Vazio titulo="Nenhuma parcela de cartão a cair" />
        )}
      </section>
    </div>
  );
}

/** Entradas e saídas do mês somadas por categoria, com a fatia de cada uma. */
function PorCategoria({ lancamentos }: { lancamentos: { tipo: string; valor_centavos: number; categoria: unknown }[] }) {
  if (!lancamentos.length) return <Vazio titulo="Nada lançado neste mês" />;
  const grupos = new Map<string, { tipo: string; nome: string; total: number; qtd: number }>();
  for (const l of lancamentos) {
    const nome = um(l.categoria as { nome: string } | null)?.nome ?? "Sem categoria";
    const k = `${l.tipo}:${nome}`;
    const g = grupos.get(k) ?? { tipo: l.tipo, nome, total: 0, qtd: 0 };
    g.total += l.valor_centavos;
    g.qtd += 1;
    grupos.set(k, g);
  }
  const blocos = (["receita", "despesa"] as const).map((tipo) => {
    const itens = [...grupos.values()].filter((g) => g.tipo === tipo).sort((a, b) => b.total - a.total);
    return { tipo, itens, total: itens.reduce((t, g) => t + g.total, 0) };
  });
  return (
    <div className="grid gap-6 md:grid-cols-2">
      {blocos.map((b) => (
        <section key={b.tipo} className="space-y-2">
          <div className="flex items-baseline justify-between">
            <h3 className="font-semibold">{b.tipo === "receita" ? "Entradas" : "Saídas"}</h3>
            <span className="text-sm codigo">{formatarCentavos(b.total)}</span>
          </div>
          {b.itens.length ? (
            <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
              {b.itens.map((g) => {
                const pct = b.total ? Math.max(0, Math.round((g.total / b.total) * 100)) : 0;
                return (
                  <li key={g.nome} className="space-y-1.5 px-4 py-3 text-sm">
                    <div className="flex items-baseline gap-3">
                      <span className="min-w-0 flex-1 truncate font-medium">{g.nome}</span>
                      <span className="text-xs text-muted-foreground">
                        {g.qtd} {g.qtd === 1 ? "lançamento" : "lançamentos"} · {pct}%
                      </span>
                      <span className="font-medium codigo">{formatarCentavos(g.total)}</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                      <div className={cn("h-full rounded-full", b.tipo === "receita" ? "bg-ok" : "bg-atraso")} style={{ width: `${pct}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Vazio titulo={b.tipo === "receita" ? "Nenhuma entrada" : "Nenhuma saída"} />
          )}
        </section>
      ))}
    </div>
  );
}

import { CreditCard, HandCoins, MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Cabecalho } from "@/components/cabecalho";
import { Filtros } from "@/components/comum/busca";
import { Vazio } from "@/components/comum/vazio";
import { Button } from "@/components/ui/button";
import { contextoComEmpresa } from "@/lib/contexto";
import { dataCurta, hojeSP, linkWhatsApp, pode, somarDias } from "@/lib/dominio";
import { formatarCentavos, primeiroNome } from "@/lib/formatacao";
import { supabaseServidor } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "A receber" };

interface Cobranca {
  vendaId: string;
  numero: string;
  cliente: string | null;
  telefone: string | null;
  parcela: number | null;
  vencimento: string | null;
  valor: number;
  grupo: "atraso" | "semana" | "proximas" | "sem_data";
}

export default async function Receber({ searchParams }: { searchParams: Promise<{ ver?: string }> }) {
  const { ver = "" } = await searchParams;
  const ctx = await contextoComEmpresa();
  if (!pode.receber(ctx)) redirect("/inicio?aviso=sem-permissao");
  const supabase = await supabaseServidor();
  const hoje = hojeSP();
  const semana = somarDias(hoje, 7);

  const { data: vendas } = await supabase
    .from("venda_v")
    .select("id, numero, cliente_nome, cliente_telefone, valor_pago_centavos, saldo_centavos")
    .eq("empresa_id", ctx.empresa.id)
    .eq("status", "concluida")
    .neq("status_financeiro", "quitado")
    .gt("saldo_centavos", 0)
    .is("arquivado_em", null)
    .limit(1000);
  const ids = (vendas ?? []).map((v) => v.id);
  const [{ data: parcelas }, cartao] = await Promise.all([
    ids.length ? supabase.from("parcela_prevista").select("venda_id, numero, vencimento, valor_centavos").in("venda_id", ids).is("arquivado_em", null).order("numero") : Promise.resolve({ data: [] }),
    pode.mexerNoCaixa(ctx)
      ? supabase.from("lancamento_caixa").select("data, valor_centavos").eq("empresa_id", ctx.empresa.id).eq("forma", "credito").eq("automatico", true).gt("data", hoje).is("arquivado_em", null).order("data").limit(2000)
      : Promise.resolve({ data: [] }),
  ]);

  const porVenda = new Map<string, { numero: number; vencimento: string; valor_centavos: number }[]>();
  for (const p of parcelas ?? []) porVenda.set(p.venda_id, [...(porVenda.get(p.venda_id) ?? []), p]);

  const grupoDe = (venc: string | null): Cobranca["grupo"] => (!venc ? "sem_data" : venc < hoje ? "atraso" : venc <= semana ? "semana" : "proximas");
  const cobrancas: Cobranca[] = [];
  for (const v of vendas ?? []) {
    const lista = porVenda.get(v.id) ?? [];
    if (!lista.length) {
      cobrancas.push({ vendaId: v.id, numero: v.numero, cliente: v.cliente_nome, telefone: v.cliente_telefone, parcela: null, vencimento: null, valor: v.saldo_centavos, grupo: "sem_data" });
      continue;
    }
    // O que já foi pago cobre as primeiras parcelas; a parte restante de cada uma fica em aberto.
    let pago = v.valor_pago_centavos;
    for (const p of lista) {
      const coberto = Math.min(pago, p.valor_centavos);
      pago -= coberto;
      const resta = p.valor_centavos - coberto;
      if (resta > 0) cobrancas.push({ vendaId: v.id, numero: v.numero, cliente: v.cliente_nome, telefone: v.cliente_telefone, parcela: p.numero, vencimento: p.vencimento, valor: resta, grupo: grupoDe(p.vencimento) });
    }
  }
  cobrancas.sort((a, b) => (a.vencimento ?? "9999").localeCompare(b.vencimento ?? "9999"));

  const soma = (g: Cobranca["grupo"]) => cobrancas.filter((c) => c.grupo === g).reduce((t, c) => t + c.valor, 0);
  const conta = (g: Cobranca["grupo"]) => cobrancas.filter((c) => c.grupo === g).length;
  const lista = ver ? cobrancas.filter((c) => c.grupo === ver) : cobrancas;
  const total = cobrancas.reduce((t, c) => t + c.valor, 0);
  const cartaoTotal = (cartao.data ?? []).reduce((t, l) => t + l.valor_centavos, 0);
  const cartaoMes = (cartao.data ?? []).filter((l) => l.data.slice(0, 7) === hoje.slice(0, 7)).reduce((t, l) => t + l.valor_centavos, 0);

  const GRUPOS: Record<Cobranca["grupo"], string> = { atraso: "Em atraso", semana: "Vence em 7 dias", proximas: "Próximas", sem_data: "Sem parcelas combinadas" };

  return (
    <div className="max-w-4xl">
      <Cabecalho titulo="A receber" descricao={`${formatarCentavos(total)} em aberto nas vendas`} />

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi rotulo="Em atraso" valor={soma("atraso")} tom="atraso" />
        <Kpi rotulo="Próximos 7 dias" valor={soma("semana")} tom="parcial" />
        <Kpi rotulo="Depois" valor={soma("proximas") + soma("sem_data")} />
        {pode.mexerNoCaixa(ctx) && <Kpi rotulo="Cartão a cair" valor={cartaoTotal} dica={cartaoMes ? `${formatarCentavos(cartaoMes)} ainda este mês` : undefined} icone={<CreditCard className="size-4" />} />}
      </div>

      <div className="mb-4">
        <Filtros
          parametro="ver"
          atual={ver}
          opcoes={[
            { valor: "", rotulo: "Tudo", contagem: cobrancas.length },
            ...(["atraso", "semana", "proximas", "sem_data"] as const).map((g) => ({ valor: g, rotulo: GRUPOS[g], contagem: conta(g) })),
          ]}
        />
      </div>

      {lista.length === 0 ? (
        <Vazio titulo={ver ? "Nada neste filtro" : "Tudo recebido!"} descricao={ver ? undefined : "Nenhuma venda com saldo em aberto."} />
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
          {lista.map((c) => {
            const mensagem = `Olá${c.cliente ? `, ${primeiroNome(c.cliente)}` : ""}! Passando para lembrar ${c.parcela ? `da ${c.parcela}ª parcela` : "do saldo"} da sua compra ${c.numero}, no valor de ${formatarCentavos(c.valor)}${c.vencimento ? `, ${c.grupo === "atraso" ? "vencida em" : "com vencimento em"} ${dataCurta(c.vencimento)}` : ""}. Qualquer dúvida, estou à disposição!`;
            const whats = linkWhatsApp(c.telefone, mensagem);
            return (
              <li key={`${c.vendaId}-${c.parcela ?? 0}`} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <Link href={`/vendas/${c.vendaId}`} className="min-w-0 flex-1 hover:underline">
                  <span className="block truncate font-medium">{c.cliente ?? "Consumidor"}</span>
                  <span className="block text-sm text-muted-foreground">
                    <span className="codigo">{c.numero}</span>
                    {c.parcela ? ` · ${c.parcela}ª parcela` : " · saldo"}
                    {c.vencimento ? ` · ${dataCurta(c.vencimento)}` : ""}
                  </span>
                </Link>
                <span className={cn("font-semibold codigo", c.grupo === "atraso" && "text-atraso")}>{formatarCentavos(c.valor)}</span>
                <span className="flex gap-1.5">
                  {whats && (
                    <Button size="icon" variant="outline" className="text-[#128c4b]" aria-label="Cobrar pelo WhatsApp" title="Lembrete pelo WhatsApp" render={<a href={whats} target="_blank" rel="noopener" />}>
                      <MessageCircle />
                    </Button>
                  )}
                  <Button size="sm" render={<Link href={`/vendas/${c.vendaId}?receber=1`} />}>
                    <HandCoins /> Receber
                  </Button>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Kpi({ rotulo, valor, tom, dica, icone }: { rotulo: string; valor: number; tom?: "atraso" | "parcial"; dica?: string; icone?: React.ReactNode }) {
  return (
    <div className={cn("rounded-2xl border p-4", tom === "atraso" && valor > 0 ? "border-atraso/30 bg-atraso-suave" : tom === "parcial" && valor > 0 ? "border-parcial/30 bg-parcial-suave" : "border-border bg-card")}>
      <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        {icone}
        {rotulo}
      </span>
      <span className={cn("mt-1 block text-xl font-semibold codigo", tom === "atraso" && valor > 0 && "text-atraso")}>{formatarCentavos(valor)}</span>
      {dica && <span className="text-xs text-muted-foreground">{dica}</span>}
    </div>
  );
}

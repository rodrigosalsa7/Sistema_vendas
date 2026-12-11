import "server-only";
import { FORMAS_PAGAMENTO, FORMAS_VENDA, NOME_STATUS_FINANCEIRO, dataCurta, hojeSP, nomeMes, statusFinanceiroExibido } from "./dominio";
import { formatarCentavos } from "./formatacao";
import { type Celula, type FiltrosRelatorio, type IdRelatorio, type Relatorio, RELATORIOS, diasEntre, parcelasEmAberto, percentual } from "./relatorios-formato";
import { supabaseServidor } from "./supabase/server";
import { um } from "./utils";

type Banco = Awaited<ReturnType<typeof supabaseServidor>>;
// O cliente do Supabase não é tipado neste projeto: as linhas chegam como objetos soltos.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Linha = Record<string, any>;

interface Contexto {
  supabase: Banco;
  empresaId: string;
  inicio: string;
  fim: string;
  filtros: FiltrosRelatorio;
  verCusto: boolean;
}

/** Lê tudo, de mil em mil (o limite de linhas por pedido da API). */
async function todas(consulta: (de: number, ate: number) => PromiseLike<{ data: Linha[] | null; error: unknown }>) {
  const saida: Linha[] = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await consulta(de, de + 999);
    if (error) throw error;
    saida.push(...(data ?? []));
    if (!data || data.length < 1000) return saida;
  }
}

/** Consulta por lista de ids em lotes, para não estourar o tamanho da URL. */
async function emLotes(ids: string[], consulta: (lote: string[]) => PromiseLike<{ data: Linha[] | null; error: unknown }>) {
  const unicos = [...new Set(ids)];
  const partes = await Promise.all(
    Array.from({ length: Math.ceil(unicos.length / 150) }, async (_, i) => {
      const { data, error } = await consulta(unicos.slice(i * 150, i * 150 + 150));
      if (error) throw error;
      return data ?? [];
    }),
  );
  return partes.flat();
}

const soma = (linhas: Linha[], campo: string) => linhas.reduce((t, l) => t + (Number(l[campo]) || 0), 0);
const dataSP = (ts: string) => hojeSP(new Date(ts));
const mesesEntre = (inicio: string, fim: string) => {
  const meses: string[] = [];
  for (let m = inicio.slice(0, 7); m <= fim.slice(0, 7); ) {
    meses.push(m);
    const [a, n] = m.split("-").map(Number);
    m = n === 12 ? `${a + 1}-01` : `${a}-${String(n + 1).padStart(2, "0")}`;
  }
  return meses;
};

type Conteudo = Omit<Relatorio, "id" | "titulo" | "periodo">;
const NOME_FORMA = FORMAS_VENDA as Record<string, string>;
const inicioTs = (d: string) => `${d}T00:00:00-03:00`;
const fimTs = (d: string) => `${d}T23:59:59.999-03:00`;
const pct = (v: number | null) => (v === null ? "—" : `${v.toLocaleString("pt-BR")}%`);

async function vendas({ supabase, empresaId, inicio, fim, filtros }: Contexto): Promise<Conteudo> {
  const lista = await todas((de, ate) => {
    let q = supabase
      .from("venda_v")
      .select("id, numero, criado_em, cliente_nome, vendedor_id, vendedor_nome, forma_pagamento, parcelas, quantidade_itens, desconto_aplicado_centavos, frete_centavos, frete_cortesia, valor_total_centavos, status, status_financeiro, em_atraso")
      .eq("empresa_id", empresaId)
      .is("arquivado_em", null)
      .gte("criado_em", inicioTs(inicio))
      .lte("criado_em", fimTs(fim));
    if (filtros.vendedor) q = q.eq("vendedor_id", filtros.vendedor);
    if (filtros.forma) q = q.eq("forma_pagamento", filtros.forma);
    return q.order("criado_em").range(de, ate);
  });
  const validas = lista.filter((v) => v.status !== "cancelada");
  const total = soma(validas, "valor_total_centavos");
  const descontos = soma(validas, "desconto_aplicado_centavos");
  const agrupar = (chave: (v: Linha) => string) => {
    const g = new Map<string, { qtd: number; itens: number; valor: number }>();
    for (const v of validas) {
      const k = chave(v);
      const a = g.get(k) ?? { qtd: 0, itens: 0, valor: 0 };
      g.set(k, { qtd: a.qtd + 1, itens: a.itens + (v.quantidade_itens ?? 0), valor: a.valor + v.valor_total_centavos });
    }
    return [...g.entries()].sort((a, b) => b[1].valor - a[1].valor).map(([nome, x]) => [nome, x.qtd, x.itens, x.valor, x.qtd ? Math.round(x.valor / x.qtd) : null, percentual(x.valor, total)] as Celula[]);
  };
  const colunasGrupo = (primeira: string) =>
    [
      { rotulo: primeira, tipo: "texto" },
      { rotulo: "Vendas", tipo: "numero" },
      { rotulo: "Itens", tipo: "numero" },
      { rotulo: "Valor", tipo: "dinheiro" },
      { rotulo: "Ticket médio", tipo: "dinheiro" },
      { rotulo: "Participação", tipo: "pct" },
    ] as const;
  return {
    resumo: [
      { rotulo: "Vendas", valor: String(validas.length) },
      { rotulo: "Faturado", valor: formatarCentavos(total) },
      { rotulo: "Ticket médio", valor: validas.length ? formatarCentavos(Math.round(total / validas.length)) : "—" },
      { rotulo: "Descontos dados", valor: formatarCentavos(descontos) },
    ],
    secoes: [
      {
        colunas: [
          { rotulo: "Data", tipo: "data" },
          { rotulo: "Venda", tipo: "texto" },
          { rotulo: "Cliente", tipo: "texto" },
          { rotulo: "Vendedor", tipo: "texto" },
          { rotulo: "Forma", tipo: "texto" },
          { rotulo: "Itens", tipo: "numero" },
          { rotulo: "Situação", tipo: "texto" },
          { rotulo: "Valor", tipo: "dinheiro" },
        ],
        linhas: lista.map((v) => [
          dataSP(v.criado_em),
          v.numero,
          v.cliente_nome ?? "Consumidor",
          v.vendedor_nome ?? "",
          v.forma_pagamento ? `${NOME_FORMA[v.forma_pagamento] ?? v.forma_pagamento}${v.parcelas > 1 ? ` ${v.parcelas}x` : ""}` : "",
          v.quantidade_itens,
          NOME_STATUS_FINANCEIRO[statusFinanceiroExibido(v as { status: string; status_financeiro: string; em_atraso: boolean })],
          v.status === "cancelada" ? null : v.valor_total_centavos,
        ]),
        links: lista.map((v) => `/vendas/${v.id}`),
        total: ["Total", `${validas.length} vendas`, null, null, null, soma(validas, "quantidade_itens"), null, total],
        vazio: "Nenhuma venda no período.",
      },
      { titulo: "Por vendedor", colunas: [...colunasGrupo("Vendedor")], linhas: agrupar((v) => v.vendedor_nome ?? "Sem vendedor"), vazio: "Nenhuma venda no período." },
      { titulo: "Por forma de pagamento", colunas: [...colunasGrupo("Forma")], linhas: agrupar((v) => NOME_FORMA[v.forma_pagamento] ?? "Não informada"), vazio: "Nenhuma venda no período." },
    ],
    nota: lista.length > validas.length ? "As canceladas aparecem na lista, mas não entram nos totais." : undefined,
  };
}

async function pagamentos({ supabase, empresaId, inicio, fim }: Contexto): Promise<Conteudo> {
  const lista = await todas((de, ate) =>
    supabase
      .from("pagamento")
      .select("id, data, valor_centavos, forma, parcelas_cartao, taxa_pct, valor_liquido_centavos, pagador_nome, venda:venda_id(id, numero)")
      .eq("empresa_id", empresaId)
      .eq("estornado", false)
      .is("arquivado_em", null)
      .gte("data", inicio)
      .lte("data", fim)
      .order("data")
      .order("criado_em")
      .range(de, ate),
  );
  const total = soma(lista, "valor_centavos");
  const liquido = soma(lista, "valor_liquido_centavos");
  const formas = Object.entries(FORMAS_PAGAMENTO)
    .map(([chave, nome]) => {
      const desta = lista.filter((p) => p.forma === chave);
      return { nome, qtd: desta.length, valor: soma(desta, "valor_centavos"), liquido: soma(desta, "valor_liquido_centavos") };
    })
    .filter((f) => f.qtd > 0);
  return {
    resumo: [
      { rotulo: "Pagamentos", valor: String(lista.length) },
      { rotulo: "Recebido", valor: formatarCentavos(total) },
      { rotulo: "Taxas de cartão", valor: formatarCentavos(total - liquido) },
      { rotulo: "Líquido", valor: formatarCentavos(liquido) },
    ],
    secoes: [
      {
        colunas: [
          { rotulo: "Data", tipo: "data" },
          { rotulo: "Venda", tipo: "texto" },
          { rotulo: "Pagador", tipo: "texto" },
          { rotulo: "Forma", tipo: "texto" },
          { rotulo: "Valor", tipo: "dinheiro" },
          { rotulo: "Taxa", tipo: "pct" },
          { rotulo: "Líquido", tipo: "dinheiro" },
        ],
        linhas: lista.map((p) => {
          const forma = FORMAS_PAGAMENTO[p.forma as keyof typeof FORMAS_PAGAMENTO] ?? p.forma;
          return [p.data, um(p.venda as { numero: string } | null)?.numero ?? "", p.pagador_nome, p.forma === "credito" && p.parcelas_cartao > 1 ? `${forma} ${p.parcelas_cartao}x` : forma, p.valor_centavos, Number(p.taxa_pct) || null, p.valor_liquido_centavos];
        }),
        links: lista.map((p) => {
          const v = um(p.venda as { id: string } | null);
          return v ? `/vendas/${v.id}` : null;
        }),
        total: ["Total", `${lista.length} pagamentos`, null, null, total, null, liquido],
        vazio: "Nenhum pagamento no período.",
      },
      {
        titulo: "Por forma de pagamento",
        colunas: [
          { rotulo: "Forma", tipo: "texto" },
          { rotulo: "Pagamentos", tipo: "numero" },
          { rotulo: "Valor", tipo: "dinheiro" },
          { rotulo: "Líquido", tipo: "dinheiro" },
          { rotulo: "Participação", tipo: "pct" },
        ],
        linhas: formas.map((f) => [f.nome, f.qtd, f.valor, f.liquido, percentual(f.valor, total)]),
        vazio: "Nenhum pagamento no período.",
      },
    ],
  };
}

async function receber({ supabase, empresaId, fim }: Contexto): Promise<Conteudo> {
  const hoje = hojeSP();
  const abertas = await todas((de, ate) =>
    supabase
      .from("venda_v")
      .select("id, numero, criado_em, cliente_nome, cliente_telefone, valor_pago_centavos, saldo_centavos")
      .eq("empresa_id", empresaId)
      .is("arquivado_em", null)
      .neq("status", "cancelada")
      .neq("status_financeiro", "quitado")
      .order("criado_em")
      .range(de, ate),
  );
  const previstas = await emLotes(
    abertas.map((v) => v.id as string),
    (l) => supabase.from("parcela_prevista").select("venda_id, numero, vencimento, valor_centavos").in("venda_id", l).is("arquivado_em", null),
  );

  type Aberta = { vencimento: string; venda: Linha; parcela: string; aberto: number };
  const linhas: Aberta[] = [];
  for (const v of abertas) {
    const saldo = Math.max(0, (v.saldo_centavos as number) ?? 0);
    if (saldo === 0) continue;
    const minhas = previstas.filter((p) => p.venda_id === v.id) as { numero: number; vencimento: string; valor_centavos: number }[];
    if (!minhas.length) {
      linhas.push({ vencimento: dataSP(v.criado_em), venda: v, parcela: "Sem parcelas", aberto: saldo });
      continue;
    }
    const emAberto = parcelasEmAberto(minhas, (v.valor_pago_centavos as number) ?? 0);
    for (const p of emAberto) linhas.push({ vencimento: p.vencimento, venda: v, parcela: `${p.numero}/${minhas.length}`, aberto: p.aberto });
    const diferenca = saldo - emAberto.reduce((t, p) => t + p.aberto, 0);
    if (diferenca > 0) linhas.push({ vencimento: dataSP(v.criado_em), venda: v, parcela: "Diferença", aberto: diferenca });
  }
  const lista = linhas.filter((a) => a.vencimento <= fim).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const atrasadas = lista.filter((a) => a.vencimento < hoje);
  const total = lista.reduce((t, a) => t + a.aberto, 0);
  const totalAtrasado = atrasadas.reduce((t, a) => t + a.aberto, 0);

  // Quem mais deve (para cobrar primeiro).
  const porCliente = new Map<string, { valor: number; atrasado: number; telefone: string }>();
  for (const a of lista) {
    const nome = a.venda.cliente_nome ?? "Consumidor";
    const c = porCliente.get(nome) ?? { valor: 0, atrasado: 0, telefone: a.venda.cliente_telefone ?? "" };
    c.valor += a.aberto;
    if (a.vencimento < hoje) c.atrasado += a.aberto;
    porCliente.set(nome, c);
  }

  return {
    resumo: [
      { rotulo: "Em aberto até a data", valor: formatarCentavos(total) },
      { rotulo: "Atrasado", valor: formatarCentavos(totalAtrasado) },
      { rotulo: "Parcelas atrasadas", valor: String(atrasadas.length) },
      { rotulo: "Clientes devendo", valor: String(porCliente.size) },
    ],
    secoes: [
      {
        colunas: [
          { rotulo: "Vencimento", tipo: "data" },
          { rotulo: "Venda", tipo: "texto" },
          { rotulo: "Cliente", tipo: "texto" },
          { rotulo: "Parcela", tipo: "texto" },
          { rotulo: "Situação", tipo: "texto" },
          { rotulo: "Em aberto", tipo: "dinheiro" },
        ],
        linhas: lista.map((a) => {
          const dias = diasEntre(a.vencimento, hoje);
          return [a.vencimento, a.venda.numero, a.venda.cliente_nome ?? "Consumidor", a.parcela, dias > 0 ? `Atrasada há ${dias} ${dias === 1 ? "dia" : "dias"}` : dias === 0 ? "Vence hoje" : "A vencer", a.aberto];
        }),
        links: lista.map((a) => `/vendas/${a.venda.id}`),
        total: ["Total", `${lista.length} parcelas`, null, null, null, total],
        vazio: "Nada a receber até a data.",
      },
      {
        titulo: "Por cliente",
        colunas: [
          { rotulo: "Cliente", tipo: "texto" },
          { rotulo: "Telefone", tipo: "texto" },
          { rotulo: "Atrasado", tipo: "dinheiro" },
          { rotulo: "Em aberto", tipo: "dinheiro" },
        ],
        linhas: [...porCliente.entries()].sort((a, b) => b[1].atrasado - a[1].atrasado || b[1].valor - a[1].valor).map(([nome, c]) => [nome, c.telefone, c.atrasado || null, c.valor]),
        vazio: "Ninguém devendo.",
      },
    ],
    nota: "As parcelas atrasadas de antes do período também aparecem: o relatório mostra tudo o que está em aberto até a data final.",
  };
}

async function margem({ supabase, empresaId, inicio, fim }: Contexto): Promise<Conteudo> {
  const { data, error } = await supabase.rpc("margem_vendas", { p_empresa: empresaId, p_inicio: inicio, p_fim: fim });
  if (error) throw error;
  const lista = (data ?? []) as Linha[];
  const receita = soma(lista, "receita_centavos");
  const custo = soma(lista, "custo_centavos");
  const semCusto = lista.filter((l) => Number(l.receita_centavos) > 0 && Number(l.custo_centavos) === 0).length;
  return {
    resumo: [
      { rotulo: "Vendido (sem frete e desconto)", valor: formatarCentavos(receita) },
      { rotulo: "Custo dos produtos", valor: formatarCentavos(custo) },
      { rotulo: "Lucro bruto", valor: formatarCentavos(receita - custo) },
      { rotulo: "Margem média", valor: pct(percentual(receita - custo, receita)) },
    ],
    secoes: [
      {
        colunas: [
          { rotulo: "Código", tipo: "texto" },
          { rotulo: "Produto", tipo: "texto" },
          { rotulo: "Quantidade", tipo: "numero" },
          { rotulo: "Vendido", tipo: "dinheiro" },
          { rotulo: "Custo", tipo: "dinheiro" },
          { rotulo: "Lucro", tipo: "dinheiro" },
          { rotulo: "Margem", tipo: "pct" },
        ],
        linhas: lista.map((l) => {
          const r = Number(l.receita_centavos);
          const c = Number(l.custo_centavos);
          return [l.codigo ?? "", l.descricao, Number(l.quantidade), r, c, r - c, percentual(r - c, r)];
        }),
        links: lista.map((l) => (l.produto_id ? `/produtos/${l.produto_id}` : null)),
        total: ["Total", `${lista.length} produtos`, soma(lista, "quantidade"), receita, custo, receita - custo, percentual(receita - custo, receita)],
        vazio: "Nenhuma venda no período.",
      },
    ],
    nota: `Custo gravado no momento de cada venda. Brindes entram com valor zero e custo real.${semCusto ? ` ${semCusto} produto(s) estão sem custo cadastrado: a margem deles aparece como 100%.` : ""}`,
  };
}

async function estoque({ supabase, empresaId, inicio, fim, verCusto }: Contexto): Promise<Conteudo> {
  const [{ data: giro, error }, { data: emp }, produtos, custos] = await Promise.all([
    supabase.rpc("giro_produtos", { p_empresa: empresaId, p_inicio: inicio, p_fim: fim }),
    supabase.from("empresa").select("dias_produto_parado").eq("id", empresaId).maybeSingle(),
    todas((de, ate) => supabase.from("produto").select("id, codigo, nome, categoria, estoque, estoque_minimo, preco_centavos, criado_em").eq("empresa_id", empresaId).eq("ativo", true).is("arquivado_em", null).order("nome").range(de, ate)),
    verCusto ? todas((de, ate) => supabase.from("produto_custo").select("produto_id, custo_centavos").eq("empresa_id", empresaId).range(de, ate)) : Promise.resolve([] as Linha[]),
  ]);
  if (error) throw error;
  const custo = new Map(custos.map((c) => [c.produto_id as string, Number(c.custo_centavos) || 0]));
  const vendido = new Map(((giro ?? []) as Linha[]).map((g) => [g.produto_id as string, g]));
  const hoje = hojeSP();
  const diasParado = emp?.dias_produto_parado ?? 60;

  const comSaldo = produtos.filter((p) => p.estoque > 0);
  const valorPreco = comSaldo.reduce((t, p) => t + p.estoque * p.preco_centavos, 0);
  const valorCusto = comSaldo.reduce((t, p) => t + p.estoque * (custo.get(p.id) ?? 0), 0);
  const repor = produtos.filter((p) => p.estoque <= p.estoque_minimo);
  const parados = comSaldo
    .map((p) => {
      const ultima = vendido.get(p.id)?.ultima_venda as string | null;
      const desde = ultima ? dataSP(ultima) : dataSP(p.criado_em);
      return { p, ultima: ultima ? dataSP(ultima) : null, dias: diasEntre(desde, hoje) };
    })
    .filter((x) => x.dias >= diasParado)
    .sort((a, b) => b.dias - a.dias);
  const situacao = (p: Linha) => (p.estoque <= 0 ? "Sem estoque" : p.estoque <= p.estoque_minimo ? "Repor" : "OK");

  const colunasPosicao = [
    { rotulo: "Código", tipo: "texto" },
    { rotulo: "Produto", tipo: "texto" },
    { rotulo: "Categoria", tipo: "texto" },
    { rotulo: "Estoque", tipo: "numero" },
    { rotulo: "Mínimo", tipo: "numero" },
    { rotulo: "Vendidos no período", tipo: "numero" },
    { rotulo: "Situação", tipo: "texto" },
    { rotulo: "Valor a preço de venda", tipo: "dinheiro" },
    ...(verCusto ? [{ rotulo: "Valor a custo", tipo: "dinheiro" as const }] : []),
  ] as Relatorio["secoes"][number]["colunas"];

  return {
    resumo: [
      { rotulo: "Peças em estoque", valor: comSaldo.reduce((t, p) => t + p.estoque, 0).toLocaleString("pt-BR") },
      { rotulo: "Valor a preço de venda", valor: formatarCentavos(valorPreco) },
      verCusto ? { rotulo: "Valor a custo", valor: formatarCentavos(valorCusto) } : { rotulo: "Produtos ativos", valor: String(produtos.length) },
      { rotulo: "Para repor", valor: String(repor.length) },
    ],
    secoes: [
      {
        titulo: "Posição do estoque",
        colunas: colunasPosicao,
        linhas: produtos.map((p) => [
          p.codigo,
          p.nome,
          p.categoria ?? "",
          p.estoque,
          p.estoque_minimo,
          Number(vendido.get(p.id)?.quantidade ?? 0),
          situacao(p),
          Math.max(0, p.estoque) * p.preco_centavos,
          ...(verCusto ? [Math.max(0, p.estoque) * (custo.get(p.id) ?? 0)] : []),
        ]),
        links: produtos.map((p) => `/produtos/${p.id}`),
        total: ["Total", `${produtos.length} produtos`, null, comSaldo.reduce((t, p) => t + p.estoque, 0), null, produtos.reduce((t, p) => t + Number(vendido.get(p.id)?.quantidade ?? 0), 0), null, valorPreco, ...(verCusto ? [valorCusto] : [])],
        vazio: "Nenhum produto cadastrado.",
      },
      {
        titulo: `Sem venda há ${diasParado} dias ou mais`,
        colunas: [
          { rotulo: "Código", tipo: "texto" },
          { rotulo: "Produto", tipo: "texto" },
          { rotulo: "Estoque", tipo: "numero" },
          { rotulo: "Última venda", tipo: "data" },
          { rotulo: "Dias parado", tipo: "numero" },
          { rotulo: "Valor parado", tipo: "dinheiro" },
        ],
        linhas: parados.map((x) => [x.p.codigo, x.p.nome, x.p.estoque, x.ultima, x.dias, x.p.estoque * x.p.preco_centavos]),
        links: parados.map((x) => `/produtos/${x.p.id}`),
        vazio: "Nenhum produto parado. Ótimo giro!",
      },
    ],
    nota: `“Vendidos no período” considera o período escolhido; “sem venda” usa o prazo das configurações da empresa (${diasParado} dias).`,
  };
}

async function orcamentos({ supabase, empresaId, inicio, fim }: Contexto): Promise<Conteudo> {
  const lista = await todas((de, ate) =>
    supabase
      .from("orcamento")
      .select("id, numero, status, atual, enviado_em, aprovado_em, criado_em, motivo_recusa, valor_total_centavos")
      .eq("empresa_id", empresaId)
      .is("arquivado_em", null)
      .lte("criado_em", fimTs(fim))
      .order("criado_em")
      .range(de, ate),
  );
  // A mesma regra do painel: cada número conta uma vez, pela data de envio.
  const porNumero = new Map<string, { mes: string; enviado: boolean; aprovado: boolean; recusado: boolean; motivo: string | null; valorAprovado: number; valorEnviado: number }>();
  for (const o of lista) {
    const data = dataSP(o.enviado_em ?? o.aprovado_em ?? o.criado_em);
    if (data < inicio || data > fim) continue;
    const enviado = Boolean(o.enviado_em) || ["enviado", "aprovado", "recusado"].includes(o.status);
    const g = porNumero.get(o.numero) ?? { mes: data.slice(0, 7), enviado: false, aprovado: false, recusado: false, motivo: null, valorAprovado: 0, valorEnviado: 0 };
    g.enviado ||= enviado;
    if (o.status === "aprovado") {
      g.aprovado = true;
      g.valorAprovado = Math.max(g.valorAprovado, o.valor_total_centavos ?? 0);
    }
    if (o.atual) {
      g.recusado = o.status === "recusado";
      g.motivo = o.motivo_recusa ?? null;
      g.valorEnviado = o.valor_total_centavos ?? 0;
    }
    porNumero.set(o.numero, g);
  }
  const enviados = [...porNumero.values()].filter((g) => g.enviado);
  const aprovados = enviados.filter((g) => g.aprovado);
  const linha = (rotulo: string, grupo: typeof enviados): Celula[] => {
    const a = grupo.filter((g) => g.aprovado);
    const r = grupo.filter((g) => !g.aprovado && g.recusado);
    return [rotulo, grupo.length, a.length, r.length, grupo.length - a.length - r.length, percentual(a.length, grupo.length), a.reduce((t, g) => t + g.valorAprovado, 0)];
  };
  const motivos = new Map<string, { qtd: number; valor: number }>();
  for (const g of enviados.filter((x) => !x.aprovado && x.recusado)) {
    const m = (g.motivo ?? "Sem motivo informado").trim();
    const a = motivos.get(m) ?? { qtd: 0, valor: 0 };
    motivos.set(m, { qtd: a.qtd + 1, valor: a.valor + g.valorEnviado });
  }
  const totalAprovado = aprovados.reduce((t, g) => t + g.valorAprovado, 0);
  return {
    resumo: [
      { rotulo: "Orçamentos enviados", valor: String(enviados.length) },
      { rotulo: "Aprovados", valor: String(aprovados.length) },
      { rotulo: "Conversão", valor: pct(percentual(aprovados.length, enviados.length)) },
      { rotulo: "Valor aprovado", valor: formatarCentavos(totalAprovado) },
    ],
    secoes: [
      {
        titulo: "Por mês",
        colunas: [
          { rotulo: "Mês", tipo: "texto" },
          { rotulo: "Enviados", tipo: "numero" },
          { rotulo: "Aprovados", tipo: "numero" },
          { rotulo: "Recusados", tipo: "numero" },
          { rotulo: "Em aberto", tipo: "numero" },
          { rotulo: "Conversão", tipo: "pct" },
          { rotulo: "Valor aprovado", tipo: "dinheiro" },
        ],
        linhas: mesesEntre(inicio, fim).map((m) => linha(nomeMes(`${m}-01`), enviados.filter((g) => g.mes === m))),
        total: linha("Total", enviados),
        vazio: "Nenhum orçamento enviado no período.",
      },
      {
        titulo: "Motivos de recusa",
        colunas: [
          { rotulo: "Motivo", tipo: "texto" },
          { rotulo: "Orçamentos", tipo: "numero" },
          { rotulo: "Valor perdido", tipo: "dinheiro" },
        ],
        linhas: [...motivos.entries()].sort((a, b) => b[1].qtd - a[1].qtd).map(([m, x]) => [m, x.qtd, x.valor]),
        vazio: "Nenhuma recusa no período.",
      },
    ],
    nota: "Cada orçamento conta uma vez, mesmo com várias revisões, pelo mês em que foi enviado.",
  };
}

async function fluxo({ supabase, empresaId, inicio, fim }: Contexto): Promise<Conteudo> {
  const lancamentos = await todas((de, ate) =>
    supabase
      .from("lancamento_caixa")
      .select("id, data, tipo, valor_centavos, categoria:categoria_id(nome)")
      .eq("empresa_id", empresaId)
      .is("arquivado_em", null)
      .gte("data", inicio)
      .lte("data", fim)
      .order("data")
      .range(de, ate),
  );
  const entradas = soma(lancamentos.filter((l) => l.tipo === "receita"), "valor_centavos");
  const saidas = soma(lancamentos.filter((l) => l.tipo === "despesa"), "valor_centavos");
  const meses = mesesEntre(inicio, fim).map((m) => {
    const doMes = lancamentos.filter((l) => String(l.data).startsWith(m));
    const e = soma(doMes.filter((l) => l.tipo === "receita"), "valor_centavos");
    const s = soma(doMes.filter((l) => l.tipo === "despesa"), "valor_centavos");
    return [nomeMes(`${m}-01`), e, s, e - s] as Celula[];
  });
  const porCategoria = new Map<string, { qtd: number; valor: number }>();
  for (const l of lancamentos.filter((x) => x.tipo === "despesa")) {
    const nome = um(l.categoria as { nome: string } | null)?.nome ?? "Sem categoria";
    const atual = porCategoria.get(nome) ?? { qtd: 0, valor: 0 };
    porCategoria.set(nome, { qtd: atual.qtd + 1, valor: atual.valor + l.valor_centavos });
  }
  const categorias = [...porCategoria.entries()].sort((a, b) => b[1].valor - a[1].valor);
  return {
    resumo: [
      { rotulo: "Entradas", valor: formatarCentavos(entradas) },
      { rotulo: "Saídas", valor: formatarCentavos(saidas) },
      { rotulo: "Resultado", valor: formatarCentavos(entradas - saidas) },
      { rotulo: "Lançamentos", valor: String(lancamentos.length) },
    ],
    secoes: [
      {
        titulo: "Mês a mês",
        colunas: [
          { rotulo: "Mês", tipo: "texto" },
          { rotulo: "Entradas", tipo: "dinheiro" },
          { rotulo: "Saídas", tipo: "dinheiro" },
          { rotulo: "Resultado", tipo: "dinheiro" },
        ],
        linhas: meses,
        total: ["Total", entradas, saidas, entradas - saidas],
        vazio: "Nenhum lançamento no período.",
      },
      {
        titulo: "Despesas por categoria",
        colunas: [
          { rotulo: "Categoria", tipo: "texto" },
          { rotulo: "Lançamentos", tipo: "numero" },
          { rotulo: "Valor", tipo: "dinheiro" },
          { rotulo: "Das despesas", tipo: "pct" },
        ],
        linhas: categorias.map(([nome, c]) => [nome, c.qtd, c.valor, percentual(c.valor, saidas)]),
        total: ["Total", categorias.reduce((t, [, c]) => t + c.qtd, 0), saidas, saidas ? 100 : null],
        vazio: "Nenhuma despesa no período.",
      },
    ],
    nota: "Pagamentos no cartão de crédito entram no caixa na data em que o dinheiro cai, parcela a parcela.",
  };
}

const GERADORES: Record<IdRelatorio, (c: Contexto) => Promise<Conteudo>> = {
  vendas,
  pagamentos,
  receber,
  fluxo,
  margem,
  estoque,
  orcamentos,
};

export async function gerarRelatorio(id: IdRelatorio, empresaId: string, inicio: string, fim: string, opcoes: { filtros?: FiltrosRelatorio; verCusto?: boolean } = {}): Promise<Relatorio> {
  const supabase = await supabaseServidor();
  const conteudo = await GERADORES[id]({ supabase, empresaId, inicio, fim, filtros: opcoes.filtros ?? {}, verCusto: Boolean(opcoes.verCusto) });
  const info = RELATORIOS.find((r) => r.id === id)!;
  return { id, titulo: info.nome, periodo: id === "receber" ? `em aberto até ${dataCurta(fim)}` : `${dataCurta(inicio)} a ${dataCurta(fim)}`, ...conteudo };
}

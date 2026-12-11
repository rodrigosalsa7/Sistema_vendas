import { dataCurta } from "./dominio";
import { formatarCentavos } from "./formatacao";

/** Peças comuns aos relatórios: a tela, o PDF e o Excel leem a mesma estrutura. */
export type TipoColuna = "texto" | "dinheiro" | "numero" | "pct" | "data";
export type Celula = string | number | null;

export interface Coluna {
  rotulo: string;
  tipo: TipoColuna;
}

export interface Secao {
  titulo?: string;
  colunas: Coluna[];
  linhas: Celula[][];
  /** Link de cada linha na tela (ex.: a venda). */
  links?: (string | null)[];
  total?: Celula[];
  vazio: string;
}

export interface Relatorio {
  id: string;
  titulo: string;
  periodo: string;
  resumo: { rotulo: string; valor: string }[];
  secoes: Secao[];
  nota?: string;
}

export const RELATORIOS = [
  { id: "vendas", nome: "Vendas por período", descricao: "Cada venda com cliente, vendedor, forma de pagamento, valor e situação." },
  { id: "pagamentos", nome: "Pagamentos recebidos", descricao: "O que entrou, por forma de pagamento, com taxa e valor líquido do cartão." },
  { id: "receber", nome: "Contas a receber", descricao: "Parcelas do crediário e saldos em aberto, com as atrasadas em destaque." },
  { id: "fluxo", nome: "Fluxo de caixa", descricao: "Entradas e saídas mês a mês e as despesas por categoria." },
  { id: "margem", nome: "Margem por produto", descricao: "Quanto cada produto vendeu, quanto custou e quanto sobrou." },
  { id: "estoque", nome: "Estoque e giro", descricao: "Posição do estoque, valor parado nas prateleiras, mais vendidos e produtos sem saída." },
  { id: "orcamentos", nome: "Conversão de orçamentos", descricao: "Orçamentos enviados × aprovados por mês e os motivos de recusa." },
] as const;

/** Filtros extras do relatório de vendas. */
export interface FiltrosRelatorio {
  vendedor?: string;
  forma?: string;
}

export type IdRelatorio = (typeof RELATORIOS)[number]["id"];

export function relatorioValido(id: string): id is IdRelatorio {
  return RELATORIOS.some((r) => r.id === id);
}

export function formatarCelula(valor: Celula, tipo: TipoColuna): string {
  if (valor === null || valor === "") return "—";
  switch (tipo) {
    case "dinheiro":
      return formatarCentavos(Number(valor));
    case "pct":
      return `${Number(valor).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
    case "numero":
      return Number(valor).toLocaleString("pt-BR", { maximumFractionDigits: 3 });
    case "data":
      return dataCurta(String(valor));
    default:
      return String(valor);
  }
}

/** Percentual com 1 casa; null quando não há base. */
export function percentual(parte: number, todo: number) {
  return todo > 0 ? Math.round((parte * 1000) / todo) / 10 : null;
}

/**
 * Quanto de cada parcela ainda está em aberto: o que foi pago quita as
 * parcelas na ordem do vencimento (a mesma regra da tela da venda).
 */
export function parcelasEmAberto<T extends { vencimento: string; valor_centavos: number }>(parcelas: T[], pago: number) {
  let restante = pago;
  return [...parcelas]
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento))
    .map((p) => {
      const coberto = Math.min(p.valor_centavos, Math.max(0, restante));
      restante -= coberto;
      return { ...p, aberto: p.valor_centavos - coberto };
    })
    .filter((p) => p.aberto > 0);
}

/** Dias entre duas datas AAAA-MM-DD (b − a). */
export function diasEntre(a: string, b: string) {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const valida = (d: string | undefined): d is string => {
  if (!d || !ISO.test(d)) return false;
  const t = new Date(`${d}T12:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d;
};
const ultimoDia = (mes: string) => {
  const [a, m] = mes.split("-").map(Number);
  return new Date(Date.UTC(a, m, 0, 12)).toISOString().slice(0, 10);
};
const mesDeslocado = (mes: string, n: number) => {
  const [a, m] = mes.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1 + n, 1, 12)).toISOString().slice(0, 10);
};

/** Atalhos de período usados na tela dos relatórios. */
export function atalhosPeriodo(hoje: string) {
  const mes = `${hoje.slice(0, 8)}01`;
  const ano = hoje.slice(0, 4);
  return [
    { id: "mes", rotulo: "Este mês", inicio: mes, fim: ultimoDia(mes) },
    { id: "anterior", rotulo: "Mês passado", inicio: mesDeslocado(mes, -1), fim: ultimoDia(mesDeslocado(mes, -1)) },
    { id: "trimestre", rotulo: "3 meses", inicio: mesDeslocado(mes, -2), fim: ultimoDia(mes) },
    { id: "ano", rotulo: ano, inicio: `${ano}-01-01`, fim: `${ano}-12-31` },
    { id: "ano-anterior", rotulo: String(Number(ano) - 1), inicio: `${Number(ano) - 1}-01-01`, fim: `${Number(ano) - 1}-12-31` },
  ];
}

/** Lê o período da URL; sem datas válidas, vale o mês atual. Datas invertidas são trocadas. */
export function lerPeriodo(p: { inicio?: string; fim?: string }, hoje: string) {
  const [mes] = atalhosPeriodo(hoje);
  let inicio = valida(p.inicio) ? p.inicio : mes.inicio;
  let fim = valida(p.fim) ? p.fim : valida(p.inicio) ? ultimoDia(p.inicio) : mes.fim;
  if (inicio > fim) [inicio, fim] = [fim, inicio];
  return { inicio, fim };
}

/**
 * Cálculos de venda e orçamento. Espelham exatamente o banco (calcular_orcamento e criar_venda_interna),
 * usando só inteiros: dinheiro em centavos, porcentagens em centésimos.
 */

/** Divisão inteira com arredondamento "meio para cima" (igual ao round() do PostgreSQL para positivos). */
export function dividirArredondando(numerador: number, denominador: number) {
  if (denominador === 0) return 0;
  const sinal = Math.sign(numerador) * Math.sign(denominador);
  const n = Math.abs(numerador);
  const d = Math.abs(denominador);
  return sinal * Math.floor((2 * n + d) / (2 * d));
}

/** 40,25% → 4025 centésimos. */
export const paraCentesimos = (pct: number) => Math.round(pct * 100);

export interface ItemVenda {
  quantidade: number;
  precoUnitarioCentavos: number;
  brinde?: boolean;
}

export interface EntradaVenda {
  itens: ItemVenda[];
  descontoTipo?: "reais" | "pct";
  descontoCentavos?: number;
  descontoPct?: number;
  freteCentavos?: number;
  freteCortesia?: boolean;
}

export interface ResultadoVenda {
  quantidade: number;
  subtotal: number;
  desconto: number;
  frete: number;
  total: number;
}

/** Brinde não entra no subtotal; desconto limitado ao subtotal; frete cortesia não é cobrado. */
export function calcularVenda(e: EntradaVenda): ResultadoVenda {
  const quantidade = e.itens.reduce((t, i) => t + Math.max(0, Math.floor(i.quantidade)), 0);
  const subtotal = e.itens.reduce((t, i) => t + (i.brinde ? 0 : Math.max(0, Math.floor(i.quantidade)) * Math.max(0, i.precoUnitarioCentavos)), 0);
  let desconto = e.descontoTipo === "pct" ? dividirArredondando(subtotal * paraCentesimos(e.descontoPct ?? 0), 10000) : (e.descontoCentavos ?? 0);
  desconto = Math.min(Math.max(desconto, 0), subtotal);
  const frete = e.freteCortesia ? 0 : Math.max(0, e.freteCentavos ?? 0);
  return { quantidade, subtotal, desconto, frete, total: subtotal - desconto + frete };
}

/** Troco do pagamento em dinheiro. */
export function troco(totalCentavos: number, recebidoCentavos: number | null) {
  if (recebidoCentavos === null) return 0;
  return Math.max(0, recebidoCentavos - totalCentavos);
}

// ---------------------------------------------------------------------------
// Saldo e status financeiro da venda
// ---------------------------------------------------------------------------
export type StatusFinanceiro = "aguardando" | "parcial" | "quitado" | "atraso";

export interface PagamentoSaldo {
  valorCentavos: number;
  estornado: boolean;
}

export interface ParcelaPrevista {
  vencimento: string; // AAAA-MM-DD
  valorCentavos: number;
}

export function totalPago(pagamentos: PagamentoSaldo[]) {
  return pagamentos.filter((p) => !p.estornado).reduce((t, p) => t + p.valorCentavos, 0);
}

/**
 * Saldo = total da venda − pagamentos não estornados.
 * Em atraso: o que já deveria ter sido pago pelas parcelas vencidas passa do que foi pago.
 */
export function statusFinanceiro(entrada: {
  valorTotalCentavos: number;
  pagamentos: PagamentoSaldo[];
  parcelas?: ParcelaPrevista[];
  quitadoManual?: boolean;
  hoje: string; // AAAA-MM-DD
}): { pago: number; saldo: number; status: StatusFinanceiro } {
  const pago = totalPago(entrada.pagamentos);
  const saldo = entrada.valorTotalCentavos - pago;
  if (entrada.quitadoManual || saldo <= 0) return { pago, saldo, status: "quitado" };
  const devidoAteHoje = (entrada.parcelas ?? []).filter((p) => p.vencimento < entrada.hoje).reduce((t, p) => t + p.valorCentavos, 0);
  if (devidoAteHoje > pago) return { pago, saldo, status: "atraso" };
  return { pago, saldo, status: pago === 0 ? "aguardando" : "parcial" };
}

/** Divide um valor em N parcelas iguais; a última leva a diferença dos centavos. */
export function dividirEmParcelas(totalCentavos: number, parcelas: number) {
  const n = Math.max(1, Math.floor(parcelas));
  const base = Math.floor(totalCentavos / n);
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? totalCentavos - base * (n - 1) : base));
}

/** Valor líquido do cartão depois da taxa da maquininha (em %). */
export function valorLiquido(valorCentavos: number, taxaPct: number) {
  return valorCentavos - dividirArredondando(valorCentavos * paraCentesimos(taxaPct), 10000);
}

// ---------------------------------------------------------------------------
// Valor por extenso (recibos)
// ---------------------------------------------------------------------------
const UNIDADES = ["", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
const DEZENAS = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const CENTENAS = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];

function ate999(n: number): string {
  if (n === 0) return "";
  if (n === 100) return "cem";
  const c = Math.floor(n / 100);
  const resto = n % 100;
  const partes: string[] = [];
  if (c) partes.push(CENTENAS[c]);
  if (resto) {
    if (resto < 20) partes.push(UNIDADES[resto]);
    else {
      const d = Math.floor(resto / 10);
      const u = resto % 10;
      partes.push(u ? `${DEZENAS[d]} e ${UNIDADES[u]}` : DEZENAS[d]);
    }
  }
  return partes.join(" e ");
}

function inteiroPorExtenso(n: number): string {
  if (n === 0) return "zero";
  const grupos: { valor: number; singular: string; plural: string }[] = [
    { valor: Math.floor(n / 1_000_000_000) % 1000, singular: "bilhão", plural: "bilhões" },
    { valor: Math.floor(n / 1_000_000) % 1000, singular: "milhão", plural: "milhões" },
    { valor: Math.floor(n / 1000) % 1000, singular: "mil", plural: "mil" },
    { valor: n % 1000, singular: "", plural: "" },
  ];
  const partes: { texto: string; valor: number }[] = [];
  for (const g of grupos) {
    if (!g.valor) continue;
    if (g.singular === "mil") partes.push({ texto: g.valor === 1 ? "mil" : `${ate999(g.valor)} mil`, valor: g.valor });
    else if (g.singular) partes.push({ texto: `${ate999(g.valor)} ${g.valor === 1 ? g.singular : g.plural}`, valor: g.valor });
    else partes.push({ texto: ate999(g.valor), valor: g.valor });
  }
  // "e" antes do último grupo quando ele é menor que 100 ou centena redonda (ex.: mil e duzentos).
  return partes
    .map((p, i) => {
      if (i === 0) return p.texto;
      const ultimo = i === partes.length - 1;
      const usaE = ultimo && (p.valor < 100 || p.valor % 100 === 0);
      return `${usaE ? " e " : " "}${p.texto}`;
    })
    .join("");
}

export function valorPorExtenso(centavos: number) {
  const reais = Math.floor(Math.abs(centavos) / 100);
  const cents = Math.abs(centavos) % 100;
  const partes: string[] = [];
  if (reais > 0) {
    const texto = inteiroPorExtenso(reais);
    const de = reais % 1_000_000 === 0 ? " de" : "";
    partes.push(`${texto}${de} ${reais === 1 ? "real" : "reais"}`);
  }
  if (cents > 0) partes.push(`${inteiroPorExtenso(cents)} ${cents === 1 ? "centavo" : "centavos"}`);
  if (partes.length === 0) return "zero real";
  return partes.join(" e ");
}

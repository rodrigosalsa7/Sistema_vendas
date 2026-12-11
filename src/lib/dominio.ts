/** Nomes, cores e regras do negócio usados em várias telas. */
import type { Perfil } from "@/lib/tipos";

export type StatusOrcamento = "rascunho" | "enviado" | "aprovado" | "recusado" | "vencido";
export const NOME_STATUS_ORCAMENTO: Record<StatusOrcamento, string> = {
  rascunho: "Rascunho",
  enviado: "Enviado",
  aprovado: "Aprovado",
  recusado: "Recusado",
  vencido: "Vencido",
};

/** Enviado com a validade passada aparece como Vencido. */
export function statusEfetivoOrcamento(status: string, validade: string | null, hoje: string): StatusOrcamento {
  if (status === "enviado" && validade && validade < hoje) return "vencido";
  return status as StatusOrcamento;
}

export type StatusFinanceiroExibido = "aguardando" | "parcial" | "quitado" | "atraso" | "cancelada";
export const NOME_STATUS_FINANCEIRO: Record<StatusFinanceiroExibido, string> = {
  aguardando: "A receber",
  parcial: "Pago em parte",
  quitado: "Quitada",
  atraso: "Em atraso",
  cancelada: "Cancelada",
};

export function statusFinanceiroExibido(v: { status: string; status_financeiro: string; em_atraso?: boolean | null }): StatusFinanceiroExibido {
  if (v.status === "cancelada") return "cancelada";
  if (v.em_atraso) return "atraso";
  return v.status_financeiro as StatusFinanceiroExibido;
}

/** Formas de quem paga na hora. */
export const FORMAS_PAGAMENTO = {
  pix: "Pix",
  dinheiro: "Dinheiro",
  debito: "Débito",
  credito: "Crédito",
  transferencia: "Transferência",
} as const;
export type FormaPagamento = keyof typeof FORMAS_PAGAMENTO;

/** Formas de venda: as de pagamento + a prazo (crediário, parcelas combinadas com o cliente). */
export const FORMAS_VENDA = { ...FORMAS_PAGAMENTO, a_prazo: "A prazo" } as const;
export type FormaVenda = keyof typeof FORMAS_VENDA;
export const FORMAS_CAIXA = { ...FORMAS_PAGAMENTO, boleto: "Boleto" } as const;

export const NOME_MOVIMENTO: Record<string, string> = {
  inicial: "Estoque inicial",
  entrada: "Entrada",
  ajuste: "Ajuste",
  venda: "Venda",
  brinde: "Brinde",
  cancelamento: "Devolução (venda cancelada)",
};

// ---------------------------------------------------------------------------
// Permissões por perfil (as mesmas regras estão no banco, via RLS)
// ---------------------------------------------------------------------------
type QuemE = { perfil: Perfil | null; superAdmin?: boolean };
export const perfilAtende = (perfil: Perfil | null, perfis: Perfil[]) => perfil !== null && perfis.includes(perfil);
const eh = (q: QuemE, ...perfis: Perfil[]) => Boolean(q.superAdmin) || perfilAtende(q.perfil, perfis);

export const pode = {
  verCusto: (q: QuemE) => eh(q, "administrador", "gerente", "financeiro", "estoque"),
  verValores: (q: QuemE) => eh(q, "administrador", "gerente", "vendedor", "financeiro"),
  editarProdutos: (q: QuemE) => eh(q, "administrador", "gerente", "estoque"),
  movimentarEstoque: (q: QuemE) => eh(q, "administrador", "gerente", "estoque"),
  verClientes: (q: QuemE) => eh(q, "administrador", "gerente", "vendedor", "financeiro"),
  editarClientes: (q: QuemE) => eh(q, "administrador", "gerente", "vendedor"),
  vender: (q: QuemE) => eh(q, "administrador", "gerente", "vendedor"),
  montarOrcamento: (q: QuemE) => eh(q, "administrador", "gerente", "vendedor"),
  receber: (q: QuemE) => eh(q, "administrador", "gerente", "vendedor", "financeiro"),
  estornar: (q: QuemE) => eh(q, "administrador", "gerente", "financeiro"),
  cancelarVenda: (q: QuemE) => eh(q, "administrador", "gerente"),
  quitarVenda: (q: QuemE) => eh(q, "administrador", "gerente"),
  mexerNoCaixa: (q: QuemE) => eh(q, "administrador", "gerente", "financeiro"),
  verRelatorios: (q: QuemE) => eh(q, "administrador", "gerente", "financeiro"),
  editarCatalogos: (q: QuemE) => eh(q, "administrador", "gerente", "vendedor", "estoque"),
  administrar: (q: QuemE) => eh(q, "administrador"),
};

// ---------------------------------------------------------------------------
// Contato: WhatsApp, ligação e e-mail (abrem os apps do próprio aparelho)
// ---------------------------------------------------------------------------
export function linkWhatsApp(telefone: string | null | undefined, texto?: string) {
  const d = (telefone ?? "").replace(/\D/g, "");
  if (d.length < 10) return null;
  const numero = d.startsWith("55") && d.length > 11 ? d : `55${d}`;
  return `https://wa.me/${numero}${texto ? `?text=${encodeURIComponent(texto)}` : ""}`;
}

export function linkLigacao(telefone: string | null | undefined) {
  const d = (telefone ?? "").replace(/\D/g, "");
  if (d.length < 8) return null;
  return `tel:+${d.startsWith("55") && d.length > 11 ? d : `55${d}`}`;
}

/** O e-mail sai da conta de quem está usando o aparelho (Gmail, Outlook, Mail…). */
export function linkEmail(email: string | null | undefined, assunto?: string, corpo?: string) {
  if (!email || !email.includes("@")) return null;
  const params = [assunto && `subject=${encodeURIComponent(assunto)}`, corpo && `body=${encodeURIComponent(corpo)}`].filter(Boolean).join("&");
  return `mailto:${email}${params ? `?${params}` : ""}`;
}

export function enderecoEmLinha(e: { logradouro?: string | null; numero?: string | null; complemento?: string | null; bairro?: string | null; cidade?: string | null; uf?: string | null }) {
  const rua = [e.logradouro, e.numero].filter(Boolean).join(", ");
  return [rua, e.complemento, e.bairro, [e.cidade, e.uf].filter(Boolean).join("/")].filter(Boolean).join(" · ");
}

export function linkMapa(endereco: string) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(endereco)}`;
}

// ---------------------------------------------------------------------------
// Datas (sempre no fuso de São Paulo, como AAAA-MM-DD)
// ---------------------------------------------------------------------------
export function hojeSP(data = new Date()) {
  return data.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

export function somarDias(data: string, dias: number) {
  const d = new Date(`${data}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

export function somarMeses(data: string, meses: number) {
  const [a, m, d] = data.split("-").map(Number);
  const alvo = new Date(Date.UTC(a, m - 1 + meses, 1, 12));
  const ultimoDia = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0, 12)).getUTCDate();
  alvo.setUTCDate(Math.min(d, ultimoDia));
  return alvo.toISOString().slice(0, 10);
}

/** Data AAAA-MM-DD → dd/mm/aaaa, sem passar por fuso. */
export function dataCurta(data: string | null | undefined) {
  if (!data) return "";
  const [a, m, d] = data.slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
}

/** Data/hora do banco (timestamptz) → AAAA-MM-DD em São Paulo. */
export function diaSP(instante: string | null | undefined) {
  return instante ? hojeSP(new Date(instante)) : "";
}

export function primeiroDoMes(data: string) {
  return `${data.slice(0, 8)}01`;
}

export function ultimoDoMes(data: string) {
  const [a, m] = data.split("-").map(Number);
  return new Date(Date.UTC(a, m, 0, 12)).toISOString().slice(0, 10);
}

export const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export function nomeMes(data: string) {
  const [a, m] = data.split("-").map(Number);
  return `${MESES[m - 1]} de ${a}`;
}

/** "ORC-2026-0007" + revisão 2 → "ORC-2026-0007 R2". */
export function numeroComRevisao(numero: string, revisao: number) {
  return revisao > 1 ? `${numero} R${revisao}` : numero;
}

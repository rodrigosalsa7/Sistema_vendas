/** Formatação no padrão brasileiro. Valores em dinheiro chegam sempre em centavos (inteiro). */

const FUSO = "America/Sao_Paulo";

export const somenteDigitos = (valor: string | null | undefined) => (valor ?? "").replace(/\D/g, "");

const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export function formatarCentavos(centavos: number) {
  return moeda.format(centavos / 100).replace(/ /g, " ");
}

/** "1.234,56" ou "1234,5" → 123456 centavos. Retorna null se não for um valor válido. */
export function lerCentavos(texto: string): number | null {
  const limpo = texto.replace(/[R$\s.]/g, "").replace(",", ".");
  if (!/^-?\d+(\.\d{0,2})?$/.test(limpo)) return null;
  return Math.round(Number(limpo) * 100);
}

export function formatarData(data: Date | string, opcoes: Intl.DateTimeFormatOptions = {}) {
  const d = typeof data === "string" ? new Date(data) : data;
  return new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, day: "2-digit", month: "2-digit", year: "numeric", ...opcoes }).format(d);
}

export function formatarDataHora(data: Date | string) {
  return formatarData(data, { hour: "2-digit", minute: "2-digit" });
}

/** Hora (0–23) no fuso de São Paulo, para a saudação. */
export function horaEmSaoPaulo(data = new Date()) {
  return Number(new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, hour: "numeric", hourCycle: "h23" }).format(data));
}

export function saudacao(data = new Date()) {
  const hora = horaEmSaoPaulo(data);
  if (hora < 5) return "Boa noite";
  if (hora < 12) return "Bom dia";
  if (hora < 18) return "Boa tarde";
  return "Boa noite";
}

export function formatarCpf(valor: string | null | undefined) {
  const d = somenteDigitos(valor).slice(0, 11);
  return d
    .replace(/^(\d{3})(\d)/, "$1.$2")
    .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d{1,2})$/, ".$1-$2");
}

/** CPF para listas: ***.456.789-** (LGPD). */
export function mascararCpf(valor: string | null | undefined) {
  const d = somenteDigitos(valor);
  if (d.length !== 11) return "";
  return `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**`;
}

export function formatarCnpj(valor: string | null | undefined) {
  const d = somenteDigitos(valor).slice(0, 14);
  return d
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d{1,2})$/, "$1-$2");
}

export function formatarTelefone(valor: string | null | undefined) {
  const d = somenteDigitos(valor).slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : "";
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export function formatarCep(valor: string | null | undefined) {
  const d = somenteDigitos(valor).slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

export function iniciais(nome: string) {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  const primeira = partes[0][0] ?? "";
  const ultima = partes.length > 1 ? partes[partes.length - 1][0] : "";
  return (primeira + ultima).toUpperCase();
}

export function primeiroNome(nome: string) {
  return nome.trim().split(/\s+/)[0] ?? "";
}

/**
 * Nome de arquivo que diz o que é o documento, ex.:
 * "Orçamento ORC-2026-0001 - Camila Gomes.pdf", "Contrato CTR-2026-0003 - Camila Gomes.pdf".
 */
export function nomeArquivoDocumento(documento: string, numero: string, cliente?: string | null, extensao = "pdf") {
  const partes = [`${documento} ${numero}`.trim(), cliente?.trim()].filter(Boolean).join(" - ");
  return `${partes.replace(/[\\/:*?"<>|\r\n]+/g, " ").replace(/\s+/g, " ").trim()}.${extensao}`;
}

/** Cabeçalho Content-Disposition aceito por todos os navegadores, mesmo com acentos no nome. */
export function disposicaoArquivo(nome: string, baixar = false) {
  const ascii = nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "");
  return `${baixar ? "attachment" : "inline"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(nome)}`;
}

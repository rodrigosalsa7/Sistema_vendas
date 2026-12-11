import { calcularVenda } from "@/lib/calculos";
import type { FormaVenda } from "@/lib/dominio";

export interface ProdutoBalcao {
  id: string;
  codigo: string;
  nome: string;
  categoria: string | null;
  preco_centavos: number;
  estoque: number;
  foto_url: string | null;
}

export interface ClienteBalcao {
  id: string;
  nome: string;
  telefone: string | null;
  email: string | null;
  cpf: string | null;
}

export interface LinhaCarrinho {
  chave: string;
  produto_id: string | null;
  codigo: string | null;
  descricao: string;
  quantidade: number;
  preco: number;
  brinde: boolean;
  foto_url: string | null;
}

export interface Ajustes {
  descontoTipo: "reais" | "pct";
  descontoCentavos: number;
  descontoPct: number;
  freteCentavos: number;
  freteCortesia: boolean;
}

export interface Pagamento {
  forma: FormaVenda | null;
  parcelas: number;
  taxaPct: string;
  recebidoCentavos: number | null;
  primeiroVencimento: string;
  emitirRecibo: boolean;
}

export const AJUSTES_VAZIOS: Ajustes = { descontoTipo: "reais", descontoCentavos: 0, descontoPct: 0, freteCentavos: 0, freteCortesia: false };

export function totaisDoCarrinho(linhas: LinhaCarrinho[], a: Ajustes) {
  return calcularVenda({
    itens: linhas.map((l) => ({ quantidade: l.quantidade, precoUnitarioCentavos: l.preco, brinde: l.brinde })),
    descontoTipo: a.descontoTipo,
    descontoCentavos: a.descontoCentavos,
    descontoPct: a.descontoPct,
    freteCentavos: a.freteCentavos,
    freteCortesia: a.freteCortesia,
  });
}

export function novaChave() {
  return Math.random().toString(36).slice(2, 10);
}

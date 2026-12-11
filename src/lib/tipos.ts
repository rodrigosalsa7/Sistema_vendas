import type { PERFIS } from "@/lib/validacao";

export type Perfil = (typeof PERFIS)[number];

export const NOME_PERFIL: Record<Perfil, string> = {
  administrador: "Administrador",
  gerente: "Gerente",
  vendedor: "Vendedor",
  estoque: "Estoquista",
  financeiro: "Financeiro",
};

export const DESCRICAO_PERFIL: Record<Perfil, string> = {
  administrador: "Tudo: pessoas, dados da empresa, custos, caixa e relatórios.",
  gerente: "Vendas, orçamentos, produtos, estoque, financeiro e relatórios. Cancela vendas. Não mexe em pessoas nem nos dados da empresa.",
  vendedor: "Balcão, orçamentos, clientes e recebimentos. Não vê custo nem caixa.",
  estoque: "Produtos, preços, custos e movimentações de estoque. Não vê vendas nem clientes.",
  financeiro: "Recebimentos, recibos, contas a receber, caixa e relatórios.",
};

export interface EmpresaResumo {
  id: string;
  nome_fantasia: string;
  logo_url: string | null;
  cor_primaria: string;
  ativa: boolean;
  perfil: Perfil;
}

export interface Empresa {
  id: string;
  nome_fantasia: string;
  razao_social: string;
  cnpj: string | null;
  telefone: string | null;
  email: string | null;
  instagram: string | null;
  cep: string | null;
  logradouro: string | null;
  numero: string | null;
  complemento: string | null;
  bairro: string | null;
  cidade: string | null;
  uf: string | null;
  logo_path: string | null;
  cor_primaria: string;
  responsavel_nome: string | null;
  responsavel_cpf: string | null;
  chave_pix: string | null;
  condicoes_orcamento: string | null;
  politica_troca: string | null;
  validade_orcamento_dias: number;
  dias_produto_parado: number;
  vender_sem_estoque: boolean;
  ativa: boolean;
  criado_em: string;
  arquivado_em: string | null;
}

export interface UsuarioAtual {
  id: string;
  nome: string;
  email: string;
  telefone: string | null;
  super_admin: boolean;
}

export type Resultado<T = undefined> = { ok: true; dados?: T; mensagem?: string } | { ok: false; erro: string; campos?: Record<string, string> };

import { z } from "zod";
import { somenteDigitos } from "@/lib/formatacao";

export function cpfValido(valor: string) {
  const d = somenteDigitos(valor);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const digito = (base: string, pesoInicial: number) => {
    const soma = [...base].reduce((total, n, i) => total + Number(n) * (pesoInicial - i), 0);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  return digito(d.slice(0, 9), 10) === Number(d[9]) && digito(d.slice(0, 10), 11) === Number(d[10]);
}

export function cnpjValido(valor: string) {
  const d = somenteDigitos(valor);
  if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;
  const digito = (base: string) => {
    const pesos = base.length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const soma = [...base].reduce((total, n, i) => total + Number(n) * pesos[i], 0);
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  return digito(d.slice(0, 12)) === Number(d[12]) && digito(d.slice(0, 13)) === Number(d[13]);
}

/** Senha forte: mínimo 10 caracteres, com letras e números. */
export const esquemaSenha = z
  .string()
  .min(10, "Use pelo menos 10 caracteres.")
  .max(72, "Use no máximo 72 caracteres.")
  .refine((s) => /[a-zA-Z]/.test(s) && /\d/.test(s), "Misture letras e números.");

const textoOpcional = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .nullable();

const digitosOpcionais = (tamanho: number, mensagem: string) =>
  z
    .string()
    .transform((v) => somenteDigitos(v))
    .refine((v) => v === "" || v.length === tamanho, mensagem)
    .transform((v) => (v === "" ? null : v));

const telefoneOpcional = z
  .string()
  .transform((v) => somenteDigitos(v))
  .refine((v) => v === "" || v.length === 10 || v.length === 11, "Telefone com DDD: (11) 91234-5678.")
  .transform((v) => (v === "" ? null : v));

export const esquemaEmpresa = z.object({
  nome_fantasia: z.string().trim().min(2, "Informe o nome da empresa."),
  razao_social: z.string().trim().min(2, "Informe a razão social."),
  cnpj: z
    .string()
    .transform((v) => somenteDigitos(v))
    .refine((v) => v === "" || cnpjValido(v), "CNPJ inválido. Confira os números.")
    .transform((v) => (v === "" ? null : v)),
  telefone: telefoneOpcional,
  email: z
    .string()
    .trim()
    .refine((v) => v === "" || z.email().safeParse(v).success, "E-mail inválido.")
    .transform((v) => (v === "" ? null : v.toLowerCase())),
  instagram: z
    .string()
    .trim()
    .transform((v) => v.replace(/^@/, "").replace(/^https?:\/\/(www\.)?instagram\.com\//, "").replace(/\/$/, ""))
    .transform((v) => (v === "" ? null : v)),
  cep: digitosOpcionais(8, "CEP com 8 números."),
  logradouro: textoOpcional,
  numero: textoOpcional,
  complemento: textoOpcional,
  bairro: textoOpcional,
  cidade: textoOpcional,
  uf: z
    .string()
    .trim()
    .toUpperCase()
    .refine((v) => v === "" || /^[A-Z]{2}$/.test(v), "UF com 2 letras.")
    .transform((v) => (v === "" ? null : v)),
  cor_primaria: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Cor inválida."),
  responsavel_nome: textoOpcional,
  responsavel_cpf: z
    .string()
    .transform((v) => somenteDigitos(v))
    .refine((v) => v === "" || cpfValido(v), "CPF inválido. Confira os números.")
    .transform((v) => (v === "" ? null : v)),
  chave_pix: textoOpcional,
  condicoes_orcamento: textoOpcional,
  validade_orcamento_dias: z.coerce.number().int("Use dias inteiros.").min(1, "Mínimo 1 dia.").max(365, "Máximo 365 dias."),
  politica_troca: textoOpcional,
  dias_produto_parado: z.coerce.number().int("Use dias inteiros.").min(7, "Mínimo 7 dias.").max(365, "Máximo 365 dias."),
  vender_sem_estoque: z.boolean(),
});

export type EmpresaEntrada = z.input<typeof esquemaEmpresa>;
export type EmpresaDados = z.output<typeof esquemaEmpresa>;

export const esquemaNovaEmpresa = esquemaEmpresa.pick({
  nome_fantasia: true,
  razao_social: true,
  cnpj: true,
  cor_primaria: true,
});

export const PERFIS = ["administrador", "gerente", "vendedor", "estoque", "financeiro"] as const;

export const esquemaConvite = z.object({
  nome: z.string().trim().min(2, "Informe o nome."),
  email: z.email("E-mail inválido.").transform((v) => v.trim().toLowerCase()),
  perfil: z.enum(PERFIS, "Escolha um perfil."),
});

export const esquemaMinhaConta = z.object({
  nome: z.string().trim().min(2, "Informe seu nome."),
  telefone: telefoneOpcional,
});

// ---------------------------------------------------------------------------
// Clientes, produtos e catálogos
// ---------------------------------------------------------------------------
const dataOpcional = z
  .string()
  .trim()
  .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "Data inválida.")
  .transform((v) => (v === "" ? null : v));

const emailOpcional = z
  .string()
  .trim()
  .refine((v) => v === "" || z.email().safeParse(v).success, "E-mail inválido.")
  .transform((v) => (v === "" ? null : v.toLowerCase()));

const ufOpcional = z
  .string()
  .trim()
  .toUpperCase()
  .refine((v) => v === "" || /^[A-Z]{2}$/.test(v), "UF com 2 letras.")
  .transform((v) => (v === "" ? null : v));

export const esquemaCliente = z.object({
  nome: z.string().trim().min(2, "Informe o nome do cliente."),
  cpf: z
    .string()
    .transform((v) => somenteDigitos(v))
    .refine((v) => v === "" || cpfValido(v), "CPF inválido. Confira os números.")
    .transform((v) => (v === "" ? null : v)),
  data_nascimento: dataOpcional,
  telefone: telefoneOpcional,
  email: emailOpcional,
  instagram: z
    .string()
    .trim()
    .transform((v) => v.replace(/^@/, "").replace(/^https?:\/\/(www\.)?instagram\.com\//, "").replace(/\/$/, ""))
    .transform((v) => (v === "" ? null : v)),
  cep: digitosOpcionais(8, "CEP com 8 números."),
  logradouro: textoOpcional,
  numero: textoOpcional,
  complemento: textoOpcional,
  bairro: textoOpcional,
  cidade: textoOpcional,
  uf: ufOpcional,
  observacoes: textoOpcional,
  consentimento_lgpd: z.boolean(),
});
export type ClienteEntrada = z.input<typeof esquemaCliente>;
export type ClienteDados = z.output<typeof esquemaCliente>;

const centavos = (mensagem = "Valor inválido.") => z.number(mensagem).int(mensagem).min(0, "Não pode ser negativo.");

export const esquemaProduto = z.object({
  codigo: z
    .string()
    .trim()
    .max(30, "Código com no máximo 30 caracteres.")
    .transform((v) => v.toUpperCase()),
  nome: z.string().trim().min(2, "Informe o nome do produto.").max(120, "Nome muito longo."),
  categoria: textoOpcional,
  descricao: textoOpcional,
  preco_centavos: centavos("Informe o preço."),
  custo_centavos: centavos().nullable(),
  estoque_inicial: z.number().int("Use números inteiros.").min(0, "Não pode ser negativo."),
  estoque_minimo: z.number("Informe o mínimo.").int("Use números inteiros.").min(0, "Não pode ser negativo."),
  foto_path: z.string().nullable(),
  ativo: z.boolean(),
});
export type ProdutoEntrada = z.input<typeof esquemaProduto>;
export type ProdutoDados = z.output<typeof esquemaProduto>;

export const esquemaCatalogo = z.object({
  nome: z.string().trim().min(2, "Dê um nome ao catálogo.").max(80, "Nome muito longo."),
  subtitulo: textoOpcional,
  mostrar_precos: z.boolean(),
  mostrar_codigos: z.boolean(),
  produto_ids: z.array(z.string()).min(1, "Escolha pelo menos um produto."),
});
export type CatalogoDados = z.output<typeof esquemaCatalogo>;

export const esquemaNomeSimples = z.object({ nome: z.string().trim().min(2, "Informe o nome.") });

// ---------------------------------------------------------------------------
// Dinheiro
// ---------------------------------------------------------------------------
export const FORMAS = ["pix", "credito", "debito", "dinheiro", "transferencia"] as const;

export const esquemaPagamento = z.object({
  venda_id: z.string().min(1),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Informe a data."),
  valor_centavos: z.number("Informe o valor.").int().positive("Informe o valor."),
  forma: z.enum(FORMAS, "Escolha a forma."),
  parcelas_cartao: z.number().int().min(1).max(12),
  taxa_pct: z.number().min(0, "Taxa inválida.").max(99.99, "Taxa inválida."),
  pagador_nome: z.string().trim().min(3, "Informe quem pagou."),
  pagador_cpf: z
    .string()
    .transform((v) => somenteDigitos(v))
    .refine((v) => v === "" || cpfValido(v), "CPF inválido.")
    .transform((v) => (v === "" ? null : v)),
  observacao: textoOpcional,
  justificativa_excedente: textoOpcional,
  comprovante_path: z.string().nullable(),
  troco_centavos: z.number().int().min(0).optional(),
});
export type PagamentoEntrada = z.input<typeof esquemaPagamento>;
export type PagamentoDados = z.output<typeof esquemaPagamento>;

export const esquemaDespesa = z.object({
  categoria_id: z.string().min(1, "Escolha a categoria."),
  tipo: z.enum(["receita", "despesa"]),
  descricao: z.string().trim().min(2, "Descreva o lançamento."),
  valor_centavos: z.number("Informe o valor.").int().positive("Informe o valor."),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Informe a data."),
  forma: z.string().transform((v) => (v === "" ? null : v)).nullable(),
  venda_id: z.string().transform((v) => (v === "" ? null : v)).nullable(),
  comprovante_path: z.string().nullable(),
});
export type DespesaDados = z.output<typeof esquemaDespesa>;

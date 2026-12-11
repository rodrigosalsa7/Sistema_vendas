import {
  Banknote,
  BookImage,
  Building2,
  ChartColumn,
  FileText,
  House,
  type LucideIcon,
  Package,
  Receipt,
  ScanBarcode,
  Settings,
  ShoppingBag,
  Users,
  WalletCards,
} from "lucide-react";
import { perfilAtende } from "@/lib/dominio";
import type { Perfil } from "@/lib/tipos";

export interface Modulo {
  id: string;
  nome: string;
  href: string;
  icone: LucideIcon;
  /** Perfis que veem o módulo. Super administrador vê tudo. */
  perfis: Perfil[];
  /** Versão em que o módulo chega. Sem valor = já disponível. */
  chegaEm?: string;
  somenteSuperAdmin?: boolean;
}

const TODOS: Perfil[] = ["administrador", "gerente", "vendedor", "estoque", "financeiro"];
const VALORES: Perfil[] = ["administrador", "gerente", "vendedor", "financeiro"];
const DINHEIRO: Perfil[] = ["administrador", "gerente", "financeiro"];

export const MODULOS: Modulo[] = [
  { id: "inicio", nome: "Início", href: "/inicio", icone: House, perfis: TODOS },
  { id: "vender", nome: "Vender", href: "/vender", icone: ScanBarcode, perfis: ["administrador", "gerente", "vendedor"] },
  { id: "orcamentos", nome: "Orçamentos", href: "/orcamentos", icone: FileText, perfis: VALORES },
  { id: "vendas", nome: "Vendas", href: "/vendas", icone: ShoppingBag, perfis: VALORES },
  { id: "clientes", nome: "Clientes", href: "/clientes", icone: Users, perfis: VALORES },
  { id: "produtos", nome: "Produtos", href: "/produtos", icone: Package, perfis: TODOS },
  { id: "catalogos", nome: "Catálogos", href: "/catalogos", icone: BookImage, perfis: TODOS },
  { id: "receber", nome: "A receber", href: "/receber", icone: WalletCards, perfis: VALORES },
  { id: "recibos", nome: "Recibos", href: "/recibos", icone: Receipt, perfis: VALORES },
  { id: "caixa", nome: "Caixa", href: "/caixa", icone: Banknote, perfis: DINHEIRO },
  { id: "relatorios", nome: "Relatórios", href: "/relatorios", icone: ChartColumn, perfis: DINHEIRO },
  { id: "configuracoes", nome: "Configurações", href: "/configuracoes", icone: Settings, perfis: TODOS },
  { id: "empresas", nome: "Empresas", href: "/empresas", icone: Building2, perfis: [], somenteSuperAdmin: true },
];

export function modulosVisiveis(perfil: Perfil | null, superAdmin: boolean) {
  return MODULOS.filter((m) => {
    if (m.somenteSuperAdmin) return superAdmin;
    if (superAdmin) return true;
    return perfilAtende(perfil, m.perfis);
  });
}

export function podeAcessar(id: string, perfil: Perfil | null, superAdmin: boolean) {
  return modulosVisiveis(perfil, superAdmin).some((m) => m.id === id && !m.chegaEm);
}

/** Atalhos da barra inferior do celular (os 3 primeiros que o perfil vê). */
export const PREFERENCIA_ATALHOS = ["inicio", "vender", "orcamentos", "vendas", "produtos", "receber", "caixa"];

export interface AcaoRapida {
  id: string;
  nome: string;
  href: string;
  perfis: Perfil[];
  chegaEm?: string;
  somenteSuperAdmin?: boolean;
}

export const ACOES_RAPIDAS: AcaoRapida[] = [
  { id: "nova-venda", nome: "Nova venda", href: "/vender", perfis: ["administrador", "gerente", "vendedor"] },
  { id: "novo-orcamento", nome: "Novo orçamento", href: "/orcamentos/novo", perfis: ["administrador", "gerente", "vendedor"] },
  { id: "novo-cliente", nome: "Novo cliente", href: "/clientes/novo", perfis: ["administrador", "gerente", "vendedor"] },
  { id: "novo-produto", nome: "Novo produto", href: "/produtos/novo", perfis: ["administrador", "gerente", "estoque"] },
  { id: "entrada-estoque", nome: "Entrada de estoque", href: "/produtos?entrada=1", perfis: ["administrador", "gerente", "estoque"] },
  { id: "receber", nome: "Receber pagamento", href: "/receber", perfis: ["administrador", "gerente", "financeiro"] },
  { id: "lancar-despesa", nome: "Lançar despesa", href: "/caixa?despesa=1", perfis: ["administrador", "gerente", "financeiro"] },
  { id: "convidar", nome: "Convidar pessoa", href: "/configuracoes/acessos?convidar=1", perfis: ["administrador"] },
  { id: "nova-empresa", nome: "Nova empresa", href: "/empresas/nova", perfis: [], somenteSuperAdmin: true },
];

export function acoesVisiveis(perfil: Perfil | null, superAdmin: boolean) {
  return ACOES_RAPIDAS.filter((a) => {
    if (a.somenteSuperAdmin) return superAdmin;
    if (superAdmin) return true;
    return perfilAtende(perfil, a.perfis);
  });
}

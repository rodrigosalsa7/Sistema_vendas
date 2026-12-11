# VendaFácil

Sistema de vendas para lojas: balcão, orçamentos, estoque, clientes, recebimentos, recibos e caixa. Funciona no celular (PWA instalável) e no computador, com várias empresas no mesmo login.

**Versão atual: 1.0.0.** No ar em https://sistema-vendas-black.vercel.app. Veja o [CHANGELOG.md](CHANGELOG.md).

## Tecnologia

Next.js 16 (App Router) + TypeScript + Tailwind CSS 4 + shadcn/ui · Supabase (PostgreSQL, Auth, Storage, RLS) · Zod · @react-pdf/renderer · ExcelJS · Vitest · Vercel.

```
src/
  app/(auth)/          entrar, cadastro, recuperar e criar senha
  app/(app)/vender     balcão (PDV)
  app/(app)/orcamentos orçamentos, revisões e PDF
  app/(app)/vendas     vendas, pagamentos, cancelamento e comprovante em PDF
  app/(app)/receber    parcelas em aberto, atrasos e cartão a cair
  app/(app)/...        produtos, catálogos, clientes, recibos, caixa, relatórios, configurações, empresas
  components/venda/    vitrine, carrinho e balcão (usados no PDV e no orçamento)
  components/comum/    compartilhar PDF (WhatsApp, e-mail), contato rápido, pagamento, busca
  lib/calculos.ts      cálculos de venda (espelham o banco, com testes)
  lib/dominio.ts       status, formas de pagamento, permissões por perfil, links de contato
  lib/modulos.ts       o que cada perfil vê no menu e no botão (+)
  proxy.ts             sessão, login obrigatório e saída após 30 min sem uso
supabase/migrations/   esquema do banco, regras RLS, auditoria e migração dos dados da v0.5
supabase/legado/       migrações da versão antiga (v0.1–v0.5), só para consulta
```

## Perfis

| Perfil | O que faz |
|---|---|
| Administrador | Tudo, inclusive acessos, configurações e cópias de segurança |
| Gerente | Vende, cadastra produtos, cancela e quita vendas, caixa e relatórios |
| Vendedor | Balcão, orçamentos, clientes e recebimentos (não vê custos) |
| Estoque | Produtos, entradas e ajustes de estoque, catálogos (não vê valores de venda) |
| Financeiro | Recebimentos, estornos, caixa e relatórios |

As mesmas regras valem no banco (RLS): o custo dos produtos fica numa tabela que o Vendedor não lê, o estoque só muda por movimentação registrada e pagamentos nunca são apagados (só estornados com motivo).

## Desenvolvimento

```bash
cp .env.example .env.local   # preencha com as chaves do Supabase
npm install
npm run dev                  # http://localhost:3000
npm test                     # cálculos, validações, formatação
npm run verificar-tipos
npm run lint
npm run build
```

## Banco de dados

As migrações em `supabase/migrations/` são aplicadas em ordem (`npx supabase db push`). A `20261211200300_migrar_dados_v05.sql` traz empresas, usuários, clientes, produtos e catálogos da versão antiga e guarda as tabelas antigas no esquema `legado`.

## Versões

A cada atualização: subir a versão no `package.json`, adicionar a entrada no topo de `src/lib/changelog.ts` e do `CHANGELOG.md` e criar a etiqueta `git tag vX.Y.Z`. O build confere se as três versões batem.

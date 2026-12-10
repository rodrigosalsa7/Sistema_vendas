/**
 * Histórico de versões exibido em "Novidades" dentro do app.
 *
 * A cada atualização publicada:
 *   1. aumente a versão em package.json (MAJOR.MINOR.PATCH):
 *      - PATCH (0.5.0 → 0.5.1): correções sem mudança de uso;
 *      - MINOR (0.5.1 → 0.6.0): funcionalidades novas;
 *      - MAJOR (0.6.0 → 1.0.0): mudanças grandes ou incompatíveis.
 *   2. adicione a entrada correspondente NO TOPO desta lista.
 * O build falha se a primeira entrada não tiver a mesma versão do package.json.
 */
export interface ChangelogEntry {
  version: string;
  date: string; // AAAA-MM-DD
  title: string;
  changes: string[];
}

export const changelog: ChangelogEntry[] = [
  {
    version: '0.5.0',
    date: '2026-12-10',
    title: 'Versionamento do sistema',
    changes: [
      'Número da versão visível no menu lateral e em Configurações.',
      'Tela de Novidades com o que mudou em cada versão.',
      'Aviso automático quando uma nova versão é publicada, com botão para atualizar.',
    ],
  },
  {
    version: '0.4.0',
    date: '2026-12-10',
    title: 'Clientes, orçamentos e históricos',
    changes: [
      'Edição de clientes, com atualização do nome nas vendas e orçamentos.',
      'Botão “Salvar orçamento e gerar PDF” ao lado de “Finalizar venda”.',
      'Histórico de compras e de orçamentos por cliente, com detalhes e PDF.',
      'Quadro com todos os orçamentos e filtro por cliente.',
    ],
  },
  {
    version: '0.3.1',
    date: '2026-12-10',
    title: 'Saudação personalizada',
    changes: [
      'Saudação com o nome de quem está logado e “Bom dia / Boa tarde / Boa noite” conforme o horário.',
      'Iniciais do usuário no menu e no topo da tela.',
    ],
  },
  {
    version: '0.3.0',
    date: '2026-12-10',
    title: 'Catálogos, empresas e usuários',
    changes: [
      'Criação de catálogos escolhendo os produtos, com PDF de fotos e preços.',
      'Envio do catálogo pelo compartilhamento do celular (WhatsApp).',
      'Edição e desativação de empresas; aprovação e edição de usuários.',
      'Menu “Mais” do celular abre como menu suspenso.',
    ],
  },
  {
    version: '0.2.0',
    date: '2026-12-10',
    title: 'Login e dados na nuvem',
    changes: [
      'Login com e-mail e senha, com aprovação do administrador.',
      'Dados de cada empresa sincronizados entre aparelhos (Supabase).',
      'Fotos de produtos reduzidas automaticamente.',
    ],
  },
  {
    version: '0.1.0',
    date: '2026-12-10',
    title: 'Primeira versão',
    changes: [
      'Vendas, clientes, produtos, estoque, financeiro e relatórios.',
      'Aplicativo instalável no celular e no computador.',
    ],
  },
];

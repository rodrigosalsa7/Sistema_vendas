/**
 * Histórico de versões exibido em "Novidades" dentro do app.
 *
 * A cada atualização publicada:
 *   1. aumente a versão em package.json (MAJOR.MINOR.PATCH):
 *      - PATCH (1.0.0 → 1.0.1): correções sem mudança de uso;
 *      - MINOR (1.0.1 → 1.1.0): funcionalidades novas;
 *      - MAJOR (1.x → 2.0.0): mudanças grandes ou incompatíveis.
 *   2. adicione a entrada correspondente NO TOPO desta lista e do CHANGELOG.md.
 *   3. crie a etiqueta no git: git tag vX.Y.Z
 * O build falha se a versão do package.json, desta lista e do CHANGELOG.md não baterem.
 */
export interface EntradaChangelog {
  versao: string;
  data: string; // AAAA-MM-DD
  titulo: string;
  mudancas: string[];
}

export const changelog: EntradaChangelog[] = [
  {
    versao: "1.0.2",
    data: "2026-12-11",
    titulo: "Correção do acesso",
    mudancas: ["Corrigido o aviso de \"conta desativada\" ao entrar: as permissões de leitura do banco não tinham sido liberadas para quem está logado."],
  },
  {
    versao: "1.0.1",
    data: "2026-12-11",
    titulo: "Banco sempre no ar",
    mudancas: ["O sistema faz uma checagem automática por dia, para o banco de dados não ser pausado nas semanas em que ninguém usa o app."],
  },
  {
    versao: "1.0.0",
    data: "2026-12-11",
    titulo: "VendaFácil novo: balcão, orçamentos, recibos e caixa",
    mudancas: [
      "App refeito do zero (Next.js + Supabase com regras de segurança no banco), com identidade visual própria.",
      "Balcão (Vender): vitrine com fotos, busca por nome ou código (aceita leitor de código de barras), carrinho com brinde, desconto em R$ ou %, frete cobrado ou cortesia, troco e parcelamento.",
      "O carrinho fica guardado no aparelho: sair da tela sem querer não perde a venda.",
      "Cliente rápido no balcão: cadastra nome e WhatsApp sem sair da venda.",
      "Venda a prazo (crediário) com parcelas mensais, alertas de atraso e tela A receber com lembrete pronto pelo WhatsApp.",
      "Orçamentos montados como no balcão, com validade, revisões (R2, R3…), duplicar, atualizar preços e PDF com fotos e campo de \"de acordo\".",
      "Enviar orçamento, comprovante e recibo: abre a conversa do WhatsApp do cliente, o e-mail do seu aparelho ou o menu de compartilhar com o PDF.",
      "Aprovar orçamento gera a venda na hora, baixa o estoque e já abre o recebimento.",
      "Vendas com pagamentos, estorno, recibos assináveis na tela, quitação e cancelamento com devolução ao estoque e ao cliente.",
      "Produtos com código automático, foto, custo e margem (só para quem pode ver), estoque mínimo, entradas e ajustes com histórico.",
      "Catálogos em PDF com fotos, por categoria, prontos para mandar ao cliente.",
      "Clientes com histórico de compras, orçamentos e pagamentos, exportação em Excel e atalhos de WhatsApp, ligação e e-mail.",
      "Caixa mensal com lançamentos automáticos das vendas, cartão parcelado caindo mês a mês e fechamento do mês.",
      "Painel inicial com faturamento, ticket médio, a receber, alertas (atrasos, estoque baixo, produtos parados, aniversariantes) e gráficos.",
      "Relatórios de vendas, pagamentos, a receber, fluxo de caixa, margem, estoque e conversão de orçamentos, em PDF e Excel.",
      "Perfis: Administrador, Gerente, Vendedor, Estoque e Financeiro.",
    ],
  },
  {
    versao: "0.5.0",
    data: "2026-12-10",
    titulo: "Versionamento do sistema",
    mudancas: [
      "Número da versão visível no menu lateral e em Configurações.",
      "Tela de Novidades com o que mudou em cada versão.",
      "Aviso automático quando uma nova versão é publicada, com botão para atualizar.",
    ],
  },
  {
    versao: "0.4.0",
    data: "2026-12-10",
    titulo: "Clientes, orçamentos e históricos",
    mudancas: [
      "Edição de clientes, com atualização do nome nas vendas e orçamentos.",
      "Botão “Salvar orçamento e gerar PDF” ao lado de “Finalizar venda”.",
      "Histórico de compras e de orçamentos por cliente, com detalhes e PDF.",
      "Quadro com todos os orçamentos e filtro por cliente.",
    ],
  },
  {
    versao: "0.3.1",
    data: "2026-12-10",
    titulo: "Saudação personalizada",
    mudancas: [
      "Saudação com o nome de quem está logado e “Bom dia / Boa tarde / Boa noite” conforme o horário.",
      "Iniciais do usuário no menu e no topo da tela.",
    ],
  },
  {
    versao: "0.3.0",
    data: "2026-12-10",
    titulo: "Catálogos, empresas e usuários",
    mudancas: [
      "Criação de catálogos escolhendo os produtos, com PDF de fotos e preços.",
      "Envio do catálogo pelo compartilhamento do celular (WhatsApp).",
      "Edição e desativação de empresas; aprovação e edição de usuários.",
      "Menu “Mais” do celular abre como menu suspenso.",
    ],
  },
  {
    versao: "0.2.0",
    data: "2026-12-10",
    titulo: "Login e dados na nuvem",
    mudancas: [
      "Login com e-mail e senha, com aprovação do administrador.",
      "Dados de cada empresa sincronizados entre aparelhos (Supabase).",
      "Fotos de produtos reduzidas automaticamente.",
    ],
  },
  {
    versao: "0.1.0",
    data: "2026-12-10",
    titulo: "Primeira versão",
    mudancas: [
      "Vendas, clientes, produtos, estoque, financeiro e relatórios.",
      "Aplicativo instalável no celular e no computador.",
    ],
  },
];

# Histórico de versões

Todas as mudanças do VendaFácil. A versão aparece no menu lateral e em “Novidades”.

## [1.0.2] — 2026-12-11

**Correção do acesso**

- Corrigido o aviso de "conta desativada" ao entrar. O projeto do Supabase não concede acesso automático às tabelas novas; a migração `20261211200400_permissoes_api.sql` concede o acesso básico e repete as restrições das migrações anteriores.

## [1.0.1] — 2026-12-11

**Banco sempre no ar**

- Tarefa diária da Vercel (`crons` em vercel.json, 12:00 UTC) chama `/api/manter-ativo`, que faz uma consulta leve no banco. O plano gratuito do Supabase pausa o projeto após 7 dias sem uso; com a consulta diária ele não chega a pausar.
- A rota só responde à Vercel (cabeçalho `Authorization: Bearer CRON_SECRET`; variável sensível na Vercel).

## [1.0.0] — 2026-12-11

**VendaFácil novo: balcão, orçamentos, recibos e caixa**

- App refeito do zero (Next.js + Supabase com regras de segurança no banco), com identidade visual própria.
- Balcão (Vender): vitrine com fotos, busca por nome ou código (aceita leitor de código de barras), carrinho com brinde, desconto em R$ ou %, frete cobrado ou cortesia, troco e parcelamento.
- O carrinho fica guardado no aparelho: sair da tela sem querer não perde a venda.
- Cliente rápido no balcão: cadastra nome e WhatsApp sem sair da venda.
- Venda a prazo (crediário) com parcelas mensais, alertas de atraso e tela A receber com lembrete pronto pelo WhatsApp.
- Orçamentos montados como no balcão, com validade, revisões (R2, R3…), duplicar, atualizar preços e PDF com fotos e campo de "de acordo".
- Enviar orçamento, comprovante e recibo: abre a conversa do WhatsApp do cliente, o e-mail do seu aparelho ou o menu de compartilhar com o PDF.
- Aprovar orçamento gera a venda na hora, baixa o estoque e já abre o recebimento.
- Vendas com pagamentos, estorno, recibos assináveis na tela, quitação e cancelamento com devolução ao estoque e ao cliente.
- Produtos com código automático, foto, custo e margem (só para quem pode ver), estoque mínimo, entradas e ajustes com histórico.
- Catálogos em PDF com fotos, por categoria, prontos para mandar ao cliente.
- Clientes com histórico de compras, orçamentos e pagamentos, exportação em Excel e atalhos de WhatsApp, ligação e e-mail.
- Caixa mensal com lançamentos automáticos das vendas, cartão parcelado caindo mês a mês e fechamento do mês.
- Painel inicial com faturamento, ticket médio, a receber, alertas (atrasos, estoque baixo, produtos parados, aniversariantes) e gráficos.
- Relatórios de vendas, pagamentos, a receber, fluxo de caixa, margem, estoque e conversão de orçamentos, em PDF e Excel.
- Perfis: Administrador, Gerente, Vendedor, Estoque e Financeiro.

## [0.5.0] — 2026-12-10

**Versionamento do sistema**

- Número da versão visível no menu lateral e em Configurações.
- Tela de Novidades com o que mudou em cada versão.
- Aviso automático quando uma nova versão é publicada, com botão para atualizar.

## [0.4.0] — 2026-12-10

**Clientes, orçamentos e históricos**

- Edição de clientes, com atualização do nome nas vendas e orçamentos.
- Botão “Salvar orçamento e gerar PDF” ao lado de “Finalizar venda”.
- Histórico de compras e de orçamentos por cliente, com detalhes e PDF.
- Quadro com todos os orçamentos e filtro por cliente.

## [0.3.1] — 2026-12-10

**Saudação personalizada**

- Saudação com o nome de quem está logado e “Bom dia / Boa tarde / Boa noite” conforme o horário.
- Iniciais do usuário no menu e no topo da tela.

## [0.3.0] — 2026-12-10

**Catálogos, empresas e usuários**

- Criação de catálogos escolhendo os produtos, com PDF de fotos e preços.
- Envio do catálogo pelo compartilhamento do celular (WhatsApp).
- Edição e desativação de empresas; aprovação e edição de usuários.
- Menu “Mais” do celular abre como menu suspenso.

## [0.2.0] — 2026-12-10

**Login e dados na nuvem**

- Login com e-mail e senha, com aprovação do administrador.
- Dados de cada empresa sincronizados entre aparelhos (Supabase).
- Fotos de produtos reduzidas automaticamente.

## [0.1.0] — 2026-12-10

**Primeira versão**

- Vendas, clientes, produtos, estoque, financeiro e relatórios.
- Aplicativo instalável no celular e no computador.

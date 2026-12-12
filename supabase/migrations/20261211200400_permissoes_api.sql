-- VendaFácil · v1.0.2 — Permissões das tabelas para a API.
--
-- Este projeto do Supabase não concede acesso automático às tabelas novas (os "default privileges"
-- do papel que aplica as migrações não incluem anon/authenticated). Sem isso, o app logado não lê nada.
-- Aqui concedemos o acesso básico e repetimos as mesmas restrições das migrações anteriores.
-- O que cada pessoa vê continua decidido pelas regras de linha (RLS).

grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

-- Tabelas criadas no futuro por este mesmo papel já nascem com acesso (e as restrições continuam nas migrações).
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated, service_role;
alter default privileges in schema public grant usage, select on sequences to authenticated, service_role;

-- Base
revoke all on public.empresa, public.usuario, public.usuario_empresa, public.numeracao,
  public.log_auditoria, public.tentativa_login, public.solicitacao_acesso from anon;
revoke all on public.tentativa_login from authenticated;
revoke insert, update, delete on public.log_auditoria, public.numeracao from authenticated;
revoke delete on public.empresa, public.usuario, public.usuario_empresa from authenticated;
revoke all on public.solicitacao_acesso from authenticated;
grant select on public.solicitacao_acesso to authenticated;
grant update (status, empresa_id, perfil, motivo_recusa, decidido_por, decidido_em) on public.solicitacao_acesso to authenticated;

-- Produtos, clientes, orçamentos e catálogos
revoke all on public.produto, public.produto_custo, public.movimento_estoque, public.cliente, public.orcamento,
  public.orcamento_item, public.catalogo from anon;
revoke delete on public.produto, public.produto_custo, public.cliente, public.orcamento, public.catalogo from authenticated;
revoke insert, update, delete on public.movimento_estoque from authenticated;

-- Vendas e dinheiro
revoke all on public.venda, public.venda_item, public.parcela_prevista, public.pagamento, public.recibo, public.categoria_caixa,
  public.lancamento_caixa, public.caixa_fechamento from anon;
revoke insert, delete on public.venda, public.venda_item, public.parcela_prevista from authenticated;
revoke update on public.venda_item, public.parcela_prevista from authenticated;
revoke update, delete on public.pagamento from authenticated;
revoke delete on public.recibo, public.categoria_caixa, public.lancamento_caixa from authenticated;
revoke insert, update, delete on public.caixa_fechamento from authenticated;

-- O custo do item vendido não sai pela API: só as funções de relatório leem.
revoke select on public.venda_item from authenticated;
grant select (id, empresa_id, venda_id, produto_id, codigo, descricao, quantidade, preco_unitario_centavos, brinde, ordem, criado_em, criado_por)
  on public.venda_item to authenticated;

-- A visão de vendas é só leitura.
revoke all on public.venda_v from anon, public;
revoke insert, update, delete on public.venda_v from authenticated;
grant select on public.venda_v to authenticated;

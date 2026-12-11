-- VendaFácil · v1.0 — Vendas, pagamentos, recibos e caixa.
--
-- Regras de dinheiro garantidas no banco:
--   * a venda nasce no balcão (PDV) ou da aprovação de um orçamento, e baixa o estoque na hora;
--   * brinde sai do estoque com valor zero; frete cortesia não é cobrado;
--   * saldo = total da venda − pagamentos não estornados (recalculado a cada pagamento);
--   * pagamento nunca é editado nem apagado: correção só por estorno com motivo;
--   * cada pagamento gera a receita no caixa (cartão de crédito: uma por mês, valor líquido);
--   * cancelar a venda devolve os produtos ao estoque e pede motivo;
--   * mês fechado não aceita lançamentos (só o Administrador reabre).

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------
create table public.venda (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresa (id),
  numero text not null,
  orcamento_id uuid references public.orcamento (id),
  orcamento_numero text,
  cliente_id uuid references public.cliente (id),
  vendedor_id uuid references auth.users (id) default auth.uid(),
  status text not null default 'concluida' check (status in ('concluida', 'cancelada')),
  status_financeiro text not null default 'aguardando' check (status_financeiro in ('aguardando', 'parcial', 'quitado')),
  quitado_manual boolean not null default false,
  motivo_quitacao text,
  forma_pagamento text check (forma_pagamento is null or forma_pagamento in ('pix', 'credito', 'debito', 'dinheiro', 'transferencia', 'a_prazo')),
  parcelas integer not null default 1,
  quantidade_itens integer not null default 0,
  subtotal_centavos integer not null default 0,
  desconto_aplicado_centavos integer not null default 0,
  frete_centavos integer not null default 0,
  frete_cortesia boolean not null default false,
  valor_total_centavos integer not null default 0,
  valor_pago_centavos integer not null default 0,
  saldo_centavos integer not null default 0,
  observacoes text,
  motivo_cancelamento text,
  devolvido_centavos integer,
  cancelado_em timestamptz,
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid() references auth.users (id),
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid default auth.uid() references auth.users (id),
  arquivado_em timestamptz,
  unique (empresa_id, numero)
);
create index venda_empresa_data_idx on public.venda (empresa_id, criado_em desc);
create index venda_cliente_idx on public.venda (cliente_id);

alter table public.orcamento add constraint orcamento_venda_fk foreign key (venda_id) references public.venda (id);
alter table public.movimento_estoque add constraint movimento_venda_fk foreign key (venda_id) references public.venda (id);

create table public.venda_item (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresa (id),
  venda_id uuid not null references public.venda (id),
  produto_id uuid references public.produto (id),
  codigo text,
  descricao text not null,
  quantidade integer not null check (quantidade > 0),
  preco_unitario_centavos integer not null default 0 check (preco_unitario_centavos >= 0),
  -- Custo no momento da venda: só funções do banco leem (relatório de margem).
  custo_unitario_centavos integer not null default 0,
  brinde boolean not null default false,
  ordem integer not null default 0,
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid() references auth.users (id)
);
create index venda_item_venda_idx on public.venda_item (venda_id, ordem);
create index venda_item_produto_idx on public.venda_item (produto_id);

-- Contas a receber: parcelas combinadas de vendas a prazo (crediário).
create table public.parcela_prevista (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresa (id),
  venda_id uuid not null references public.venda (id),
  numero integer not null,
  vencimento date not null,
  valor_centavos integer not null check (valor_centavos > 0),
  forma text,
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid() references auth.users (id),
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid default auth.uid() references auth.users (id),
  arquivado_em timestamptz
);
create index parcela_prevista_venda_idx on public.parcela_prevista (venda_id, vencimento);

create table public.pagamento (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresa (id),
  venda_id uuid not null references public.venda (id),
  data date not null,
  valor_centavos integer not null check (valor_centavos > 0),
  forma text not null check (forma in ('pix', 'credito', 'debito', 'dinheiro', 'transferencia')),
  parcelas_cartao integer not null default 1 check (parcelas_cartao between 1 and 12),
  taxa_pct numeric(5, 2) not null default 0 check (taxa_pct >= 0 and taxa_pct < 100),
  valor_liquido_centavos integer not null default 0,
  troco_centavos integer not null default 0 check (troco_centavos >= 0),
  pagador_nome text not null check (length(trim(pagador_nome)) > 0),
  pagador_cpf text check (pagador_cpf is null or pagador_cpf ~ '^\d{11}$'),
  comprovante_path text,
  observacao text,
  justificativa_excedente text,
  estornado boolean not null default false,
  estornado_em timestamptz,
  estornado_por uuid references auth.users (id),
  motivo_estorno text,
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid() references auth.users (id),
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid default auth.uid() references auth.users (id),
  arquivado_em timestamptz
);
create index pagamento_venda_idx on public.pagamento (venda_id, data);
create index pagamento_empresa_data_idx on public.pagamento (empresa_id, data);

create table public.recibo (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresa (id),
  numero text not null,
  pagamento_id uuid not null unique references public.pagamento (id),
  venda_id uuid not null references public.venda (id),
  pagador_nome text not null check (length(trim(pagador_nome)) > 0),
  pagador_cpf text check (pagador_cpf is null or pagador_cpf ~ '^\d{11}$'),
  valor_centavos integer not null default 0,
  valor_extenso text not null,
  emitido_em timestamptz not null default now(),
  local_emissao text,
  assinatura_path text,
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid() references auth.users (id),
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid default auth.uid() references auth.users (id),
  arquivado_em timestamptz,
  unique (empresa_id, numero)
);
create index recibo_empresa_idx on public.recibo (empresa_id, emitido_em desc);

create table public.categoria_caixa (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresa (id),
  nome text not null check (length(trim(nome)) > 0),
  tipo text not null check (tipo in ('receita', 'despesa')),
  sistema text check (sistema in ('pagamento', 'devolucao')),
  ordem integer not null default 0,
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid() references auth.users (id),
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid default auth.uid() references auth.users (id),
  arquivado_em timestamptz
);
create index categoria_caixa_empresa_idx on public.categoria_caixa (empresa_id);

create table public.lancamento_caixa (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresa (id),
  tipo text not null check (tipo in ('receita', 'despesa')),
  categoria_id uuid not null references public.categoria_caixa (id),
  descricao text not null check (length(trim(descricao)) > 0),
  valor_centavos integer not null,
  data date not null,
  forma text check (forma is null or forma in ('pix', 'credito', 'debito', 'dinheiro', 'transferencia', 'boleto')),
  venda_id uuid references public.venda (id),
  pagamento_id uuid references public.pagamento (id),
  comprovante_path text,
  estorno_de uuid references public.lancamento_caixa (id),
  automatico boolean not null default false,
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid() references auth.users (id),
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid default auth.uid() references auth.users (id),
  arquivado_em timestamptz,
  -- Só o estorno de uma receita tem valor negativo.
  check (valor_centavos > 0 or (estorno_de is not null and valor_centavos < 0))
);
create index lancamento_caixa_empresa_data_idx on public.lancamento_caixa (empresa_id, data);
create index lancamento_caixa_venda_idx on public.lancamento_caixa (venda_id);
create index lancamento_caixa_pagamento_idx on public.lancamento_caixa (pagamento_id);

create table public.caixa_fechamento (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresa (id),
  competencia date not null check (extract(day from competencia) = 1),
  fechado boolean not null default true,
  fechado_em timestamptz,
  fechado_por uuid references auth.users (id),
  reaberto_em timestamptz,
  reaberto_por uuid references auth.users (id),
  motivo_reabertura text,
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid() references auth.users (id),
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid default auth.uid() references auth.users (id),
  arquivado_em timestamptz,
  unique (empresa_id, competencia)
);

-- ---------------------------------------------------------------------------
-- Funções internas
-- ---------------------------------------------------------------------------
create or replace function public.mes_fechado(p_empresa uuid, p_data date)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.caixa_fechamento f
     where f.empresa_id = p_empresa and f.competencia = date_trunc('month', p_data)::date and f.fechado and f.arquivado_em is null
  );
$$;

create or replace function public.recalcular_venda(p_venda uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pago integer;
  v_antes text := coalesce(current_setting('app.sistema', true), '');
begin
  select coalesce(sum(p.valor_centavos), 0) into v_pago
    from public.pagamento p where p.venda_id = p_venda and not p.estornado and p.arquivado_em is null;

  perform set_config('app.sistema', '1', true);
  update public.venda v
     set valor_pago_centavos = v_pago,
         saldo_centavos = v.valor_total_centavos - v_pago,
         status_financeiro = case
           when v.quitado_manual or v.valor_total_centavos - v_pago <= 0 then 'quitado'
           when v_pago = 0 then 'aguardando'
           else 'parcial'
         end
   where v.id = p_venda;
  perform set_config('app.sistema', v_antes, true);
end;
$$;
revoke execute on function public.recalcular_venda(uuid) from public, anon, authenticated;

-- Cria a venda, os itens e baixa o estoque. Usada pelo balcão e pela aprovação do orçamento.
-- p_itens: [{ "produto_id", "descricao", "quantidade", "preco_unitario_centavos", "brinde" }]
create or replace function public.criar_venda_interna(
  p_empresa uuid, p_cliente uuid, p_orcamento uuid, p_itens jsonb,
  p_desconto_tipo text, p_desconto_centavos integer, p_desconto_pct numeric,
  p_frete_centavos integer, p_frete_cortesia boolean, p_forma text, p_parcelas integer, p_observacoes text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := gen_random_uuid();
  v_numero text := public.proximo_numero(p_empresa, 'VEN');
  v_item jsonb;
  v_ordem integer := 0;
  v_qtd integer;
  v_preco integer;
  v_brinde boolean;
  v_subtotal bigint := 0;
  v_qtd_total integer := 0;
  v_desconto bigint;
  v_frete integer;
  v_permite_negativo boolean;
  v_orc_numero text;
  pr public.produto;
  v_custo integer;
begin
  if jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) = 0 then
    raise exception 'Adicione pelo menos um produto.';
  end if;
  if p_cliente is not null and not exists (select 1 from public.cliente c where c.id = p_cliente and c.empresa_id = p_empresa and c.arquivado_em is null) then
    raise exception 'Cliente não encontrado nesta empresa.';
  end if;
  if p_forma is not null and p_forma not in ('pix', 'credito', 'debito', 'dinheiro', 'transferencia', 'a_prazo') then
    raise exception 'Forma de pagamento inválida.';
  end if;
  select e.vender_sem_estoque into v_permite_negativo from public.empresa e where e.id = p_empresa;
  select o.numero into v_orc_numero from public.orcamento o where o.id = p_orcamento;

  perform set_config('app.sistema', '1', true);
  insert into public.venda (id, empresa_id, numero, orcamento_id, orcamento_numero, cliente_id, forma_pagamento, parcelas, frete_cortesia, observacoes)
  values (v_id, p_empresa, v_numero, p_orcamento, v_orc_numero, p_cliente, p_forma,
          case when p_forma in ('credito', 'a_prazo') then greatest(1, least(coalesce(p_parcelas, 1), 12)) else 1 end,
          coalesce(p_frete_cortesia, false), nullif(trim(coalesce(p_observacoes, '')), ''));

  for v_item in select * from jsonb_array_elements(p_itens) loop
    v_ordem := v_ordem + 1;
    v_qtd := coalesce((v_item ->> 'quantidade')::integer, 0);
    v_brinde := coalesce((v_item ->> 'brinde')::boolean, false);
    if v_qtd <= 0 then
      raise exception 'Quantidade inválida no item %.', v_ordem;
    end if;
    pr := null;
    v_custo := 0;
    if nullif(v_item ->> 'produto_id', '') is not null then
      select * into pr from public.produto p where p.id = (v_item ->> 'produto_id')::uuid and p.empresa_id = p_empresa and p.arquivado_em is null;
      if pr.id is null then
        raise exception 'Produto não encontrado nesta empresa.';
      end if;
      select c.custo_centavos into v_custo from public.produto_custo c where c.produto_id = pr.id;
    end if;
    v_preco := case when v_brinde then 0 else coalesce((v_item ->> 'preco_unitario_centavos')::integer, pr.preco_centavos, 0) end;
    if v_preco < 0 then
      raise exception 'Preço inválido no item %.', v_ordem;
    end if;

    insert into public.venda_item (empresa_id, venda_id, produto_id, codigo, descricao, quantidade, preco_unitario_centavos, custo_unitario_centavos, brinde, ordem)
    values (p_empresa, v_id, pr.id, pr.codigo, coalesce(nullif(trim(v_item ->> 'descricao'), ''), pr.nome, 'Item'), v_qtd, v_preco, coalesce(v_custo, 0), v_brinde, v_ordem);

    if pr.id is not null then
      perform public.aplicar_movimento(pr.id, case when v_brinde then 'brinde' else 'venda' end, -v_qtd, v_numero, v_id, coalesce(v_permite_negativo, false));
    end if;
    v_subtotal := v_subtotal + case when v_brinde then 0 else v_qtd::bigint * v_preco end;
    v_qtd_total := v_qtd_total + v_qtd;
  end loop;

  if p_desconto_tipo = 'pct' then
    v_desconto := round(v_subtotal * round(coalesce(p_desconto_pct, 0) * 100) / 10000);
  else
    v_desconto := coalesce(p_desconto_centavos, 0);
  end if;
  v_desconto := greatest(0, least(v_desconto, v_subtotal));
  v_frete := case when coalesce(p_frete_cortesia, false) then 0 else greatest(coalesce(p_frete_centavos, 0), 0) end;

  perform set_config('app.sistema', '1', true);
  update public.venda
     set quantidade_itens = v_qtd_total,
         subtotal_centavos = v_subtotal,
         desconto_aplicado_centavos = v_desconto,
         frete_centavos = case when coalesce(p_frete_cortesia, false) then greatest(coalesce(p_frete_centavos, 0), 0) else v_frete end,
         valor_total_centavos = v_subtotal - v_desconto + v_frete,
         saldo_centavos = v_subtotal - v_desconto + v_frete
   where id = v_id;
  perform set_config('app.sistema', '', true);
  perform public.recalcular_venda(v_id);
  return v_id;
end;
$$;
revoke execute on function public.criar_venda_interna(uuid, uuid, uuid, jsonb, text, integer, numeric, integer, boolean, text, integer, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Proteções
-- ---------------------------------------------------------------------------
create or replace function public.proteger_venda()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.eh_sistema() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    raise exception 'Vendas nascem no balcão ou da aprovação de um orçamento.' using errcode = '42501';
  end if;
  if old.status = 'cancelada' then
    raise exception 'Venda cancelada não pode ser alterada.' using errcode = '42501';
  end if;
  -- Fora das funções do sistema, só a observação muda.
  if (to_jsonb(new) - array['observacoes', 'atualizado_em', 'atualizado_por']) <> (to_jsonb(old) - array['observacoes', 'atualizado_em', 'atualizado_por']) then
    raise exception 'Valores e itens da venda não mudam. Para corrigir, cancele a venda e faça outra.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function public.proteger_venda_item()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.eh_sistema() then
    return coalesce(new, old);
  end if;
  raise exception 'Itens da venda não mudam. Para corrigir, cancele a venda e faça outra.' using errcode = '42501';
end;
$$;

create or replace function public.preparar_pagamento()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.venda;
begin
  select * into v from public.venda where id = new.venda_id;
  if not found or v.empresa_id <> new.empresa_id then
    raise exception 'Venda não encontrada nesta empresa.';
  end if;
  if v.status = 'cancelada' then
    raise exception 'Venda cancelada não recebe pagamentos.';
  end if;
  if new.valor_centavos > v.saldo_centavos and coalesce(length(trim(new.justificativa_excedente)), 0) < 3 then
    raise exception 'O valor passa do saldo da venda. Informe a justificativa do excedente.' using errcode = 'P0001';
  end if;
  if new.forma <> 'credito' then
    new.parcelas_cartao := 1;
  end if;
  if new.forma not in ('credito', 'debito') then
    new.taxa_pct := 0;
  end if;
  if new.forma <> 'dinheiro' then
    new.troco_centavos := 0;
  end if;
  new.valor_liquido_centavos := new.valor_centavos - round(new.valor_centavos * round(new.taxa_pct * 100) / 10000.0);
  new.estornado := false;
  new.estornado_em := null;
  new.estornado_por := null;
  new.motivo_estorno := null;
  return new;
end;
$$;

-- Cada pagamento lança a receita no caixa e atualiza o saldo da venda.
create or replace function public.lancar_pagamento_no_caixa()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_categoria uuid;
  v_numero text;
  v_cliente text;
  v_pagador text;
  v_base integer;
  v_valor integer;
  i integer;
  v_formas jsonb := '{"pix":"Pix","credito":"cartão de crédito","debito":"cartão de débito","dinheiro":"dinheiro","transferencia":"transferência"}';
begin
  select c.id into v_categoria from public.categoria_caixa c
   where c.empresa_id = new.empresa_id and c.sistema = 'pagamento' and c.arquivado_em is null limit 1;
  select v.numero, cl.nome into v_numero, v_cliente
    from public.venda v left join public.cliente cl on cl.id = v.cliente_id
   where v.id = new.venda_id;
  v_pagador := case when lower(trim(new.pagador_nome)) = lower(trim(coalesce(v_cliente, ''))) or v_cliente is null then '' else ' · pago por ' || new.pagador_nome end;

  perform set_config('app.sistema', '1', true);
  if new.forma = 'credito' then
    v_base := new.valor_liquido_centavos / new.parcelas_cartao;
    for i in 1..new.parcelas_cartao loop
      v_valor := case when i = new.parcelas_cartao then new.valor_liquido_centavos - v_base * (new.parcelas_cartao - 1) else v_base end;
      insert into public.lancamento_caixa (empresa_id, tipo, categoria_id, descricao, valor_centavos, data, forma, venda_id, pagamento_id, automatico)
      values (new.empresa_id, 'receita', v_categoria,
              format('%s · %s · cartão de crédito %s/%s%s', v_numero, coalesce(v_cliente, new.pagador_nome), i, new.parcelas_cartao, v_pagador),
              v_valor, (new.data + make_interval(months => i))::date, 'credito', new.venda_id, new.id, true);
    end loop;
  else
    insert into public.lancamento_caixa (empresa_id, tipo, categoria_id, descricao, valor_centavos, data, forma, venda_id, pagamento_id, automatico)
    values (new.empresa_id, 'receita', v_categoria,
            format('%s · %s · %s%s', v_numero, coalesce(v_cliente, new.pagador_nome), v_formas ->> new.forma, v_pagador),
            new.valor_liquido_centavos, new.data, new.forma, new.venda_id, new.id, true);
  end if;
  perform set_config('app.sistema', '', true);

  perform public.recalcular_venda(new.venda_id);
  return new;
end;
$$;

create or replace function public.proteger_pagamento()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.eh_sistema() then
    return new;
  end if;
  raise exception 'Pagamentos não são editados nem apagados. Para corrigir, faça um estorno com motivo.' using errcode = '42501';
end;
$$;

create or replace function public.preparar_recibo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.pagamento;
  v_local text;
begin
  if tg_op = 'UPDATE' then
    if public.eh_sistema() then
      return new;
    end if;
    -- Depois de emitido, só recebe a assinatura (uma vez) ou é arquivado.
    if (to_jsonb(new) - array['assinatura_path', 'arquivado_em', 'atualizado_em', 'atualizado_por'])
       <> (to_jsonb(old) - array['assinatura_path', 'arquivado_em', 'atualizado_em', 'atualizado_por'])
       or (old.assinatura_path is not null and new.assinatura_path is distinct from old.assinatura_path) then
      raise exception 'Recibo emitido não muda. Só recebe a assinatura do pagador.' using errcode = '42501';
    end if;
    return new;
  end if;

  select * into p from public.pagamento where id = new.pagamento_id;
  if not found or p.empresa_id <> new.empresa_id then
    raise exception 'Pagamento não encontrado nesta empresa.';
  end if;
  if p.estornado then
    raise exception 'Pagamento estornado não gera recibo.';
  end if;
  select nullif(concat_ws('/', e.cidade, e.uf), '') into v_local from public.empresa e where e.id = new.empresa_id;
  new.numero := public.proximo_numero(new.empresa_id, 'REC');
  new.venda_id := p.venda_id;
  new.valor_centavos := p.valor_centavos;
  new.emitido_em := now();
  new.local_emissao := coalesce(new.local_emissao, v_local);
  return new;
end;
$$;

create or replace function public.proteger_lancamento()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.automatico and not public.eh_sistema() then
    raise exception 'Receitas de vendas são automáticas. Para corrigir, estorne o pagamento.' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' and not public.eh_sistema() then
    new.automatico := false;
    new.pagamento_id := null;
    new.estorno_de := null;
  end if;
  if public.mes_fechado(new.empresa_id, new.data) or (tg_op = 'UPDATE' and public.mes_fechado(old.empresa_id, old.data)) then
    raise exception 'O caixa de %/% está fechado. Peça ao administrador para reabrir o mês.',
      to_char(new.data, 'MM'), to_char(new.data, 'YYYY') using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.categoria_caixa c where c.id = new.categoria_id and c.empresa_id = new.empresa_id and c.tipo = new.tipo) then
    raise exception 'Categoria inválida para este lançamento.';
  end if;
  if new.venda_id is not null and not exists (select 1 from public.venda v where v.id = new.venda_id and v.empresa_id = new.empresa_id) then
    raise exception 'Venda de outra empresa.';
  end if;
  return new;
end;
$$;

create or replace function public.proteger_parcela()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.venda v where v.id = new.venda_id and v.empresa_id = new.empresa_id) then
    raise exception 'Venda de outra empresa.';
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Gatilhos
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['venda', 'parcela_prevista', 'pagamento', 'recibo', 'categoria_caixa', 'lancamento_caixa', 'caixa_fechamento']
  loop
    execute format('create trigger carimbar before update on public.%I for each row execute function public.carimbar_alteracao()', t);
    execute format('create trigger travar_empresa before update on public.%I for each row execute function public.travar_empresa()', t);
    execute format('create trigger auditar after insert or update or delete on public.%I for each row execute function public.registrar_auditoria()', t);
  end loop;
end;
$$;

create trigger proteger before insert or update on public.venda for each row execute function public.proteger_venda();
create trigger proteger before insert or update or delete on public.venda_item for each row execute function public.proteger_venda_item();
create trigger proteger before insert or update on public.parcela_prevista for each row execute function public.proteger_parcela();
create trigger a_preparar before insert on public.pagamento for each row execute function public.preparar_pagamento();
create trigger proteger before update or delete on public.pagamento for each row execute function public.proteger_pagamento();
create trigger lancar after insert on public.pagamento for each row execute function public.lancar_pagamento_no_caixa();
create trigger preparar before insert or update on public.recibo for each row execute function public.preparar_recibo();
create trigger proteger before insert or update on public.lancamento_caixa for each row execute function public.proteger_lancamento();

-- ---------------------------------------------------------------------------
-- Ações (funções chamadas pelo app)
-- ---------------------------------------------------------------------------
-- Venda no balcão. p_dados:
-- { cliente_id, itens[], desconto_tipo, desconto_centavos, desconto_pct, frete_centavos, frete_cortesia,
--   forma, parcelas, observacoes, receber_agora, taxa_pct, pagador_nome, pagador_cpf, troco_centavos,
--   primeiro_vencimento (a prazo) }
-- Devolve { venda_id, pagamento_id }.
create or replace function public.registrar_venda(p_empresa uuid, p_dados jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v public.venda;
  v_pagamento uuid;
  v_forma text := nullif(p_dados ->> 'forma', '');
  v_cliente uuid := nullif(p_dados ->> 'cliente_id', '')::uuid;
  v_nome_cliente text;
  v_cpf_cliente text;
  v_vencimento date;
  v_base integer;
  i integer;
begin
  if not public.perfil_entre(p_empresa, array['administrador', 'gerente', 'vendedor']::public.perfil_empresa[]) then
    raise exception 'Seu perfil não registra vendas.' using errcode = '42501';
  end if;
  if v_forma is null then
    raise exception 'Escolha a forma de pagamento.';
  end if;
  if v_forma = 'a_prazo' and v_cliente is null then
    raise exception 'Venda a prazo precisa de cliente identificado.';
  end if;

  v_id := public.criar_venda_interna(
    p_empresa, v_cliente, null, p_dados -> 'itens',
    coalesce(p_dados ->> 'desconto_tipo', 'reais'), coalesce((p_dados ->> 'desconto_centavos')::integer, 0),
    coalesce((p_dados ->> 'desconto_pct')::numeric, 0), coalesce((p_dados ->> 'frete_centavos')::integer, 0),
    coalesce((p_dados ->> 'frete_cortesia')::boolean, false), v_forma, coalesce((p_dados ->> 'parcelas')::integer, 1),
    p_dados ->> 'observacoes');
  select * into v from public.venda where id = v_id;

  if v_forma = 'a_prazo' then
    -- Crediário: parcelas mensais a partir do primeiro vencimento.
    v_vencimento := coalesce(nullif(p_dados ->> 'primeiro_vencimento', '')::date, public.hoje_sp() + 30);
    v_base := v.valor_total_centavos / greatest(v.parcelas, 1);
    if v.valor_total_centavos > 0 then
      for i in 1..greatest(v.parcelas, 1) loop
        insert into public.parcela_prevista (empresa_id, venda_id, numero, vencimento, valor_centavos)
        values (p_empresa, v_id, i, (v_vencimento + make_interval(months => i - 1))::date,
                case when i = v.parcelas then v.valor_total_centavos - v_base * (v.parcelas - 1) else v_base end);
      end loop;
    end if;
  elsif coalesce((p_dados ->> 'receber_agora')::boolean, true) and v.valor_total_centavos > 0 then
    select c.nome, c.cpf into v_nome_cliente, v_cpf_cliente from public.cliente c where c.id = v_cliente;
    insert into public.pagamento (empresa_id, venda_id, data, valor_centavos, forma, parcelas_cartao, taxa_pct, troco_centavos, pagador_nome, pagador_cpf)
    values (p_empresa, v_id, public.hoje_sp(), v.valor_total_centavos, v_forma,
            case when v_forma = 'credito' then v.parcelas else 1 end,
            coalesce((p_dados ->> 'taxa_pct')::numeric, 0),
            greatest(coalesce((p_dados ->> 'troco_centavos')::integer, 0), 0),
            coalesce(nullif(trim(p_dados ->> 'pagador_nome'), ''), v_nome_cliente, 'Consumidor'),
            coalesce(nullif(regexp_replace(coalesce(p_dados ->> 'pagador_cpf', ''), '\D', '', 'g'), ''), v_cpf_cliente))
    returning id into v_pagamento;
  end if;

  return jsonb_build_object('venda_id', v_id, 'pagamento_id', v_pagamento);
end;
$$;

-- Aprova o orçamento: vira venda (VEN-AAAA-NNNN) com os mesmos itens, baixa o estoque e marca o orçamento.
create or replace function public.aprovar_orcamento(p_orcamento uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orcamento;
  v_itens jsonb;
  v_venda uuid;
begin
  select * into o from public.orcamento where id = p_orcamento and arquivado_em is null;
  if not found or not public.perfil_entre(o.empresa_id, array['administrador', 'gerente', 'vendedor']::public.perfil_empresa[]) then
    raise exception 'Orçamento não encontrado.' using errcode = '42501';
  end if;
  if not o.atual then
    raise exception 'Só a revisão atual pode ser aprovada.';
  end if;
  if o.status not in ('rascunho', 'enviado') then
    raise exception 'Este orçamento não pode mais ser aprovado.';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('produto_id', i.produto_id, 'descricao', i.descricao, 'quantidade', i.quantidade,
           'preco_unitario_centavos', i.preco_unitario_centavos, 'brinde', i.brinde) order by i.ordem), '[]'::jsonb)
    into v_itens
    from public.orcamento_item i where i.orcamento_id = o.id and i.arquivado_em is null;
  if jsonb_array_length(v_itens) = 0 then
    raise exception 'O orçamento está sem itens.';
  end if;

  v_venda := public.criar_venda_interna(o.empresa_id, o.cliente_id, o.id, v_itens, o.desconto_tipo, o.desconto_centavos, o.desconto_pct,
                                        o.frete_centavos, o.frete_cortesia, coalesce(o.forma_pagamento, 'pix'), o.parcelas, o.observacoes_cliente);

  perform set_config('app.sistema', '1', true);
  update public.orcamento set status = 'aprovado', aprovado_em = now(), venda_id = v_venda where id = o.id;
  perform set_config('app.sistema', '', true);
  return v_venda;
end;
$$;

-- Plano de recebimento combinado (parcelas previstas, opcional).
create or replace function public.definir_plano_pagamento(p_venda uuid, p_forma text, p_parcelas integer, p_previstas jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.venda;
  v_item jsonb;
  v_n integer := 0;
begin
  select * into v from public.venda where id = p_venda;
  if not found or not public.perfil_entre(v.empresa_id, array['administrador', 'gerente', 'vendedor', 'financeiro']::public.perfil_empresa[]) then
    raise exception 'Venda não encontrada.' using errcode = '42501';
  end if;
  if v.status = 'cancelada' then
    raise exception 'Venda cancelada não tem plano de pagamento.';
  end if;
  perform set_config('app.sistema', '1', true);
  update public.venda set forma_pagamento = p_forma, parcelas = greatest(1, least(coalesce(p_parcelas, 1), 12)) where id = p_venda;
  perform set_config('app.sistema', '', true);

  update public.parcela_prevista set arquivado_em = now() where venda_id = p_venda and arquivado_em is null;
  for v_item in select * from jsonb_array_elements(coalesce(p_previstas, '[]'::jsonb)) loop
    v_n := v_n + 1;
    insert into public.parcela_prevista (empresa_id, venda_id, numero, vencimento, valor_centavos, forma)
    values (v.empresa_id, p_venda, v_n, (v_item ->> 'vencimento')::date, (v_item ->> 'valor')::integer, v_item ->> 'forma');
  end loop;
end;
$$;

create or replace function public.estornar_pagamento(p_pagamento uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.pagamento;
  l public.lancamento_caixa;
  v_hoje date := public.hoje_sp();
begin
  select * into p from public.pagamento where id = p_pagamento;
  if not found or not public.perfil_entre(p.empresa_id, array['administrador', 'gerente', 'financeiro']::public.perfil_empresa[]) then
    raise exception 'Pagamento não encontrado.' using errcode = '42501';
  end if;
  if p.estornado then
    raise exception 'Este pagamento já foi estornado.';
  end if;
  if coalesce(length(trim(p_motivo)), 0) < 3 then
    raise exception 'Informe o motivo do estorno.';
  end if;

  perform set_config('app.sistema', '1', true);
  update public.pagamento set estornado = true, estornado_em = now(), estornado_por = auth.uid(), motivo_estorno = trim(p_motivo)
   where id = p.id;

  -- Lança o estorno no caixa: o que já entrou sai hoje; o previsto sai na mesma data.
  for l in select * from public.lancamento_caixa where pagamento_id = p.id and estorno_de is null and arquivado_em is null loop
    insert into public.lancamento_caixa (empresa_id, tipo, categoria_id, descricao, valor_centavos, data, forma, venda_id, pagamento_id, estorno_de, automatico)
    values (l.empresa_id, 'receita', l.categoria_id, 'Estorno · ' || l.descricao, -l.valor_centavos, greatest(l.data, v_hoje),
            l.forma, l.venda_id, p.id, l.id, true);
  end loop;
  -- Recibo do pagamento estornado deixa de valer (fica arquivado, nunca apagado).
  update public.recibo set arquivado_em = now() where pagamento_id = p.id and arquivado_em is null;
  perform set_config('app.sistema', '', true);

  perform public.recalcular_venda(p.venda_id);
end;
$$;

create or replace function public.quitar_venda(p_venda uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.venda;
begin
  select * into v from public.venda where id = p_venda;
  if not found or not public.perfil_entre(v.empresa_id, array['administrador', 'gerente']::public.perfil_empresa[]) then
    raise exception 'Só Administrador e Gerente marcam uma venda como quitada.' using errcode = '42501';
  end if;
  if v.saldo_centavos > 0 and coalesce(length(trim(p_motivo)), 0) < 3 then
    raise exception 'Ainda há saldo. Informe o motivo (ex.: desconto concedido).';
  end if;
  perform set_config('app.sistema', '1', true);
  update public.venda set quitado_manual = true, motivo_quitacao = nullif(trim(p_motivo), '') where id = p_venda;
  perform set_config('app.sistema', '', true);
  perform public.recalcular_venda(p_venda);
end;
$$;

-- Cancela a venda: devolve os produtos ao estoque e, se houver, lança a devolução de dinheiro no caixa.
create or replace function public.cancelar_venda(p_venda uuid, p_motivo text, p_devolucao integer, p_forma text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.venda;
  it public.venda_item;
  v_categoria uuid;
begin
  select * into v from public.venda where id = p_venda for update;
  if not found or not public.perfil_entre(v.empresa_id, array['administrador', 'gerente']::public.perfil_empresa[]) then
    raise exception 'Só Administrador e Gerente cancelam vendas.' using errcode = '42501';
  end if;
  if v.status = 'cancelada' then
    raise exception 'Esta venda já está cancelada.';
  end if;
  if coalesce(length(trim(p_motivo)), 0) < 3 then
    raise exception 'Informe o motivo do cancelamento.';
  end if;
  if coalesce(p_devolucao, 0) < 0 then
    raise exception 'O valor devolvido não pode ser negativo.';
  end if;
  if coalesce(p_devolucao, 0) > v.valor_pago_centavos then
    raise exception 'A devolução passa do que o cliente pagou.';
  end if;

  for it in select * from public.venda_item where venda_id = v.id and produto_id is not null loop
    perform public.aplicar_movimento(it.produto_id, 'cancelamento', it.quantidade, 'Cancelamento ' || v.numero, v.id, true);
  end loop;

  perform set_config('app.sistema', '1', true);
  update public.venda set status = 'cancelada', motivo_cancelamento = trim(p_motivo), devolvido_centavos = coalesce(p_devolucao, 0),
         cancelado_em = now()
   where id = v.id;
  update public.parcela_prevista set arquivado_em = now() where venda_id = v.id and arquivado_em is null;

  if coalesce(p_devolucao, 0) > 0 then
    select c.id into v_categoria from public.categoria_caixa c
     where c.empresa_id = v.empresa_id and c.sistema = 'devolucao' and c.arquivado_em is null limit 1;
    insert into public.lancamento_caixa (empresa_id, tipo, categoria_id, descricao, valor_centavos, data, forma, venda_id, automatico)
    values (v.empresa_id, 'despesa', v_categoria, v.numero || ' · devolução por cancelamento', p_devolucao, public.hoje_sp(), p_forma, v.id, true);
  end if;
  perform set_config('app.sistema', '', true);
end;
$$;

create or replace function public.fechar_mes(p_empresa uuid, p_competencia date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mes date := date_trunc('month', p_competencia)::date;
begin
  if not public.pode_ver_caixa(p_empresa) then
    raise exception 'Sem permissão para fechar o caixa.' using errcode = '42501';
  end if;
  if v_mes >= date_trunc('month', public.hoje_sp())::date then
    raise exception 'Só meses que já terminaram podem ser fechados.';
  end if;
  insert into public.caixa_fechamento (empresa_id, competencia, fechado, fechado_em, fechado_por)
  values (p_empresa, v_mes, true, now(), auth.uid())
  on conflict (empresa_id, competencia) do update set fechado = true, fechado_em = now(), fechado_por = auth.uid(),
    reaberto_em = null, reaberto_por = null, motivo_reabertura = null;
end;
$$;

create or replace function public.reabrir_mes(p_empresa uuid, p_competencia date, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.eh_admin_em(p_empresa) then
    raise exception 'Só o Administrador reabre um mês fechado.' using errcode = '42501';
  end if;
  if coalesce(length(trim(p_motivo)), 0) < 3 then
    raise exception 'Informe o motivo da reabertura.';
  end if;
  update public.caixa_fechamento set fechado = false, reaberto_em = now(), reaberto_por = auth.uid(), motivo_reabertura = trim(p_motivo)
   where empresa_id = p_empresa and competencia = date_trunc('month', p_competencia)::date;
end;
$$;

-- Números do painel, calculados no banco.
create or replace function public.resumo_painel(p_empresa uuid, p_inicio date, p_fim date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_caixa boolean := public.pode_ver_caixa(p_empresa);
  v_hoje date := public.hoje_sp();
  v_vendas integer;
  v_faturado bigint;
  v_itens bigint;
  v_custo bigint;
  v_recebido bigint;
  v_despesas bigint;
  v_a_receber bigint;
  v_cartao_futuro bigint;
  v_enviados integer;
  v_aprovados integer;
begin
  if not public.pode_ver_valores(p_empresa) then
    raise exception 'Sem acesso aos números desta empresa.' using errcode = '42501';
  end if;

  select count(*), coalesce(sum(v.valor_total_centavos), 0), coalesce(sum(v.quantidade_itens), 0)
    into v_vendas, v_faturado, v_itens
    from public.venda v
   where v.empresa_id = p_empresa and v.arquivado_em is null and v.status <> 'cancelada'
     and (v.criado_em at time zone 'America/Sao_Paulo')::date between p_inicio and p_fim;

  select coalesce(sum(greatest(v.saldo_centavos, 0)), 0) into v_a_receber
    from public.venda v
   where v.empresa_id = p_empresa and v.arquivado_em is null and v.status <> 'cancelada' and v.status_financeiro <> 'quitado';

  select count(distinct o.numero) filter (where o.enviado_em is not null or o.status in ('enviado', 'aprovado', 'recusado')),
         count(distinct o.numero) filter (where o.status = 'aprovado')
    into v_enviados, v_aprovados
    from public.orcamento o
   where o.empresa_id = p_empresa and o.arquivado_em is null
     and (coalesce(o.enviado_em, o.aprovado_em, o.criado_em) at time zone 'America/Sao_Paulo')::date between p_inicio and p_fim;

  if v_caixa then
    select coalesce(sum(l.valor_centavos) filter (where l.tipo = 'receita'), 0),
           coalesce(sum(l.valor_centavos) filter (where l.tipo = 'despesa'), 0)
      into v_recebido, v_despesas
      from public.lancamento_caixa l
     where l.empresa_id = p_empresa and l.arquivado_em is null and l.data between p_inicio and p_fim;

    select coalesce(sum(l.valor_centavos), 0) into v_cartao_futuro
      from public.lancamento_caixa l
     where l.empresa_id = p_empresa and l.arquivado_em is null and l.tipo = 'receita' and l.data > v_hoje;

    select coalesce(sum(i.quantidade::bigint * i.custo_unitario_centavos), 0) into v_custo
      from public.venda_item i join public.venda v on v.id = i.venda_id
     where v.empresa_id = p_empresa and v.arquivado_em is null and v.status <> 'cancelada'
       and (v.criado_em at time zone 'America/Sao_Paulo')::date between p_inicio and p_fim;
  end if;

  return jsonb_build_object(
    'vendas', v_vendas,
    'faturado_centavos', v_faturado,
    'itens', v_itens,
    'ticket_medio_centavos', case when v_vendas > 0 then round(v_faturado::numeric / v_vendas) end,
    'a_receber_centavos', v_a_receber,
    'cartao_a_receber_centavos', v_cartao_futuro,
    'recebido_centavos', v_recebido,
    'despesas_centavos', v_despesas,
    'saldo_caixa_centavos', case when v_caixa then v_recebido - v_despesas end,
    'lucro_bruto_centavos', case when v_caixa then v_faturado - v_custo end,
    'orcamentos_enviados', v_enviados,
    'orcamentos_aprovados', v_aprovados,
    'conversao_pct', case when v_enviados > 0 then round(v_aprovados * 100.0 / v_enviados, 1) end
  );
end;
$$;

-- Mais vendidos e parados no período (para decidir promoções).
create or replace function public.giro_produtos(p_empresa uuid, p_inicio date, p_fim date)
returns table (produto_id uuid, codigo text, nome text, categoria text, estoque integer, preco_centavos integer, foto_path text,
               quantidade bigint, faturado_centavos bigint, ultima_venda timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.codigo, p.nome, p.categoria, p.estoque, p.preco_centavos, p.foto_path,
         coalesce(sum(i.quantidade) filter (where not i.brinde and (v.criado_em at time zone 'America/Sao_Paulo')::date between p_inicio and p_fim), 0),
         coalesce(sum(i.quantidade::bigint * i.preco_unitario_centavos) filter (where (v.criado_em at time zone 'America/Sao_Paulo')::date between p_inicio and p_fim), 0),
         max(v.criado_em)
    from public.produto p
    left join public.venda_item i on i.produto_id = p.id
    left join public.venda v on v.id = i.venda_id and v.status <> 'cancelada' and v.arquivado_em is null
   where p.empresa_id = p_empresa and p.arquivado_em is null and p.ativo and public.tem_acesso(p_empresa)
   group by p.id;
$$;

-- Margem por produto vendido (só quem vê custo).
create or replace function public.margem_vendas(p_empresa uuid, p_inicio date, p_fim date)
returns table (produto_id uuid, codigo text, descricao text, quantidade bigint, receita_centavos bigint, custo_centavos bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.pode_ver_custo(p_empresa) then
    raise exception 'Sem acesso aos custos.' using errcode = '42501';
  end if;
  return query
  select i.produto_id, max(i.codigo), max(i.descricao), sum(i.quantidade)::bigint,
         sum(i.quantidade::bigint * i.preco_unitario_centavos)::bigint, sum(i.quantidade::bigint * i.custo_unitario_centavos)::bigint
    from public.venda_item i join public.venda v on v.id = i.venda_id
   where v.empresa_id = p_empresa and v.status <> 'cancelada' and v.arquivado_em is null
     and (v.criado_em at time zone 'America/Sao_Paulo')::date between p_inicio and p_fim
   group by i.produto_id, i.descricao
   order by 5 desc;
end;
$$;

revoke execute on function public.registrar_venda(uuid, jsonb), public.aprovar_orcamento(uuid), public.definir_plano_pagamento(uuid, text, integer, jsonb),
  public.estornar_pagamento(uuid, text), public.quitar_venda(uuid, text), public.cancelar_venda(uuid, text, integer, text),
  public.fechar_mes(uuid, date), public.reabrir_mes(uuid, date, text), public.mes_fechado(uuid, date),
  public.resumo_painel(uuid, date, date), public.giro_produtos(uuid, date, date), public.margem_vendas(uuid, date, date) from public, anon;
grant execute on function public.registrar_venda(uuid, jsonb), public.aprovar_orcamento(uuid), public.definir_plano_pagamento(uuid, text, integer, jsonb),
  public.estornar_pagamento(uuid, text), public.quitar_venda(uuid, text), public.cancelar_venda(uuid, text, integer, text),
  public.fechar_mes(uuid, date), public.reabrir_mes(uuid, date, text), public.mes_fechado(uuid, date),
  public.resumo_painel(uuid, date, date), public.giro_produtos(uuid, date, date), public.margem_vendas(uuid, date, date) to authenticated;

-- ---------------------------------------------------------------------------
-- Categorias de caixa padrão (novas empresas e as que já existem)
-- ---------------------------------------------------------------------------
create or replace function public.semear_caixa(p_empresa uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.categoria_caixa where empresa_id = p_empresa) then
    return;
  end if;
  insert into public.categoria_caixa (empresa_id, nome, tipo, sistema, ordem, criado_por, atualizado_por) values
    (p_empresa, 'Vendas', 'receita', 'pagamento', 1, null, null),
    (p_empresa, 'Outras receitas', 'receita', null, 2, null, null),
    (p_empresa, 'Compra de mercadoria', 'despesa', null, 1, null, null),
    (p_empresa, 'Aluguel', 'despesa', null, 2, null, null),
    (p_empresa, 'Salários e comissões', 'despesa', null, 3, null, null),
    (p_empresa, 'Embalagens', 'despesa', null, 4, null, null),
    (p_empresa, 'Frete e entregas', 'despesa', null, 5, null, null),
    (p_empresa, 'Marketing', 'despesa', null, 6, null, null),
    (p_empresa, 'Taxas e impostos', 'despesa', null, 7, null, null),
    (p_empresa, 'Devolução ao cliente', 'despesa', 'devolucao', 8, null, null),
    (p_empresa, 'Outras despesas', 'despesa', null, 9, null, null);
end;
$$;
revoke execute on function public.semear_caixa(uuid) from public, anon, authenticated;

create or replace function public.semear_empresa_nova()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.semear_caixa(new.id);
  return new;
end;
$$;
create trigger semear after insert on public.empresa for each row execute function public.semear_empresa_nova();

select public.semear_caixa(id) from public.empresa;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.venda enable row level security;
alter table public.venda_item enable row level security;
alter table public.parcela_prevista enable row level security;
alter table public.pagamento enable row level security;
alter table public.recibo enable row level security;
alter table public.categoria_caixa enable row level security;
alter table public.lancamento_caixa enable row level security;
alter table public.caixa_fechamento enable row level security;

create policy ler on public.venda for select to authenticated using (public.pode_ver_valores(empresa_id));
create policy editar on public.venda for update to authenticated
  using (public.perfil_entre(empresa_id, array['administrador', 'gerente', 'vendedor']::public.perfil_empresa[]))
  with check (public.perfil_entre(empresa_id, array['administrador', 'gerente', 'vendedor']::public.perfil_empresa[]));

create policy ler on public.venda_item for select to authenticated using (public.pode_ver_valores(empresa_id));

create policy ler on public.parcela_prevista for select to authenticated using (public.pode_ver_valores(empresa_id));

create policy ler on public.pagamento for select to authenticated using (public.pode_ver_valores(empresa_id));
create policy criar on public.pagamento for insert to authenticated
  with check (public.pode_ver_valores(empresa_id));

create policy ler on public.recibo for select to authenticated using (public.pode_ver_valores(empresa_id));
create policy criar on public.recibo for insert to authenticated with check (public.pode_ver_valores(empresa_id));
create policy editar on public.recibo for update to authenticated
  using (public.pode_ver_valores(empresa_id)) with check (public.pode_ver_valores(empresa_id));

create policy ler on public.categoria_caixa for select to authenticated using (public.pode_ver_caixa(empresa_id));
create policy criar on public.categoria_caixa for insert to authenticated with check (public.eh_admin_em(empresa_id));
create policy editar on public.categoria_caixa for update to authenticated using (public.eh_admin_em(empresa_id)) with check (public.eh_admin_em(empresa_id));

create policy ler on public.lancamento_caixa for select to authenticated using (public.pode_ver_caixa(empresa_id));
create policy criar on public.lancamento_caixa for insert to authenticated with check (public.pode_ver_caixa(empresa_id));
create policy editar on public.lancamento_caixa for update to authenticated using (public.pode_ver_caixa(empresa_id)) with check (public.pode_ver_caixa(empresa_id));

create policy ler on public.caixa_fechamento for select to authenticated using (public.pode_ver_caixa(empresa_id));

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

-- Venda com cliente, vendedor e atraso calculado na hora (respeita as regras de leitura da venda).
create view public.venda_v with (security_invoker = true) as
  select v.*,
         c.nome as cliente_nome, c.telefone as cliente_telefone, c.email as cliente_email, c.cpf as cliente_cpf,
         u.nome as vendedor_nome,
         (v.status <> 'cancelada' and v.status_financeiro <> 'quitado' and coalesce((
            select sum(p.valor_centavos) from public.parcela_prevista p
             where p.venda_id = v.id and p.arquivado_em is null and p.vencimento < public.hoje_sp()
          ), 0) > v.valor_pago_centavos) as em_atraso,
         (select min(p.vencimento) from public.parcela_prevista p
           where p.venda_id = v.id and p.arquivado_em is null and v.status_financeiro <> 'quitado'
             and (select coalesce(sum(p2.valor_centavos), 0) from public.parcela_prevista p2
                   where p2.venda_id = v.id and p2.arquivado_em is null and p2.numero <= p.numero) > v.valor_pago_centavos) as proximo_vencimento
    from public.venda v
    left join public.cliente c on c.id = v.cliente_id
    left join public.usuario u on u.id = v.vendedor_id;

revoke all on public.venda_v from anon, public;
grant select on public.venda_v to authenticated;

-- ---------------------------------------------------------------------------
-- Storage: comprovantes e assinaturas (privados)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('comprovantes', 'comprovantes', false, 3145728, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
       ('assinaturas', 'assinaturas', false, 524288, array['image/png'])
on conflict (id) do nothing;

create policy comprovantes_ler on storage.objects for select to authenticated
  using (bucket_id in ('comprovantes', 'assinaturas') and public.pasta_com_perfil(name, array['administrador', 'gerente', 'vendedor', 'financeiro']::public.perfil_empresa[]));
create policy comprovantes_enviar on storage.objects for insert to authenticated
  with check (bucket_id in ('comprovantes', 'assinaturas') and public.pasta_com_perfil(name, array['administrador', 'gerente', 'vendedor', 'financeiro']::public.perfil_empresa[]));

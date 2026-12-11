-- VendaFácil · v1.0 — Produtos, estoque, clientes, orçamentos e catálogos.
--
-- Regras garantidas no banco:
--   * código do produto automático e sequencial por empresa (0001, 0002…);
--   * o estoque só muda por movimentação (entrada, ajuste, venda, brinde, cancelamento), que nunca é apagada;
--   * o custo do produto fica numa tabela à parte, que o Vendedor não lê;
--   * orçamento enviado fica congelado: para mudar, cria-se uma nova revisão (R2, R3…).

-- ---------------------------------------------------------------------------
-- Produtos e estoque
-- ---------------------------------------------------------------------------
create table public.produto (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresa (id),
  codigo text not null check (length(trim(codigo)) between 1 and 30),
  nome text not null check (length(trim(nome)) between 1 and 120),
  categoria text check (categoria is null or length(categoria) <= 60),
  descricao text check (descricao is null or length(descricao) <= 1000),
  preco_centavos integer not null default 0 check (preco_centavos >= 0),
  estoque integer not null default 0,
  estoque_minimo integer not null default 0 check (estoque_minimo >= 0),
  foto_path text,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid() references auth.users (id),
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid default auth.uid() references auth.users (id),
  arquivado_em timestamptz,
  unique (empresa_id, codigo)
);
create index produto_empresa_nome_idx on public.produto (empresa_id, nome);

create table public.produto_custo (
  produto_id uuid primary key references public.produto (id),
  empresa_id uuid not null references public.empresa (id),
  custo_centavos integer not null default 0 check (custo_centavos >= 0),
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid() references auth.users (id),
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid default auth.uid() references auth.users (id)
);

create table public.movimento_estoque (
  id bigint generated always as identity primary key,
  empresa_id uuid not null references public.empresa (id),
  produto_id uuid not null references public.produto (id),
  tipo text not null check (tipo in ('inicial', 'entrada', 'ajuste', 'venda', 'brinde', 'cancelamento')),
  quantidade integer not null check (quantidade <> 0),
  saldo_apos integer not null,
  motivo text check (motivo is null or length(motivo) <= 200),
  venda_id uuid,
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid() references auth.users (id)
);
create index movimento_estoque_produto_idx on public.movimento_estoque (produto_id, criado_em desc);
create index movimento_estoque_empresa_idx on public.movimento_estoque (empresa_id, criado_em desc);

-- Código automático: o maior código numérico da empresa + 1, com 4 dígitos.
create or replace function public.preparar_produto()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_estoque integer;
begin
  if tg_op = 'INSERT' then
    if coalesce(trim(new.codigo), '') = '' then
      perform pg_advisory_xact_lock(hashtext('produto:' || new.empresa_id::text));
      select lpad((coalesce(max(p.codigo::bigint), 0) + 1)::text, 4, '0') into new.codigo
        from public.produto p where p.empresa_id = new.empresa_id and p.codigo ~ '^\d{1,15}$';
    end if;
    new.codigo := upper(trim(new.codigo));
    -- O estoque inicial entra pela movimentação (gatilho depois da inclusão).
    if not public.eh_sistema() then
      perform set_config('app.estoque_inicial', greatest(new.estoque, 0)::text, true);
      new.estoque := 0;
    end if;
    return new;
  end if;

  if new.estoque is distinct from old.estoque and not public.eh_sistema() then
    raise exception 'O estoque só muda por entrada ou ajuste de estoque.' using errcode = '42501';
  end if;
  new.codigo := upper(trim(new.codigo));
  return new;
end;
$$;

-- Aplica uma movimentação: trava o produto, confere o saldo e grava o histórico.
create or replace function public.aplicar_movimento(p_produto uuid, p_tipo text, p_quantidade integer, p_motivo text, p_venda uuid default null, p_permite_negativo boolean default false)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.produto;
  v_saldo integer;
  v_antes text := coalesce(current_setting('app.sistema', true), '');
begin
  select * into p from public.produto where id = p_produto for update;
  if not found then
    raise exception 'Produto não encontrado.';
  end if;
  if p_quantidade = 0 then
    return p.estoque;
  end if;
  v_saldo := p.estoque + p_quantidade;
  if v_saldo < 0 and not p_permite_negativo then
    raise exception 'Estoque insuficiente de % (%): disponível %.', p.nome, p.codigo, p.estoque using errcode = 'P0001';
  end if;

  perform set_config('app.sistema', '1', true);
  update public.produto set estoque = v_saldo where id = p.id;
  insert into public.movimento_estoque (empresa_id, produto_id, tipo, quantidade, saldo_apos, motivo, venda_id)
  values (p.empresa_id, p.id, p_tipo, p_quantidade, v_saldo, nullif(trim(coalesce(p_motivo, '')), ''), p_venda);
  perform set_config('app.sistema', v_antes, true);
  return v_saldo;
end;
$$;
revoke execute on function public.aplicar_movimento(uuid, text, integer, text, uuid, boolean) from public, anon, authenticated;

create or replace function public.estoque_inicial_produto()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inicial integer := coalesce(nullif(current_setting('app.estoque_inicial', true), ''), '0')::integer;
begin
  perform set_config('app.estoque_inicial', '', true);
  if v_inicial > 0 then
    perform public.aplicar_movimento(new.id, 'inicial', v_inicial, 'Estoque inicial');
  end if;
  insert into public.produto_custo (produto_id, empresa_id, custo_centavos) values (new.id, new.empresa_id, 0)
  on conflict (produto_id) do nothing;
  return new;
end;
$$;

-- Entrada de mercadoria ou ajuste (inventário, perda, troca).
create or replace function public.movimentar_estoque(p_produto uuid, p_tipo text, p_quantidade integer, p_motivo text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_empresa uuid;
begin
  select empresa_id into v_empresa from public.produto where id = p_produto and arquivado_em is null;
  if v_empresa is null or not public.perfil_entre(v_empresa, array['administrador', 'gerente', 'estoque']::public.perfil_empresa[]) then
    raise exception 'Produto não encontrado.' using errcode = '42501';
  end if;
  if p_tipo not in ('entrada', 'ajuste') then
    raise exception 'Tipo de movimentação inválido.';
  end if;
  if p_tipo = 'entrada' and p_quantidade <= 0 then
    raise exception 'A entrada precisa de uma quantidade maior que zero.';
  end if;
  if p_tipo = 'ajuste' and coalesce(length(trim(p_motivo)), 0) < 3 then
    raise exception 'Informe o motivo do ajuste (ex.: inventário, avaria, troca).';
  end if;
  return public.aplicar_movimento(p_produto, p_tipo, p_quantidade, coalesce(nullif(trim(p_motivo), ''), 'Entrada de mercadoria'));
end;
$$;

create or replace function public.proteger_custo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.produto p where p.id = new.produto_id and p.empresa_id = new.empresa_id) then
    raise exception 'Produto de outra empresa.';
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Clientes
-- ---------------------------------------------------------------------------
create table public.cliente (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresa (id),
  nome text not null check (length(trim(nome)) > 0),
  cpf text check (cpf is null or cpf ~ '^\d{11}$'),
  data_nascimento date,
  telefone text,
  email text,
  instagram text,
  cep text check (cep is null or cep ~ '^\d{8}$'),
  logradouro text,
  numero text,
  complemento text,
  bairro text,
  cidade text,
  uf char(2),
  observacoes text,
  consentimento_lgpd boolean not null default false,
  consentimento_em timestamptz,
  anonimizado_em timestamptz,
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid() references auth.users (id),
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid default auth.uid() references auth.users (id),
  arquivado_em timestamptz
);
-- CPF único por empresa (o mesmo cliente pode existir em duas empresas diferentes).
create unique index cliente_cpf_unico on public.cliente (empresa_id, cpf) where cpf is not null;
create index cliente_empresa_nome_idx on public.cliente (empresa_id, nome);

-- ---------------------------------------------------------------------------
-- Orçamentos
-- ---------------------------------------------------------------------------
create table public.orcamento (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresa (id),
  numero text not null,
  revisao integer not null default 1 check (revisao >= 1),
  atual boolean not null default true,
  origem_id uuid references public.orcamento (id),
  cliente_id uuid not null references public.cliente (id),
  validade date,
  status text not null default 'rascunho' check (status in ('rascunho', 'enviado', 'aprovado', 'recusado')),
  motivo_recusa text,
  enviado_em timestamptz,
  aprovado_em timestamptz,
  venda_id uuid,
  desconto_tipo text not null default 'reais' check (desconto_tipo in ('reais', 'pct')),
  desconto_centavos integer not null default 0 check (desconto_centavos >= 0),
  desconto_pct numeric(5, 2) not null default 0 check (desconto_pct >= 0 and desconto_pct <= 100),
  frete_centavos integer not null default 0 check (frete_centavos >= 0),
  frete_cortesia boolean not null default false,
  forma_pagamento text check (forma_pagamento is null or forma_pagamento in ('pix', 'credito', 'debito', 'dinheiro', 'transferencia', 'a_prazo')),
  parcelas integer not null default 1 check (parcelas between 1 and 12),
  observacoes_cliente text,
  observacoes_internas text,
  -- Calculados pelo banco (gatilho calcular_orcamento).
  quantidade_itens integer not null default 0,
  subtotal_centavos integer not null default 0,
  desconto_aplicado_centavos integer not null default 0,
  frete_cobrado_centavos integer not null default 0,
  valor_total_centavos integer not null default 0,
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid() references auth.users (id),
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid default auth.uid() references auth.users (id),
  arquivado_em timestamptz,
  unique (empresa_id, numero, revisao)
);
create index orcamento_empresa_idx on public.orcamento (empresa_id, atual, criado_em desc);
create index orcamento_cliente_idx on public.orcamento (cliente_id);

create table public.orcamento_item (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresa (id),
  orcamento_id uuid not null references public.orcamento (id),
  produto_id uuid references public.produto (id),
  codigo text,
  descricao text not null check (length(trim(descricao)) > 0),
  quantidade integer not null check (quantidade > 0),
  preco_unitario_centavos integer not null default 0 check (preco_unitario_centavos >= 0),
  brinde boolean not null default false,
  ordem integer not null default 0,
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid() references auth.users (id),
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid default auth.uid() references auth.users (id),
  arquivado_em timestamptz
);
create index orcamento_item_orcamento_idx on public.orcamento_item (orcamento_id, ordem);

-- Cálculo (espelhado em src/lib/calculos.ts, com os mesmos testes). Inteiros em centavos.
-- subtotal = soma dos itens que não são brinde; desconto limitado ao subtotal; frete cortesia não é cobrado.
create or replace function public.calcular_orcamento()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_subtotal numeric;
  v_qtd integer;
  v_desconto numeric;
  v_frete integer;
begin
  if tg_op = 'UPDATE' and old.status <> 'rascunho' then
    return new;
  end if;

  select coalesce(sum(case when i.brinde then 0 else i.quantidade * i.preco_unitario_centavos end), 0), coalesce(sum(i.quantidade), 0)
    into v_subtotal, v_qtd
    from public.orcamento_item i
   where i.orcamento_id = new.id and i.arquivado_em is null;

  if new.desconto_tipo = 'pct' then
    v_desconto := round(v_subtotal * round(new.desconto_pct * 100) / 10000);
  else
    v_desconto := new.desconto_centavos;
  end if;
  v_desconto := least(v_desconto, v_subtotal);
  v_frete := case when new.frete_cortesia then 0 else new.frete_centavos end;

  new.quantidade_itens := v_qtd;
  new.subtotal_centavos := v_subtotal;
  new.desconto_aplicado_centavos := v_desconto;
  new.frete_cobrado_centavos := v_frete;
  new.valor_total_centavos := v_subtotal - v_desconto + v_frete;
  if new.forma_pagamento is distinct from 'credito' and new.forma_pagamento is distinct from 'a_prazo' then
    new.parcelas := 1;
  end if;
  return new;
end;
$$;

create or replace function public.recalcular_orcamento_dos_itens()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.orcamento set atualizado_em = now()
   where id = coalesce(new.orcamento_id, old.orcamento_id) and status = 'rascunho';
  return coalesce(new, old);
end;
$$;

create or replace function public.proteger_item_orcamento()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
  pr public.produto;
begin
  select o.status into v_status from public.orcamento o where o.id = coalesce(new.orcamento_id, old.orcamento_id);
  if v_status is distinct from 'rascunho' and coalesce(current_setting('app.copiando', true), '') <> '1' then
    raise exception 'Este orçamento já foi enviado e está congelado. Crie uma nova revisão para alterar.' using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  if tg_op = 'UPDATE' and new.orcamento_id is distinct from old.orcamento_id then
    raise exception 'Não é possível mover itens entre orçamentos.';
  end if;
  if not exists (select 1 from public.orcamento o where o.id = new.orcamento_id and o.empresa_id = new.empresa_id) then
    raise exception 'Orçamento de outra empresa.';
  end if;
  if new.produto_id is not null and (tg_op = 'INSERT' or new.produto_id is distinct from old.produto_id) then
    select * into pr from public.produto p where p.id = new.produto_id and p.empresa_id = new.empresa_id;
    if not found then
      raise exception 'Produto não encontrado nesta empresa.';
    end if;
    new.codigo := pr.codigo;
    if coalesce(trim(new.descricao), '') = '' then
      new.descricao := pr.nome;
    end if;
  end if;
  return new;
end;
$$;

-- Orçamento fora do rascunho: só mudam status e marcações de revisão.
create or replace function public.proteger_orcamento()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_livres text[] := array['status', 'motivo_recusa', 'enviado_em', 'aprovado_em', 'venda_id', 'atual', 'arquivado_em',
                           'atualizado_em', 'atualizado_por', 'observacoes_internas'];
begin
  if new.empresa_id is distinct from old.empresa_id or new.numero is distinct from old.numero
     or new.revisao is distinct from old.revisao then
    raise exception 'Número, revisão e empresa do orçamento não mudam.';
  end if;

  if old.status <> 'rascunho' and coalesce(current_setting('app.copiando', true), '') <> '1'
     and (to_jsonb(new) - v_livres) <> (to_jsonb(old) - v_livres) then
    raise exception 'Este orçamento já foi enviado e está congelado. Crie uma nova revisão para alterar.' using errcode = '42501';
  end if;

  if old.status = 'aprovado' and new.status <> 'aprovado' then
    raise exception 'Orçamento aprovado não volta de status.' using errcode = '42501';
  end if;
  if new.status = 'aprovado' and old.status <> 'aprovado' and not public.eh_sistema() then
    raise exception 'Use "Aprovar e gerar venda" para aprovar.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function public.preparar_orcamento_novo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(current_setting('app.copiando', true), '') <> '1' then
    new.validade := coalesce(new.validade, public.hoje_sp() + coalesce((select e.validade_orcamento_dias from public.empresa e where e.id = new.empresa_id), 7));
    new.status := 'rascunho';
    new.venda_id := null;
  end if;
  if not exists (select 1 from public.cliente c where c.id = new.cliente_id and c.empresa_id = new.empresa_id) then
    raise exception 'Cliente não encontrado nesta empresa.';
  end if;
  return new;
end;
$$;

create or replace function public.conferir_cliente_orcamento()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.cliente_id is distinct from old.cliente_id
     and not exists (select 1 from public.cliente c where c.id = new.cliente_id and c.empresa_id = new.empresa_id) then
    raise exception 'Cliente de outra empresa.';
  end if;
  return new;
end;
$$;

-- Cria uma revisão nova (R+1) ou um orçamento novo (duplicar), copiando os itens.
create or replace function public.copiar_orcamento(p_origem uuid, p_novo_numero boolean default false)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orcamento;
  v_id uuid := gen_random_uuid();
  v_numero text;
  v_revisao integer;
begin
  select * into o from public.orcamento where id = p_origem and arquivado_em is null;
  if not found or not public.perfil_entre(o.empresa_id, array['administrador', 'gerente', 'vendedor']::public.perfil_empresa[]) then
    raise exception 'Orçamento não encontrado.' using errcode = '42501';
  end if;

  if p_novo_numero then
    v_numero := public.proximo_numero(o.empresa_id, 'ORC');
    v_revisao := 1;
  else
    if exists (select 1 from public.orcamento where empresa_id = o.empresa_id and numero = o.numero and status = 'aprovado') then
      raise exception 'Este orçamento já virou venda. Use "Duplicar" para fazer um novo.';
    end if;
    v_numero := o.numero;
    select max(revisao) + 1 into v_revisao from public.orcamento where empresa_id = o.empresa_id and numero = o.numero;
  end if;

  perform set_config('app.copiando', '1', true);
  if not p_novo_numero then
    update public.orcamento set atual = false where empresa_id = o.empresa_id and numero = o.numero and atual;
  end if;

  insert into public.orcamento (
    id, empresa_id, numero, revisao, atual, origem_id, cliente_id, validade, status, desconto_tipo, desconto_centavos, desconto_pct,
    frete_centavos, frete_cortesia, forma_pagamento, parcelas, observacoes_cliente, observacoes_internas
  ) values (
    v_id, o.empresa_id, v_numero, v_revisao, true, o.id, o.cliente_id,
    public.hoje_sp() + coalesce((select e.validade_orcamento_dias from public.empresa e where e.id = o.empresa_id), 7),
    'rascunho', o.desconto_tipo, o.desconto_centavos, o.desconto_pct, o.frete_centavos, o.frete_cortesia, o.forma_pagamento,
    o.parcelas, o.observacoes_cliente, o.observacoes_internas
  );

  insert into public.orcamento_item (empresa_id, orcamento_id, produto_id, codigo, descricao, quantidade, preco_unitario_centavos, brinde, ordem)
  select i.empresa_id, v_id, i.produto_id, i.codigo, i.descricao, i.quantidade, i.preco_unitario_centavos, i.brinde, i.ordem
    from public.orcamento_item i
   where i.orcamento_id = o.id and i.arquivado_em is null;

  perform set_config('app.copiando', '', true);
  update public.orcamento set atualizado_em = now() where id = v_id;
  return v_id;
end;
$$;

-- "Atualizar preços": traz o preço atual dos produtos para os itens de um rascunho.
create or replace function public.atualizar_precos_orcamento(p_orcamento uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orcamento;
begin
  select * into o from public.orcamento where id = p_orcamento;
  if not found or not public.perfil_entre(o.empresa_id, array['administrador', 'gerente', 'vendedor']::public.perfil_empresa[]) then
    raise exception 'Orçamento não encontrado.' using errcode = '42501';
  end if;
  if o.status <> 'rascunho' then
    raise exception 'Só rascunhos podem ter os preços atualizados.';
  end if;
  update public.orcamento_item i set preco_unitario_centavos = p.preco_centavos
    from public.produto p
   where i.orcamento_id = o.id and p.id = i.produto_id and not i.brinde and i.preco_unitario_centavos <> p.preco_centavos;
  update public.orcamento set atualizado_em = now() where id = o.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Catálogos (PDF com fotos e preços para mandar ao cliente)
-- ---------------------------------------------------------------------------
create table public.catalogo (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresa (id),
  nome text not null check (length(trim(nome)) between 1 and 80),
  subtitulo text check (subtitulo is null or length(subtitulo) <= 160),
  mostrar_precos boolean not null default true,
  mostrar_codigos boolean not null default true,
  produto_ids uuid[] not null default '{}',
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid() references auth.users (id),
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid default auth.uid() references auth.users (id),
  arquivado_em timestamptz
);
create index catalogo_empresa_idx on public.catalogo (empresa_id);

-- ---------------------------------------------------------------------------
-- Gatilhos
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['produto', 'produto_custo', 'cliente', 'orcamento', 'orcamento_item', 'catalogo']
  loop
    execute format('create trigger carimbar before update on public.%I for each row execute function public.carimbar_alteracao()', t);
    execute format('create trigger travar_empresa before update on public.%I for each row execute function public.travar_empresa()', t);
    execute format('create trigger auditar after insert or update or delete on public.%I for each row execute function public.registrar_auditoria()', t);
  end loop;
end;
$$;

create trigger a_preparar before insert or update on public.produto for each row execute function public.preparar_produto();
create trigger estoque_inicial after insert on public.produto for each row execute function public.estoque_inicial_produto();
create trigger proteger before insert or update on public.produto_custo for each row execute function public.proteger_custo();

create trigger a_preparar before insert on public.orcamento for each row execute function public.preparar_orcamento_novo();
create trigger b_proteger before update on public.orcamento for each row execute function public.proteger_orcamento();
create trigger b_cliente before update on public.orcamento for each row execute function public.conferir_cliente_orcamento();
create trigger c_calcular before insert or update on public.orcamento for each row execute function public.calcular_orcamento();

create trigger proteger before insert or update or delete on public.orcamento_item for each row execute function public.proteger_item_orcamento();
create trigger recalcular after insert or update or delete on public.orcamento_item for each row execute function public.recalcular_orcamento_dos_itens();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.produto enable row level security;
alter table public.produto_custo enable row level security;
alter table public.movimento_estoque enable row level security;
alter table public.cliente enable row level security;
alter table public.orcamento enable row level security;
alter table public.orcamento_item enable row level security;
alter table public.catalogo enable row level security;

-- Produtos: todos da empresa veem; Administrador, Gerente e Estoquista cadastram.
create policy ler on public.produto for select to authenticated using (public.tem_acesso(empresa_id));
create policy criar on public.produto for insert to authenticated
  with check (public.perfil_entre(empresa_id, array['administrador', 'gerente', 'estoque']::public.perfil_empresa[]));
create policy editar on public.produto for update to authenticated
  using (public.perfil_entre(empresa_id, array['administrador', 'gerente', 'estoque']::public.perfil_empresa[]))
  with check (public.perfil_entre(empresa_id, array['administrador', 'gerente', 'estoque']::public.perfil_empresa[]));

create policy ler on public.produto_custo for select to authenticated using (public.pode_ver_custo(empresa_id));
create policy criar on public.produto_custo for insert to authenticated
  with check (public.perfil_entre(empresa_id, array['administrador', 'gerente', 'estoque']::public.perfil_empresa[]));
create policy editar on public.produto_custo for update to authenticated
  using (public.perfil_entre(empresa_id, array['administrador', 'gerente', 'estoque']::public.perfil_empresa[]))
  with check (public.perfil_entre(empresa_id, array['administrador', 'gerente', 'estoque']::public.perfil_empresa[]));

create policy ler on public.movimento_estoque for select to authenticated using (public.tem_acesso(empresa_id));

-- Clientes: o Estoquista não vê; Financeiro só consulta.
create policy ler on public.cliente for select to authenticated using (public.pode_ver_valores(empresa_id));
create policy criar on public.cliente for insert to authenticated
  with check (public.perfil_entre(empresa_id, array['administrador', 'gerente', 'vendedor']::public.perfil_empresa[]));
create policy editar on public.cliente for update to authenticated
  using (public.perfil_entre(empresa_id, array['administrador', 'gerente', 'vendedor']::public.perfil_empresa[]))
  with check (public.perfil_entre(empresa_id, array['administrador', 'gerente', 'vendedor']::public.perfil_empresa[]));

create policy ler on public.orcamento for select to authenticated using (public.pode_ver_valores(empresa_id));
create policy criar on public.orcamento for insert to authenticated
  with check (public.perfil_entre(empresa_id, array['administrador', 'gerente', 'vendedor']::public.perfil_empresa[]));
create policy editar on public.orcamento for update to authenticated
  using (public.perfil_entre(empresa_id, array['administrador', 'gerente', 'vendedor']::public.perfil_empresa[]))
  with check (public.perfil_entre(empresa_id, array['administrador', 'gerente', 'vendedor']::public.perfil_empresa[]));

create policy ler on public.orcamento_item for select to authenticated using (public.pode_ver_valores(empresa_id));
create policy criar on public.orcamento_item for insert to authenticated
  with check (public.perfil_entre(empresa_id, array['administrador', 'gerente', 'vendedor']::public.perfil_empresa[]));
create policy editar on public.orcamento_item for update to authenticated
  using (public.perfil_entre(empresa_id, array['administrador', 'gerente', 'vendedor']::public.perfil_empresa[]))
  with check (public.perfil_entre(empresa_id, array['administrador', 'gerente', 'vendedor']::public.perfil_empresa[]));
-- Linhas de rascunho podem ser removidas (o gatilho recusa se o orçamento já foi enviado).
create policy remover on public.orcamento_item for delete to authenticated
  using (public.perfil_entre(empresa_id, array['administrador', 'gerente', 'vendedor']::public.perfil_empresa[]));

create policy ler on public.catalogo for select to authenticated using (public.tem_acesso(empresa_id));
create policy criar on public.catalogo for insert to authenticated with check (public.tem_acesso(empresa_id) and public.perfil_em(empresa_id) <> 'financeiro');
create policy editar on public.catalogo for update to authenticated
  using (public.tem_acesso(empresa_id) and public.perfil_em(empresa_id) <> 'financeiro')
  with check (public.tem_acesso(empresa_id) and public.perfil_em(empresa_id) <> 'financeiro');

revoke all on public.produto, public.produto_custo, public.movimento_estoque, public.cliente, public.orcamento,
  public.orcamento_item, public.catalogo from anon;
revoke delete on public.produto, public.produto_custo, public.cliente, public.orcamento, public.catalogo from authenticated;
revoke insert, update, delete on public.movimento_estoque from authenticated;

revoke execute on function public.copiar_orcamento(uuid, boolean), public.atualizar_precos_orcamento(uuid),
  public.movimentar_estoque(uuid, text, integer, text) from public, anon;
grant execute on function public.copiar_orcamento(uuid, boolean), public.atualizar_precos_orcamento(uuid),
  public.movimentar_estoque(uuid, text, integer, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Storage: fotos dos produtos (públicas: vão no catálogo e no orçamento). Pasta = id da empresa.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('produtos', 'produtos', true, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy produtos_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'produtos' and public.pasta_com_perfil(name, array['administrador', 'gerente', 'estoque']::public.perfil_empresa[]));
create policy produtos_trocar on storage.objects for update to authenticated
  using (bucket_id = 'produtos' and public.pasta_com_perfil(name, array['administrador', 'gerente', 'estoque']::public.perfil_empresa[]));

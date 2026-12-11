-- VendaFácil · v1.0 — Base multiempresa: empresas, usuários, perfis, numeração e auditoria.
-- Nunca altere tabelas manualmente em produção: crie uma nova migração.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------------
-- Os mesmos papéis que o VendaFácil já usava. O "Administrador geral" virou o super administrador.
create type public.perfil_empresa as enum ('administrador', 'gerente', 'vendedor', 'estoque', 'financeiro');

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------
create table public.empresa (
  id uuid primary key default gen_random_uuid(),
  nome_fantasia text not null check (length(trim(nome_fantasia)) > 0),
  razao_social text not null check (length(trim(razao_social)) > 0),
  cnpj text unique check (cnpj is null or cnpj ~ '^\d{14}$'),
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
  logo_path text,
  cor_primaria text not null default '#2754C5' check (cor_primaria ~ '^#[0-9A-Fa-f]{6}$'),
  responsavel_nome text,
  responsavel_cpf text check (responsavel_cpf is null or responsavel_cpf ~ '^\d{11}$'),
  chave_pix text,
  condicoes_orcamento text,
  politica_troca text,
  validade_orcamento_dias integer not null default 7 check (validade_orcamento_dias between 1 and 365),
  dias_produto_parado integer not null default 60 check (dias_produto_parado between 7 and 365),
  vender_sem_estoque boolean not null default false,
  ativa boolean not null default true,
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid() references auth.users (id),
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid default auth.uid() references auth.users (id),
  arquivado_em timestamptz
);

create table public.usuario (
  id uuid primary key references auth.users (id) on delete restrict,
  nome text not null default '',
  email text not null unique,
  telefone text,
  super_admin boolean not null default false,
  ativo boolean not null default true,
  ultima_empresa_id uuid references public.empresa (id),
  ultimo_acesso_em timestamptz,
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid() references auth.users (id),
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid default auth.uid() references auth.users (id),
  arquivado_em timestamptz
);

create table public.usuario_empresa (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references public.usuario (id),
  empresa_id uuid not null references public.empresa (id),
  perfil public.perfil_empresa not null,
  ativo boolean not null default true,
  concedido_por uuid default auth.uid() references auth.users (id),
  concedido_em timestamptz not null default now(),
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid() references auth.users (id),
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid default auth.uid() references auth.users (id),
  arquivado_em timestamptz,
  unique (usuario_id, empresa_id)
);
create index usuario_empresa_empresa_idx on public.usuario_empresa (empresa_id);

-- Numeração sequencial por empresa, tipo e ano (ORC-2026-0001). Nunca reaproveita números.
create table public.numeracao (
  empresa_id uuid not null references public.empresa (id),
  tipo text not null check (tipo in ('ORC', 'VEN', 'REC')),
  ano integer not null,
  ultimo integer not null default 0,
  atualizado_em timestamptz not null default now(),
  primary key (empresa_id, tipo, ano)
);

-- Registro de ações sensíveis. Só recebe linhas novas: não pode ser editado nem apagado.
create table public.log_auditoria (
  id bigint generated always as identity primary key,
  empresa_id uuid references public.empresa (id),
  usuario_id uuid references auth.users (id),
  acao text not null,
  tabela text not null,
  registro_id text,
  antes jsonb,
  depois jsonb,
  ip text,
  user_agent text,
  criado_em timestamptz not null default now()
);
create index log_auditoria_empresa_data_idx on public.log_auditoria (empresa_id, criado_em desc);
create index log_auditoria_usuario_data_idx on public.log_auditoria (usuario_id, criado_em desc);

-- Tentativas de login, usadas para bloquear após 5 erros seguidos. Só o servidor acessa.
create table public.tentativa_login (
  id bigint generated always as identity primary key,
  email text not null,
  ip text,
  sucesso boolean not null,
  criado_em timestamptz not null default now()
);
create index tentativa_login_email_data_idx on public.tentativa_login (email, criado_em desc);

-- ---------------------------------------------------------------------------
-- Funções de acesso (usadas por todas as políticas RLS)
-- ---------------------------------------------------------------------------
create or replace function public.eh_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.usuario u
    where u.id = auth.uid() and u.super_admin and u.ativo and u.arquivado_em is null
  );
$$;

create or replace function public.perfil_em(p_empresa uuid)
returns public.perfil_empresa
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_perfil public.perfil_empresa;
begin
  if not exists (
    select 1 from public.usuario u
    where u.id = auth.uid() and u.ativo and u.arquivado_em is null
  ) then
    return null;
  end if;

  if public.eh_super_admin() then
    if exists (select 1 from public.empresa e where e.id = p_empresa and e.arquivado_em is null) then
      return 'administrador';
    end if;
    return null;
  end if;

  select ue.perfil into v_perfil
  from public.usuario_empresa ue
  join public.empresa e on e.id = ue.empresa_id
  where ue.usuario_id = auth.uid()
    and ue.empresa_id = p_empresa
    and ue.ativo
    and ue.arquivado_em is null
    and e.ativa
    and e.arquivado_em is null;

  return v_perfil;
end;
$$;

create or replace function public.tem_acesso(p_empresa uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.perfil_em(p_empresa) is not null;
$$;

create or replace function public.eh_admin_em(p_empresa uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.perfil_em(p_empresa) = 'administrador';
$$;

create or replace function public.perfil_entre(p_empresa uuid, p_perfis public.perfil_empresa[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.perfil_em(p_empresa) = any (p_perfis), false);
$$;

-- Custo e margem: Administrador, Gerente, Financeiro e Estoquista (quem compra a mercadoria).
create or replace function public.pode_ver_custo(p_empresa uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.perfil_entre(p_empresa, array['administrador', 'gerente', 'financeiro', 'estoque']::public.perfil_empresa[]);
$$;

-- Vendas, orçamentos, clientes e pagamentos: todos menos o Estoquista.
create or replace function public.pode_ver_valores(p_empresa uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.perfil_entre(p_empresa, array['administrador', 'gerente', 'vendedor', 'financeiro']::public.perfil_empresa[]);
$$;

-- Caixa e relatórios financeiros.
create or replace function public.pode_ver_caixa(p_empresa uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.perfil_entre(p_empresa, array['administrador', 'gerente', 'financeiro']::public.perfil_empresa[]);
$$;

create or replace function public.hoje_sp()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'America/Sao_Paulo')::date;
$$;

-- Administradores veem os usuários que pertencem às empresas que administram.
create or replace function public.pode_ver_usuario(p_usuario uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_usuario = auth.uid()
    or public.eh_super_admin()
    or exists (
      select 1 from public.usuario_empresa ue
      where ue.usuario_id = p_usuario and public.eh_admin_em(ue.empresa_id)
    );
$$;

-- Próximo número de um documento: proximo_numero(empresa, 'ORC') -> 'ORC-2026-0042'.
create or replace function public.proximo_numero(p_empresa uuid, p_tipo text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ano integer := extract(year from (now() at time zone 'America/Sao_Paulo'))::integer;
  v_numero integer;
begin
  if auth.uid() is not null and not public.tem_acesso(p_empresa) then
    raise exception 'Sem acesso a esta empresa.' using errcode = '42501';
  end if;
  if p_tipo not in ('ORC', 'VEN', 'REC') then
    raise exception 'Tipo de numeração inválido: %', p_tipo;
  end if;

  insert into public.numeracao as n (empresa_id, tipo, ano, ultimo)
  values (p_empresa, p_tipo, v_ano, 1)
  on conflict (empresa_id, tipo, ano)
  do update set ultimo = n.ultimo + 1, atualizado_em = now()
  returning ultimo into v_numero;

  return p_tipo || '-' || v_ano || '-' || lpad(v_numero::text, 4, '0');
end;
$$;

grant execute on function public.perfil_entre(uuid, public.perfil_empresa[]), public.pode_ver_custo(uuid),
  public.pode_ver_valores(uuid), public.pode_ver_caixa(uuid), public.hoje_sp() to authenticated;

-- ---------------------------------------------------------------------------
-- Gatilhos: carimbo de alteração, proteção de campos e auditoria
-- ---------------------------------------------------------------------------
create or replace function public.carimbar_alteracao()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.criado_em := old.criado_em;
  new.criado_por := old.criado_por;
  new.atualizado_em := now();
  new.atualizado_por := auth.uid();
  return new;
end;
$$;

-- Nenhum registro muda de empresa.
create or replace function public.travar_empresa()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.empresa_id is distinct from old.empresa_id then
    raise exception 'Um registro não pode mudar de empresa.';
  end if;
  return new;
end;
$$;

create or replace function public.eh_sistema()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(current_setting('app.sistema', true), '') = '1';
$$;

create or replace function public.proteger_empresa()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- auth.uid() nulo = servidor/SQL Editor (service role).
  if auth.uid() is not null and not public.eh_super_admin()
     and (new.ativa is distinct from old.ativa or new.arquivado_em is distinct from old.arquivado_em) then
    raise exception 'Somente o administrador geral pode ativar, desativar ou arquivar empresas.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function public.proteger_usuario()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  if new.email is distinct from old.email then
    raise exception 'O e-mail não pode ser alterado por aqui.' using errcode = '42501';
  end if;
  if (new.super_admin is distinct from old.super_admin or new.ativo is distinct from old.ativo
      or new.arquivado_em is distinct from old.arquivado_em) then
    if not public.eh_super_admin() then
      raise exception 'Somente o administrador geral pode alterar este campo.' using errcode = '42501';
    end if;
    if new.id = auth.uid() then
      raise exception 'Você não pode desativar nem rebaixar a própria conta.' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.proteger_usuario_empresa()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.uid() is not null and new.usuario_id = auth.uid() and not public.eh_super_admin() then
    raise exception 'Você não pode alterar o próprio acesso. Peça a outro administrador.' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' then
    if new.usuario_id is distinct from old.usuario_id or new.empresa_id is distinct from old.empresa_id then
      raise exception 'Não é possível mover um acesso para outro usuário ou empresa.';
    end if;
    if new.perfil is distinct from old.perfil
       or (new.ativo and not old.ativo)
       or (new.arquivado_em is null and old.arquivado_em is not null) then
      new.concedido_por := auth.uid();
      new.concedido_em := now();
    end if;
  else
    new.concedido_por := auth.uid();
    new.concedido_em := now();
  end if;
  return new;
end;
$$;

create or replace function public.registrar_auditoria()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_antes jsonb;
  v_depois jsonb;
  v_registro jsonb;
  v_acao text;
  v_empresa uuid;
  v_headers jsonb;
  v_ignorar text[] := array['atualizado_em', 'atualizado_por'];
begin
  if tg_op = 'INSERT' then
    v_depois := to_jsonb(new);
    v_acao := 'criar';
  elsif tg_op = 'UPDATE' then
    v_antes := to_jsonb(old);
    v_depois := to_jsonb(new);
    if (v_antes - v_ignorar) = (v_depois - v_ignorar) then
      return new;
    end if;
    v_acao := case
      when v_antes ->> 'arquivado_em' is null and v_depois ->> 'arquivado_em' is not null then 'arquivar'
      when v_antes ->> 'arquivado_em' is not null and v_depois ->> 'arquivado_em' is null then 'restaurar'
      else 'editar'
    end;
  else
    v_antes := to_jsonb(old);
    v_acao := 'excluir';
  end if;

  v_registro := coalesce(v_depois, v_antes);
  v_empresa := case
    when tg_table_name = 'empresa' then (v_registro ->> 'id')::uuid
    when v_registro ? 'empresa_id' then (v_registro ->> 'empresa_id')::uuid
    else null
  end;

  begin
    v_headers := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then
    v_headers := null;
  end;

  insert into public.log_auditoria (empresa_id, usuario_id, acao, tabela, registro_id, antes, depois, ip, user_agent)
  values (
    v_empresa,
    auth.uid(),
    v_acao,
    tg_table_name,
    coalesce(v_registro ->> 'id', v_registro ->> 'produto_id'),
    v_antes,
    v_depois,
    coalesce(v_headers ->> 'x-cliente-ip', split_part(v_headers ->> 'x-forwarded-for', ',', 1)),
    coalesce(v_headers ->> 'x-cliente-agente', v_headers ->> 'user-agent')
  );

  return coalesce(new, old);
end;
$$;

create or replace function public.bloquear_alteracao_log()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'O registro de auditoria não pode ser alterado nem apagado.' using errcode = '42501';
end;
$$;

-- Cria a linha em public.usuario quando alguém é convidado ou se cadastra.
create or replace function public.criar_usuario_do_auth()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.usuario (id, email, nome, criado_por, atualizado_por)
  values (new.id, lower(coalesce(new.email, '')), coalesce(new.raw_user_meta_data ->> 'nome', new.raw_user_meta_data ->> 'full_name', ''), null, null)
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger criar_usuario_do_auth
  after insert on auth.users
  for each row execute function public.criar_usuario_do_auth();

create trigger carimbar before update on public.empresa for each row execute function public.carimbar_alteracao();
create trigger carimbar before update on public.usuario for each row execute function public.carimbar_alteracao();
create trigger carimbar before update on public.usuario_empresa for each row execute function public.carimbar_alteracao();

create trigger proteger before update on public.empresa for each row execute function public.proteger_empresa();
create trigger proteger before update on public.usuario for each row execute function public.proteger_usuario();
create trigger proteger before insert or update on public.usuario_empresa for each row execute function public.proteger_usuario_empresa();

create trigger auditar after insert or update or delete on public.empresa for each row execute function public.registrar_auditoria();
create trigger auditar after insert or update or delete on public.usuario for each row execute function public.registrar_auditoria();
create trigger auditar after insert or update or delete on public.usuario_empresa for each row execute function public.registrar_auditoria();

create trigger bloquear before update or delete on public.log_auditoria for each row execute function public.bloquear_alteracao_log();

-- ---------------------------------------------------------------------------
-- Pedidos de acesso (cadastro feito pela tela de entrada)
-- ---------------------------------------------------------------------------
create table public.solicitacao_acesso (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null unique references public.usuario (id) on delete cascade,
  nome text not null check (char_length(nome) between 2 and 120),
  email text not null check (char_length(email) <= 200),
  telefone text check (telefone is null or telefone ~ '^\d{10,11}$'),
  mensagem text check (mensagem is null or char_length(mensagem) <= 500),
  status text not null default 'pendente' check (status in ('pendente', 'aprovado', 'recusado')),
  empresa_id uuid references public.empresa (id),
  perfil public.perfil_empresa,
  motivo_recusa text check (motivo_recusa is null or char_length(motivo_recusa) <= 300),
  decidido_por uuid references public.usuario (id),
  decidido_em timestamptz,
  criado_em timestamptz not null default now(),
  check (status <> 'aprovado' or (empresa_id is not null and perfil is not null))
);
create index solicitacao_acesso_pendentes on public.solicitacao_acesso (criado_em) where status = 'pendente';

-- ---------------------------------------------------------------------------
-- Row Level Security
-- Nenhuma tabela tem política de DELETE: nada é apagado, só arquivado.
-- ---------------------------------------------------------------------------
alter table public.empresa enable row level security;
alter table public.usuario enable row level security;
alter table public.usuario_empresa enable row level security;
alter table public.numeracao enable row level security;
alter table public.log_auditoria enable row level security;
alter table public.tentativa_login enable row level security;
alter table public.solicitacao_acesso enable row level security;

create policy empresa_ler on public.empresa for select to authenticated
  using (public.tem_acesso(id) or public.eh_super_admin());
create policy empresa_criar on public.empresa for insert to authenticated
  with check (public.eh_super_admin());
create policy empresa_editar on public.empresa for update to authenticated
  using (public.eh_admin_em(id) or public.eh_super_admin())
  with check (public.eh_admin_em(id) or public.eh_super_admin());

create policy usuario_ler on public.usuario for select to authenticated
  using (public.pode_ver_usuario(id));
create policy usuario_editar on public.usuario for update to authenticated
  using (id = auth.uid() or public.eh_super_admin())
  with check (id = auth.uid() or public.eh_super_admin());

create policy acesso_ler on public.usuario_empresa for select to authenticated
  using (usuario_id = auth.uid() or public.eh_admin_em(empresa_id));
create policy acesso_criar on public.usuario_empresa for insert to authenticated
  with check (public.eh_admin_em(empresa_id));
create policy acesso_editar on public.usuario_empresa for update to authenticated
  using (public.eh_admin_em(empresa_id))
  with check (public.eh_admin_em(empresa_id));

create policy numeracao_ler on public.numeracao for select to authenticated
  using (public.tem_acesso(empresa_id));

create policy auditoria_ler on public.log_auditoria for select to authenticated
  using (
    public.eh_super_admin()
    or (empresa_id is not null and public.eh_admin_em(empresa_id))
  );

-- Quem pediu vê o próprio pedido; o administrador geral vê e decide todos.
create policy ler on public.solicitacao_acesso for select to authenticated
  using (usuario_id = auth.uid() or public.eh_super_admin());
create policy decidir on public.solicitacao_acesso for update to authenticated
  using (public.eh_super_admin()) with check (public.eh_super_admin());
-- tentativa_login: sem políticas. Só o servidor (service role) lê e grava.

revoke all on public.empresa, public.usuario, public.usuario_empresa, public.numeracao,
  public.log_auditoria, public.tentativa_login, public.solicitacao_acesso from anon;
revoke all on public.tentativa_login from authenticated;
revoke insert, update, delete on public.log_auditoria, public.numeracao from authenticated;
revoke delete on public.empresa, public.usuario, public.usuario_empresa from authenticated;
revoke all on public.solicitacao_acesso from authenticated;
grant select on public.solicitacao_acesso to authenticated;
grant update (status, empresa_id, perfil, motivo_recusa, decidido_por, decidido_em) on public.solicitacao_acesso to authenticated;

revoke execute on function public.proximo_numero(uuid, text) from public, anon;
grant execute on function public.proximo_numero(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Storage: logos das empresas (pasta = id da empresa)
-- Leitura pública (o logo vai nos PDFs); envio só por administradores da empresa.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('logos', 'logos', true, 1048576, array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'])
on conflict (id) do nothing;

create or replace function public.pasta_com_perfil(p_nome text, p_perfis public.perfil_empresa[])
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_pasta text := split_part(p_nome, '/', 1);
begin
  if v_pasta !~ '^[0-9a-fA-F-]{36}$' then
    return false;
  end if;
  return public.perfil_entre(v_pasta::uuid, p_perfis);
end;
$$;

create policy logos_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'logos' and public.pasta_com_perfil(name, array['administrador']::public.perfil_empresa[]));
create policy logos_trocar on storage.objects for update to authenticated
  using (bucket_id = 'logos' and public.pasta_com_perfil(name, array['administrador']::public.perfil_empresa[]));
create policy logos_remover on storage.objects for delete to authenticated
  using (bucket_id = 'logos' and public.pasta_com_perfil(name, array['administrador']::public.perfil_empresa[]));

-- VendaFácil · v1.0 — Traz os dados da versão 0.5 (tabelas em inglês + "foto" JSON por empresa)
-- para as tabelas novas, e guarda as tabelas antigas no esquema "legado" (sem acesso pela API).
-- Pode rodar num banco sem as tabelas antigas: cada etapa confere se elas existem.

create schema if not exists legado;
revoke all on schema legado from public, anon, authenticated;

do $$
begin
  -- O gatilho antigo criava "profiles" a cada cadastro; o novo cria "usuario".
  drop trigger if exists on_auth_user_created on auth.users;

  if to_regclass('public.companies') is null then
    return;
  end if;

  -- Empresas (mesmo id).
  insert into public.empresa (id, nome_fantasia, razao_social, cidade, ativa, criado_em, criado_por, atualizado_por)
  select c.id, c.name, c.name, c.city, coalesce(c.active, true), c.created_at, null, null
    from public.companies c
  on conflict (id) do nothing;

  -- Usuários (mesmo id do login).
  insert into public.usuario (id, email, nome, super_admin, ativo, criado_em, criado_por, atualizado_por)
  select p.id, lower(p.email), p.full_name, p.role = 'general-admin', p.access_status <> 'disabled', p.created_at, null, null
    from public.profiles p
  on conflict (id) do update set nome = excluded.nome, super_admin = excluded.super_admin, ativo = excluded.ativo;

  -- Quem tem login mas não tinha perfil.
  insert into public.usuario (id, email, nome, criado_por, atualizado_por)
  select u.id, lower(coalesce(u.email, '')), coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'nome', ''), null, null
    from auth.users u
  on conflict (id) do nothing;

  -- Acessos às empresas, com os mesmos papéis.
  insert into public.usuario_empresa (usuario_id, empresa_id, perfil, ativo, criado_por, atualizado_por)
  select m.user_id, m.company_id,
         (case coalesce(nullif(m.role, ''), p.role)
            when 'company-admin' then 'administrador'
            when 'general-admin' then 'administrador'
            when 'manager' then 'gerente'
            when 'stock' then 'estoque'
            when 'finance' then 'financeiro'
            else 'vendedor'
          end)::public.perfil_empresa,
         m.status = 'active' and p.access_status = 'active', null, null
    from public.company_memberships m
    join public.profiles p on p.id = m.user_id
  on conflict (usuario_id, empresa_id) do nothing;

  -- Cadastros que esperavam aprovação viram pedidos de acesso.
  insert into public.solicitacao_acesso (usuario_id, nome, email)
  select p.id, coalesce(nullif(trim(p.full_name), ''), split_part(p.email, '@', 1)), lower(p.email)
    from public.profiles p
   where p.access_status = 'pending' and char_length(coalesce(nullif(trim(p.full_name), ''), split_part(p.email, '@', 1))) >= 2
  on conflict (usuario_id) do nothing;

  perform public.semear_caixa(id) from public.empresa;
end;
$$;

-- Clientes, produtos e catálogos guardados na "foto" de cada empresa.
do $$
declare
  s record;
  c jsonb;
  pr jsonb;
  cat jsonb;
  v_ids uuid[];
  v_mapa jsonb := '{}'::jsonb;
  v_novo uuid;
  v_tel text;
  v_cpf text;
begin
  if to_regclass('public.company_snapshots') is null then
    return;
  end if;

  for s in select company_id, payload from public.company_snapshots loop
    if not exists (select 1 from public.empresa where id = s.company_id) then
      continue;
    end if;

    for c in select * from jsonb_array_elements(coalesce(s.payload -> 'clients', '[]'::jsonb)) loop
      v_tel := nullif(regexp_replace(coalesce(c ->> 'phone', ''), '\D', '', 'g'), '');
      v_cpf := nullif(regexp_replace(coalesce(c ->> 'cpf', ''), '\D', '', 'g'), '');
      if v_cpf is not null and length(v_cpf) <> 11 then
        v_cpf := null;
      end if;
      if v_cpf is not null and exists (select 1 from public.cliente x where x.empresa_id = s.company_id and x.cpf = v_cpf) then
        v_cpf := null;
      end if;
      insert into public.cliente (empresa_id, nome, telefone, email, cpf, logradouro, observacoes, arquivado_em, criado_por, atualizado_por)
      values (s.company_id, coalesce(nullif(trim(c ->> 'name'), ''), 'Cliente'), v_tel, nullif(trim(c ->> 'email'), ''), v_cpf,
              nullif(trim(c ->> 'address'), ''), 'Importado da versão anterior',
              case when coalesce((c ->> 'active')::boolean, true) then null else now() end, null, null);
    end loop;

    for pr in select * from jsonb_array_elements(coalesce(s.payload -> 'products', '[]'::jsonb)) loop
      v_novo := null;
      insert into public.produto (empresa_id, codigo, nome, categoria, preco_centavos, estoque, estoque_minimo, ativo, criado_por, atualizado_por)
      values (s.company_id, coalesce(nullif(trim(pr ->> 'code'), ''), ''), coalesce(nullif(trim(pr ->> 'name'), ''), 'Produto'),
              nullif(trim(pr ->> 'category'), ''), greatest(coalesce((pr ->> 'priceCents')::integer, 0), 0),
              greatest(coalesce((pr ->> 'stock')::integer, 0), 0), greatest(coalesce((pr ->> 'minimumStock')::integer, 0), 0),
              coalesce((pr ->> 'active')::boolean, true), null, null)
      on conflict (empresa_id, codigo) do nothing
      returning id into v_novo;
      if v_novo is not null then
        update public.produto_custo set custo_centavos = greatest(coalesce((pr ->> 'costCents')::integer, 0), 0) where produto_id = v_novo;
        v_mapa := v_mapa || jsonb_build_object(pr ->> 'id', v_novo);
      end if;
    end loop;

    for cat in select * from jsonb_array_elements(coalesce(s.payload -> 'catalogs', '[]'::jsonb)) loop
      select coalesce(array_agg((v_mapa ->> x)::uuid) filter (where v_mapa ? x), '{}') into v_ids
        from jsonb_array_elements_text(coalesce(cat -> 'productIds', '[]'::jsonb)) x;
      insert into public.catalogo (empresa_id, nome, subtitulo, mostrar_precos, produto_ids, criado_por, atualizado_por)
      values (s.company_id, coalesce(nullif(trim(cat ->> 'name'), ''), 'Catálogo'), nullif(trim(cat ->> 'subtitle'), ''),
              coalesce((cat ->> 'showPrices')::boolean, true), v_ids, null, null);
    end loop;
  end loop;
end;
$$;

-- Tabelas e funções antigas vão para o esquema "legado" (guardadas, sem acesso pelo app).
do $$
declare
  t text;
  f record;
begin
  foreach t in array array['company_snapshots', 'stock_movements', 'receivables', 'sales', 'products', 'clients', 'company_memberships', 'profiles', 'companies']
  loop
    if to_regclass('public.' || t) is not null then
      execute format('alter table public.%I set schema legado', t);
    end if;
  end loop;

  for f in
    select p.oid::regprocedure as assinatura
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in ('handle_new_user', 'is_general_admin', 'has_company_access', 'has_company_role', 'approve_user',
                         'set_user_access', 'remove_user_access', 'save_company_snapshot', 'update_user_access')
  loop
    execute format('alter function %s set schema legado', f.assinatura);
  end loop;
end;
$$;

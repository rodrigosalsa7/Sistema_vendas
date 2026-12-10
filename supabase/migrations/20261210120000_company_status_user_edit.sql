-- Companies can be disabled; users can be edited (name, role, companies) by the general administrator.

alter table public.companies add column if not exists active boolean not null default true;

-- A disabled company is only reachable by the general administrator.
create or replace function public.has_company_access(target_company_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_general_admin() or exists (
    select 1
    from public.company_memberships m
    join public.profiles p on p.id = m.user_id
    join public.companies c on c.id = m.company_id
    where m.user_id = (select auth.uid())
      and m.company_id = target_company_id
      and m.status = 'active'
      and p.access_status = 'active'
      and c.active
  );
$$;

create or replace function public.has_company_role(target_company_id uuid, allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_general_admin() or exists (
    select 1
    from public.company_memberships m
    join public.profiles p on p.id = m.user_id
    join public.companies c on c.id = m.company_id
    where m.user_id = (select auth.uid())
      and m.company_id = target_company_id
      and m.status = 'active'
      and p.access_status = 'active'
      and c.active
      and m.role = any (allowed_roles)
  );
$$;

-- Edits a user's name, role and companies without changing whether the access is active.
create or replace function public.update_user_access(target_user_id uuid, new_full_name text, new_role text, company_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_company_id uuid;
  current_status text;
begin
  if not public.is_general_admin() then
    raise exception 'Somente o administrador geral pode editar usuários';
  end if;
  if new_role not in ('general-admin', 'company-admin', 'manager', 'seller', 'stock', 'finance') then
    raise exception 'Perfil inválido';
  end if;
  if target_user_id = (select auth.uid()) and new_role <> 'general-admin' then
    raise exception 'Você não pode remover seu próprio perfil de administrador geral';
  end if;
  if coalesce(array_length(company_ids, 1), 0) = 0 then
    raise exception 'Selecione ao menos uma empresa';
  end if;

  update public.profiles
  set full_name = coalesce(nullif(trim(new_full_name), ''), full_name), role = new_role
  where id = target_user_id
  returning access_status into current_status;

  if current_status is null then
    raise exception 'Usuário não encontrado';
  end if;

  delete from public.company_memberships
  where user_id = target_user_id and company_id <> all (company_ids);

  foreach target_company_id in array company_ids loop
    insert into public.company_memberships (user_id, company_id, role, status)
    values (target_user_id, target_company_id, case when new_role = 'general-admin' then 'company-admin' else new_role end, current_status)
    on conflict (user_id, company_id) do update set role = excluded.role, status = excluded.status;
  end loop;
end;
$$;

revoke all on function public.update_user_access(uuid, text, text, uuid[]) from public, anon;
grant execute on function public.update_user_access(uuid, text, text, uuid[]) to authenticated;

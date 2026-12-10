-- Run once in Supabase SQL Editor after signing up and confirming the first account.
-- Safe to run again: it reuses the company if it already exists.
do $$
declare
  bootstrap_email text := 'rodrigosalsag@hotmail.com';
  bootstrap_company_name text := 'Barcelo''s Jóias';
  bootstrap_user_id uuid;
  bootstrap_company_id uuid;
begin
  select id into bootstrap_user_id
  from auth.users
  where lower(email) = lower(bootstrap_email)
  limit 1;

  if bootstrap_user_id is null then
    raise exception 'No confirmed Auth user found for %', bootstrap_email;
  end if;

  select id into bootstrap_company_id
  from public.companies
  where name = bootstrap_company_name
  limit 1;

  if bootstrap_company_id is null then
    insert into public.companies (name, city)
    values (bootstrap_company_name, null)
    returning id into bootstrap_company_id;
  end if;

  update public.profiles
  set role = 'general-admin', access_status = 'active'
  where id = bootstrap_user_id;

  insert into public.company_memberships (user_id, company_id, role, status)
  values (bootstrap_user_id, bootstrap_company_id, 'company-admin', 'active')
  on conflict (user_id, company_id) do update
    set role = excluded.role, status = 'active';
end;
$$;

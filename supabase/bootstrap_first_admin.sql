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
    raise exception 'No Auth user found for %', bootstrap_email;
  end if;

  -- Confirm the e-mail and create the profile if the account was created before the schema existed.
  update auth.users set email_confirmed_at = now()
  where id = bootstrap_user_id and email_confirmed_at is null;

  insert into public.profiles (id, email, full_name)
  select u.id, coalesce(u.email, ''), coalesce(u.raw_user_meta_data ->> 'full_name', '')
  from auth.users u
  where u.id = bootstrap_user_id
  on conflict (id) do nothing;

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

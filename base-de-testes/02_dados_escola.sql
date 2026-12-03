-- Dados da base de testes do BOSS Educação: uma escola com dona (direcção), secretaria, dois professores e uma pessoa
-- sem papel, e os produtos do BOSS (propinas e matrículas). Só para a base de testes.
-- A senha dos utilizadores de teste não fica no repositório: defina-a antes de correr,
--   select set_config('teste.senha', '<senha>', false);
do $$
declare
  v_emp uuid := gen_random_uuid();
  v_senha text := current_setting('teste.senha');
  r record; v_id uuid;
begin
  if exists (select 1 from public.companies where name = 'Colégio Kilamba (teste)') then
    raise notice 'O Colégio Kilamba (teste) já existe.'; return;
  end if;
  insert into public.companies (id, name, nif, address) values
    (v_emp, 'Colégio Kilamba (teste)', '5000000017', 'Centralidade do Kilamba, Bloco Q, Luanda');
  insert into public.billing_settings (company_id, city, phone) values (v_emp, 'Luanda', '923 200 200');
  insert into public.company_subscriptions (company_id, plan_type, expires_at) values (v_emp, 'basic', now() + interval '1 year');
  for r in select * from (values
      ('dona@escola.teste', 'Esperança Dona', 'owner'),
      ('secretaria@escola.teste', 'Sónia Secretaria', null),
      ('prof1@escola.teste', 'Paulo Professor', null),
      ('prof2@escola.teste', 'Patrícia Professora', null),
      ('semacesso@escola.teste', 'Sérgio Sem Acesso', null)) as t(email, nome, papel) loop
    v_id := gen_random_uuid();
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token)
    values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', r.email,
      extensions.crypt(v_senha, extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}', jsonb_build_object('name', r.nome), now(), now(), '', '', '', '');
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), v_id, v_id::text, jsonb_build_object('sub', v_id::text, 'email', r.email, 'email_verified', true), 'email', now(), now(), now());
    insert into public.profiles (id, company_id, full_name, email) values (v_id, v_emp, r.nome, r.email);
    if r.papel is not null then insert into public.user_roles (user_id, company_id, role) values (v_id, v_emp, r.papel::public.app_role); end if;
  end loop;
  insert into public.billing_clients (company_id, name, nif) values
    (v_emp, 'Consumidor Final', '999999999'), (v_emp, 'Sonangol Distribuidora', '5410003284');
  insert into public.warehouses (company_id, name, is_default) values (v_emp, 'Escola', true);
  -- Preços sem IVA. Os serviços de ensino vão com IVA 0 e um motivo de isenção (só para as provas: o motivo certo
  -- de cada escola escolhe-o ela no BOSS); o «Livro» não tem motivo, para provar que a factura não sai sem ele.
  insert into public.billing_products (company_id, name, description, price, vat_rate, tax_exemption_code, category, track_stock, product_type) values
    (v_emp, 'Propina · Ensino Primário', 'Mensalidade', 25000, 0, 'M14', 'Propinas', false, 'service'),
    (v_emp, 'Propina · I Ciclo', 'Mensalidade', 35000, 0, 'M14', 'Propinas', false, 'service'),
    (v_emp, 'Matrícula', 'Ano lectivo', 15000, 0, 'M14', 'Matrículas', false, 'service'),
    (v_emp, 'Uniforme', 'Conjunto', 12000, 14, null, 'Material', false, 'product'),
    (v_emp, 'Livro (sem motivo de isenção)', null, 5000, 0, null, 'Material', false, 'product');
end $$;

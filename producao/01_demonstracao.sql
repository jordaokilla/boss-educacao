-- A empresa de demonstração do BOSS Educação na base do BOSS («Colégio Pequenos Génios (Demonstração)»), para os comerciais.
-- Corre uma só vez, depois da migração 20270215090000_educacao_demonstracao.sql. É uma empresa normal (nunca
-- `companies.is_demo`), registada em `educacao.demo`; a tarefa «educacao-demo» repõe-a sozinha. As contas entram pelo nome
-- de utilizador (escola.direccao, escola.secretaria, escola.professor) e usam a senha da demonstração do restaurante:
-- copia-se o hash, a senha não fica escrita em lado nenhum. As propinas e a matrícula são isentas de IVA (o código M14 é um
-- exemplo: confirmar o motivo de isenção certo antes de correr); o uniforme e o material levam 14%.
do $$
declare
  v_emp uuid := gen_random_uuid();
  v_hash text := (select d.senha_hash from restaurante.demo d limit 1);
  r record; v_id uuid;
begin
  if v_hash is null then raise exception 'Falta a demonstração do restaurante, de onde vem a senha.'; end if;
  if exists (select 1 from public.companies where name = 'Colégio Pequenos Génios (Demonstração)') then
    raise exception 'A demonstração do BOSS Educação já existe.';
  end if;

  -- A empresa (os gatilhos do BOSS criam o teste grátis, o cliente «Consumidor Final» e o armazém).
  insert into public.companies (id, name, nif, address, plan, max_members, subscription_expires_at)
  values (v_emp, 'Colégio Pequenos Génios (Demonstração)', '5000000004', 'Talatona, Rua do Colégio, 12, Luanda',
          'professional', 50, timestamptz '2099-12-31 23:59:59+00');
  update public.company_subscriptions
     set plan_type = 'professional', status = 'active', expires_at = timestamptz '2099-12-31 23:59:59+00',
         billing_cycle = 'annual', is_first_subscription = false
   where company_id = v_emp;
  if not found then
    insert into public.company_subscriptions (company_id, plan_type, status, expires_at, is_trial, billing_cycle, is_first_subscription)
    values (v_emp, 'professional', 'active', timestamptz '2099-12-31 23:59:59+00', true, 'annual', false);
  end if;
  if not exists (select 1 from public.billing_settings s where s.company_id = v_emp) then
    insert into public.billing_settings (company_id, city, phone, country, postal_code, is_configured)
    values (v_emp, 'Luanda', '+244 900 000 000', 'Angola', '0000', true);
  end if;
  insert into educacao.demo (company_id, nome, senha_hash) values (v_emp, 'Colégio Pequenos Génios', v_hash);

  -- As contas: uma por personagem. O gatilho do BOSS cria a ficha; aqui acerta-se como nas contas criadas por quem gere.
  for r in select * from (values
      ('escola.direccao', 'Margarida Fortunato', 'owner', 'Directora', 'direccao'),
      ('escola.secretaria', 'Joaquina Manuel', 'member', 'Secretária', 'secretaria'),
      ('escola.professor', 'Abel Cassoma', 'member', 'Professor', 'professor')) as t(utilizador, nome, papel, cargo, personagem) loop
    v_id := gen_random_uuid();
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token)
    values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', r.utilizador || '@interno.local', v_hash, now(),
      '{"provider":"email","providers":["email"]}',
      jsonb_build_object('username', r.utilizador, 'full_name', r.nome, 'login_type', 'username', 'email_verified', true, 'invitation_token', 'admin-created'),
      now(), now(), '', '', '', '');
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), v_id, v_id::text,
      jsonb_build_object('sub', v_id::text, 'email', r.utilizador || '@interno.local', 'email_verified', false, 'phone_verified', false),
      'email', now(), now(), now());
    update public.profiles p
       set company_id = v_emp, full_name = r.nome, username = r.utilizador, position = r.cargo, login_type = 'username',
           access_level = case when r.papel = 'owner' then 'admin' else 'colaborador' end,
           account_type = 'internal', email_verified = true, status = 'active', onboarding_completed = true, must_change_password = false
     where p.id = v_id;
    if not found then raise exception 'A ficha de % não foi criada pelo gatilho do BOSS.', r.utilizador; end if;
    insert into public.user_roles (user_id, company_id, role) values (v_id, v_emp, r.papel::public.app_role);
    insert into educacao.demo_contas (company_id, user_id, personagem) values (v_emp, v_id, r.personagem);
  end loop;

  -- A empresa que paga as bolsas e os produtos (os nomes das propinas e da matrícula são os que a reposição procura).
  insert into public.billing_clients (company_id, name, nif, client_type, city, country)
  values (v_emp, 'Petróleos do Atlântico, S.A. (exemplo)', '5410000002', 'empresa', 'Luanda', 'Angola');
  insert into public.billing_products (company_id, name, description, price, vat_rate, tax_exemption_code, category, track_stock, product_type) values
    (v_emp, 'Propina · Iniciação', 'Mensalidade', 22000, 0, 'M14', 'Propinas', false, 'service'),
    (v_emp, 'Propina · Ensino Primário', 'Mensalidade', 28000, 0, 'M14', 'Propinas', false, 'service'),
    (v_emp, 'Matrícula', 'Ano lectivo', 18000, 0, 'M14', 'Matrículas', false, 'service'),
    (v_emp, 'Uniforme escolar', 'Bata e calção ou saia', 12500, 14, null, 'Material', false, 'product'),
    (v_emp, 'Kit de material escolar', 'Cadernos, lápis e borracha', 8000, 14, null, 'Material', false, 'product');
end $$;

-- Compõe a demonstração pela primeira vez (depois, a tarefa «educacao-demo» trata disso de 30 em 30 minutos).
select educacao._demo_manter() as demonstracoes_repostas;

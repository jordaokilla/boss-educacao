-- Mais pessoas: a dona da escola (f3, owner) e um membro da direcção da equipa (f4).
insert into public.profiles (id, full_name, company_id) values
  ('00000000-0000-0000-0000-0000000000f3', 'Dora Dona', '00000000-0000-0000-0000-00000000c0c0'),
  ('00000000-0000-0000-0000-0000000000f4', 'Diogo Director', '00000000-0000-0000-0000-00000000c0c0');
insert into public.user_roles values ('00000000-0000-0000-0000-0000000000f3', '00000000-0000-0000-0000-00000000c0c0', 'owner');
insert into educacao.equipa (company_id, user_id, papel) values
  ('00000000-0000-0000-0000-00000000c0c0', '00000000-0000-0000-0000-0000000000f4', 'direccao');

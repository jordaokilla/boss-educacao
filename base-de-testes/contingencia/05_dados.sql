-- Dados: a empresa, o «Consumidor final», um cliente com NIF, o armazém, a escola, o ano lectivo de 2026/2027, uma
-- classe com propina (20 000 Kz, isenta M11) e matrícula (15 000 Kz, isenta M11), um uniforme (5 000 Kz + IVA 14%) e
-- dois alunos matriculados desde Setembro (as propinas nascem sozinhas pelo gatilho da matrícula). Multa de 10%.
insert into public.companies (id, name, nif, address) values ('00000000-0000-0000-0000-00000000c0c0', 'Colégio Teste, Lda', '5000000002', 'Luanda');
insert into public.profiles (id, full_name, company_id) values
  ('00000000-0000-0000-0000-0000000000f1', 'Sílvia Secretaria', '00000000-0000-0000-0000-00000000c0c0'),
  ('00000000-0000-0000-0000-0000000000f2', 'Paulo Professor', '00000000-0000-0000-0000-00000000c0c0');
insert into public.billing_clients (id, company_id, name, nif) values
  ('00000000-0000-0000-0000-0000000000f9', '00000000-0000-0000-0000-00000000c0c0', 'Consumidor final', '999999999'),
  ('00000000-0000-0000-0000-0000000000fa', '00000000-0000-0000-0000-00000000c0c0', 'Marta Encarregada', '004567890LA042');
insert into public.warehouses (company_id) values ('00000000-0000-0000-0000-00000000c0c0');
insert into public.billing_products (id, company_id, name, price, vat_rate, tax_exemption_code) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000c0c0', 'Propina 5.ª classe', 20000, 0, 'M11'),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-00000000c0c0', 'Matrícula 5.ª classe', 15000, 0, 'M11'),
  ('00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-00000000c0c0', 'Uniforme', 5000, 14, null);
insert into educacao.definicoes (id, company_id, nome, dia_limite, multa_percent) values
  ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-00000000c0c0', 'Colégio Teste', 10, 10);
insert into educacao.equipa (company_id, user_id, papel) values
  ('00000000-0000-0000-0000-00000000c0c0', '00000000-0000-0000-0000-0000000000f1', 'secretaria'),
  ('00000000-0000-0000-0000-00000000c0c0', '00000000-0000-0000-0000-0000000000f2', 'professor');
insert into educacao.anos (id, company_id, escola_id, nome, inicio, fim, actual) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000c0c0', '00000000-0000-0000-0000-0000000000e1', '2026/2027', '2026-09-01', '2027-07-31', true);
insert into educacao.classes (id, company_id, escola_id, nome, propina_product_id, matricula_product_id) values
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-00000000c0c0', '00000000-0000-0000-0000-0000000000e1', '5.ª classe',
   '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b2');
insert into educacao.turmas (id, company_id, escola_id, ano_id, classe_id, nome) values
  ('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-00000000c0c0', '00000000-0000-0000-0000-0000000000e1',
   '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2', 'A');
insert into educacao.encarregados (id, company_id, escola_id, nome, telefone, client_id) values
  ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-00000000c0c0', '00000000-0000-0000-0000-0000000000e1', 'Marta Encarregada', '923000001', '00000000-0000-0000-0000-0000000000fa'),
  ('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-00000000c0c0', '00000000-0000-0000-0000-0000000000e1', 'Nuno Encarregado', '923000002', null);
insert into educacao.alunos (id, company_id, escola_id, processo, nome, encarregado_id) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-00000000c0c0', '00000000-0000-0000-0000-0000000000e1', 1, 'Ana Aluna', '00000000-0000-0000-0000-0000000000d1'),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-00000000c0c0', '00000000-0000-0000-0000-0000000000e1', 2, 'Bruno Aluno', '00000000-0000-0000-0000-0000000000d2');
insert into educacao.matriculas (company_id, escola_id, aluno_id, ano_id, turma_id, criado_em) values
  ('00000000-0000-0000-0000-00000000c0c0', '00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a3', '2026-09-01'),
  ('00000000-0000-0000-0000-00000000c0c0', '00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a3', '2026-09-01');

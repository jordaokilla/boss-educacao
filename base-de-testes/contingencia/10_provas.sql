-- Provas de educacao.contingencia_preparar / pagar_contingencia / contingencia_periodo. Cada prova escreve OK ou FALHA.
\set ON_ERROR_STOP 0
select set_config('t.uid', '00000000-0000-0000-0000-0000000000f1', false);
create temp table ap as select '11111111-1111-4111-8111-111111111111'::uuid as id;

-- Hash como o aparelho o calcula: data;número;total;anterior.
create function pg_temp.h(p_data date, p_num text, p_total numeric, p_ant text) returns text language sql as $$
  select encode(extensions.digest(p_data::text || ';' || p_num || ';' || p_total::numeric(15,2)::text || ';' || coalesce(p_ant, '0'), 'sha256'), 'hex') $$;
create function pg_temp.c(p_aluno text, p_tipo text, p_mes date) returns text language sql as $$
  select id::text from educacao.cobrancas where aluno_id = ('00000000-0000-0000-0000-0000000000' || p_aluno)::uuid and tipo = p_tipo and mes is not distinct from p_mes $$;
create function pg_temp.ok(p_nome text, p_cond boolean) returns void language plpgsql as $$
begin raise notice '%', case when p_cond then 'OK    ' else 'FALHA ' end || p_nome; end $$;

-- 1. Preparar
do $$
declare r jsonb := educacao.contingencia_preparar((select id from ap));
begin
  perform pg_temp.ok('1 preparar: ligada, duas séries (Dezembro), consumidor final', (r->>'ligada')::boolean and jsonb_array_length(r->'series') = 2 and r->'cliente'->>'name' = 'Consumidor final');
  perform pg_temp.ok('1 preparar: 7 cobranças da Ana (matrícula + Set a Fev)', (select count(*) from jsonb_array_elements(r->'cobrancas') x where x->>'aluno_id' = '00000000-0000-0000-0000-0000000000c1') = 7);
  perform pg_temp.ok('1 preparar: aluno com turma, cliente do encarregado e sem telefone', r->'alunos'->'00000000-0000-0000-0000-0000000000c1'->>'turma' is not null
     and r->'alunos'->'00000000-0000-0000-0000-0000000000c1'->'cliente'->>'nif' = '004567890LA042' and r::text not like '%923000001%');
  perform pg_temp.ok('1 preparar: multa da escola e artigos', (r->'escola'->>'multa_percent')::numeric = 10 and jsonb_array_length(r->'produtos') = 3);
  perform pg_temp.ok('1 preparar: série BOSS-CT1-26', r->'series'->0->>'series_code' = 'BOSS-CT1-26' and (r->'series'->0->>'ultimo_numero')::int = 0);
end $$;

-- 2. Ana: matrícula + Setembro + multa de Setembro + 2 uniformes, cliente por omissão (o do encarregado).
do $$
declare
  s uuid := (select id from public.invoice_series where offline_terminal is not null and series_year = 2026);
  d date := (now() at time zone 'Africa/Luanda')::date;
  l jsonb := jsonb_build_array(
    jsonb_build_object('cobranca', pg_temp.c('c1', 'matricula', null), 'produto', '00000000-0000-0000-0000-0000000000b2', 'nome', 'Matrícula', 'quantidade', 1, 'preco', 15000, 'taxa', 0, 'isencao', 'M11', 'subtotal', 15000, 'iva', 0),
    jsonb_build_object('cobranca', pg_temp.c('c1', 'propina', '2026-09-01'), 'produto', '00000000-0000-0000-0000-0000000000b1', 'nome', 'Propina de Setembro de 2026 · 5.ª classe A', 'quantidade', 1, 'preco', 20000, 'taxa', 0, 'isencao', 'M11', 'subtotal', 20000, 'iva', 0),
    jsonb_build_object('multa_de', pg_temp.c('c1', 'propina', '2026-09-01'), 'nome', 'Multa por atraso · propina de Setembro', 'quantidade', 1, 'preco', 2000, 'taxa', 0, 'isencao', 'M11', 'subtotal', 2000, 'iva', 0),
    jsonb_build_object('produto', '00000000-0000-0000-0000-0000000000b3', 'nome', 'Uniforme', 'quantidade', 2, 'preco', 5000, 'taxa', 14, 'subtotal', 10000, 'iva', 1400));
  r jsonb;
begin
  r := educacao.pagar_contingencia((select id from ap), s, 1, now() - interval '20 minutes', d, '00000000-0000-0000-0000-0000000000c1', l,
         '[{"forma":"numerario","valor":40000},{"forma":"multicaixa","valor":8400}]', 48400, pg_temp.h(d, 'FR BOSS-CT1-26/1', 48400, null), null,
         '00000000-0000-0000-0000-0000000000f1');
  perform pg_temp.ok('2 recebida sem avisos: ' || coalesce(r->>'mensagem', ''), r->>'estado' = 'feito' and r->>'numero' = 'FR BOSS-CT1-26/1');
  perform pg_temp.ok('2 factura em contingência, menção, hora do aparelho', exists (select 1 from public.invoices i where i.id = (r->>'invoice_id')::uuid
     and i.submission_status = 'contingency' and i.notes like 'Emitido em contingência%' and i.system_entry_date < now() - interval '19 minutes' and i.client_id = '00000000-0000-0000-0000-0000000000fa'));
  perform pg_temp.ok('2 matrícula e Setembro pagas, multa de 2 000 na cobrança', (select count(*) from educacao.cobrancas where pagamento_id = (r->>'pagamento_id')::uuid and estado = 'paga') = 2
     and (select multa from educacao.cobrancas where id::text = pg_temp.c('c1', 'propina', '2026-09-01')) = 2000);
  perform pg_temp.ok('2 pagamento: total, multa, cliente e linhas como o pagar', (select total = 48400 and multa = 2000 and cliente_nome = 'Marta Encarregada' from educacao.pagamentos where id = (r->>'pagamento_id')::uuid)
     and (select string_agg(descricao, '|' order by ordem) from educacao.pagamento_linhas where pagamento_id = (r->>'pagamento_id')::uuid) = 'Matrícula|Propina de Setembro de 2026 · 5.ª classe A|Multa por atraso · Setembro de 2026|Uniforme'
     and (select count(*) from educacao.pagamento_formas where pagamento_id = (r->>'pagamento_id')::uuid) = 2);
  perform pg_temp.ok('2 conta no dia (pagamentos_do_dia)', jsonb_array_length(educacao.pagamentos_do_dia()) = 1);
  -- 3. Repetida
  r := educacao.pagar_contingencia((select id from ap), s, 1, now() - interval '20 minutes', d, '00000000-0000-0000-0000-0000000000c1', l,
         '[{"forma":"numerario","valor":48400}]', 48400, 'x', null, null);
  perform pg_temp.ok('3 repetida não grava duas vezes', (r->>'repetida')::boolean and (select count(*) from educacao.pagamentos) = 1);
end $$;

-- 4. Fora de ordem
do $$
declare s uuid := (select id from public.invoice_series where offline_terminal is not null and series_year = 2026);
        d date := (now() at time zone 'Africa/Luanda')::date;
begin
  perform educacao.pagar_contingencia((select id from ap), s, 3, now(), d, '00000000-0000-0000-0000-0000000000c2',
    jsonb_build_array(jsonb_build_object('cobranca', pg_temp.c('c2', 'matricula', null), 'nome', 'Matrícula', 'quantidade', 1, 'preco', 15000, 'taxa', 0, 'isencao', 'M11', 'subtotal', 15000, 'iva', 0)),
    '[{"forma":"numerario","valor":15000}]', 15000, 'x');
  perform pg_temp.ok('4 fora de ordem devia falhar', false);
exception when others then perform pg_temp.ok('4 fora de ordem recusada: ' || sqlerrm, sqlerrm like '%seguem por ordem%');
end $$;

-- 5. Bruno paga Outubro sem Setembro, com nome e NIF do encarregado escritos no aparelho.
do $$
declare s uuid := (select id from public.invoice_series where offline_terminal is not null and series_year = 2026);
        d date := (now() at time zone 'Africa/Luanda')::date;
        h text := (select hash from public.invoices where series_id = (select id from public.invoice_series where offline_terminal is not null and series_year = 2026) and invoice_number = 1);
        r jsonb;
begin
  r := educacao.pagar_contingencia((select id from ap), s, 2, now(), d, '00000000-0000-0000-0000-0000000000c2',
    jsonb_build_array(jsonb_build_object('cobranca', pg_temp.c('c2', 'propina', '2026-10-01'), 'nome', 'Propina de Outubro', 'quantidade', 1, 'preco', 20000, 'taxa', 0, 'isencao', 'M11', 'subtotal', 20000, 'iva', 0)),
    '[{"forma":"transferencia","valor":20000}]', 20000, pg_temp.h(d, 'FR BOSS-CT1-26/2', 20000, h), '{"nome":"Nuno  Encarregado","nif":"5417 0379 21","encarregado":true}');
  perform pg_temp.ok('5 aviso da ordem: ' || coalesce(r->>'mensagem', ''), r->>'estado' = 'aviso' and r->>'mensagem' like '%pela ordem%' and r->>'mensagem' not like '%hash%');
  perform pg_temp.ok('5 cliente criado pelo NIF e ligado ao encarregado', exists (select 1 from public.billing_clients bc join educacao.encarregados e on e.client_id = bc.id
     where bc.nif = '5417037921' and bc.name = 'Nuno Encarregado' and bc.client_type = 'empresa' and e.id = '00000000-0000-0000-0000-0000000000d2' and e.nif = '5417037921'));
end $$;

-- 6. Setembro da Ana outra vez (já paga) com o dia fechado e pagamentos que não somam.
do $$
declare s uuid := (select id from public.invoice_series where offline_terminal is not null and series_year = 2026);
        d date := (now() at time zone 'Africa/Luanda')::date;
        r jsonb;
begin
  insert into educacao.fechos (company_id, escola_id, dia, resumo) values ('00000000-0000-0000-0000-00000000c0c0', '00000000-0000-0000-0000-0000000000e1', d, '{}');
  r := educacao.pagar_contingencia((select id from ap), s, 3, now(), d, '00000000-0000-0000-0000-0000000000c1',
    jsonb_build_array(jsonb_build_object('cobranca', pg_temp.c('c1', 'propina', '2026-09-01'), 'nome', 'Propina de Setembro', 'quantidade', 1, 'preco', 20000, 'taxa', 0, 'isencao', 'M11', 'subtotal', 20000, 'iva', 0)),
    '[{"forma":"numerario","valor":19000}]', 20000, 'x', '{"id":"00000000-0000-0000-0000-0000000000f9"}');
  perform pg_temp.ok('6 avisos: já paga, dia fechado, pagamentos, hash', r->>'estado' = 'aviso' and r->>'mensagem' like '%já estava paga%' and r->>'mensagem' like '%já estava fechado%'
     and r->>'mensagem' like '%não somam%' and r->>'mensagem' like '%hash%' and r->>'cliente' = 'Consumidor final');
  perform pg_temp.ok('6 Setembro continua ligado ao primeiro pagamento', (select g.numero from educacao.cobrancas c join educacao.pagamentos g on g.id = c.pagamento_id where c.id::text = pg_temp.c('c1', 'propina', '2026-09-01')) = 'FR BOSS-CT1-26/1');
end $$;

-- 7. Linha com contas erradas: recusada (a série não avança).
do $$
declare s uuid := (select id from public.invoice_series where offline_terminal is not null and series_year = 2026);
begin
  perform educacao.pagar_contingencia((select id from ap), s, 4, now(), (now() at time zone 'Africa/Luanda')::date, '00000000-0000-0000-0000-0000000000c1',
    jsonb_build_array(jsonb_build_object('produto', '00000000-0000-0000-0000-0000000000b3', 'nome', 'Uniforme', 'quantidade', 1, 'preco', 5000, 'taxa', 14, 'subtotal', 5000, 'iva', 600)),
    '[{"forma":"numerario","valor":5600}]', 5600, 'x');
  perform pg_temp.ok('7 linha errada devia falhar', false);
exception when others then perform pg_temp.ok('7 linha errada recusada: ' || sqlerrm, sqlerrm like '%linhas%');
end $$;

-- 8. O professor não recebe.
do $$
begin
  perform set_config('t.uid', '00000000-0000-0000-0000-0000000000f2', false);
  perform educacao.contingencia_preparar((select id from ap));
  perform pg_temp.ok('8 professor devia ser recusado', false);
exception when others then perform pg_temp.ok('8 professor recusado: ' || sqlerrm, sqlerrm like '%Sem permissão%');
end $$;
select set_config('t.uid', '00000000-0000-0000-0000-0000000000f1', false);

-- 9. Período sem internet e preparar depois (o último número e hash vêm do BOSS; as pagas saem da lista).
do $$
declare r jsonb;
begin
  r := educacao.contingencia_periodo((select id from ap), now() - interval '1 hour', now(), 'FR BOSS-CT1-26/1', 'FR BOSS-CT1-26/3', 3);
  perform pg_temp.ok('9 período registado', exists (select 1 from public.contingencia_periodos where origem = 'educacao' and facturas = 3));
  r := educacao.contingencia_preparar((select id from ap));
  perform pg_temp.ok('9 preparar: último número 3 e hash da n.º 3', (r->'series'->0->>'ultimo_numero')::int = 3
     and r->'series'->0->>'ultimo_hash' = (select hash from public.invoices where full_number = 'FR BOSS-CT1-26/3'));
  perform pg_temp.ok('9 preparar: Ana já sem matrícula nem Setembro', (select count(*) from jsonb_array_elements(r->'cobrancas') x where x->>'aluno_id' = '00000000-0000-0000-0000-0000000000c1') = 5);
end $$;

-- 10. Desligada na escola.
do $$
declare r jsonb;
begin
  update educacao.definicoes set contingencia = false;
  r := educacao.contingencia_preparar((select id from ap));
  perform pg_temp.ok('10 desligada: não prepara', not (r->>'ligada')::boolean and r->'series' is null);
  update educacao.definicoes set contingencia = true;
end $$;

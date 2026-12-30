-- Provas do corte das fraudes no BOSS Educação. Cada prova escreve OK ou FALHA.
-- Pessoas: f1 secretaria, f4 direcção da equipa, f3 dona (o stub de is_owner_or_manager lê t.dono).
\set ON_ERROR_STOP 0
create function pg_temp.ok(p_nome text, p_cond boolean) returns void language plpgsql as $$
begin raise notice '%', case when coalesce(p_cond, false) then 'OK    ' else 'FALHA ' end || p_nome; end $$;
create function pg_temp.quem(p text, p_dono boolean default false) returns void language sql as $$
  select set_config('t.uid', '00000000-0000-0000-0000-0000000000' || p, false), set_config('t.dono', p_dono::text, false) $$;
create function pg_temp.erro(p_sql text) returns text language plpgsql as $$
begin execute p_sql; return null; exception when others then return sqlerrm; end $$;
create function pg_temp.c(p_aluno text, p_tipo text, p_mes date) returns uuid language sql as $$
  select id from educacao.cobrancas where aluno_id = ('00000000-0000-0000-0000-0000000000' || p_aluno)::uuid and tipo = p_tipo and mes is not distinct from p_mes $$;

-- 1. Multa perdoada: a secretaria continua sem poder; a direcção pode e fica para conferir, com aviso à dona.
do $$
declare e text; r jsonb;
begin
  perform pg_temp.quem('f1');
  e := pg_temp.erro($q$ select educacao.pagar('00000000-0000-0000-0000-0000000000c1', array[pg_temp.c('c1', 'matricula', null), pg_temp.c('c1', 'propina', '2026-09-01')], 'numerario', null, null, null, true) $q$);
  perform pg_temp.ok('1 secretaria não perdoa: ' || coalesce(e, '(passou)'), e like 'Só a direcção%');
  perform pg_temp.quem('f4');
  r := educacao.pagar('00000000-0000-0000-0000-0000000000c1', array[pg_temp.c('c1', 'matricula', null), pg_temp.c('c1', 'propina', '2026-09-01')], 'numerario', null, null, null, true);
  perform pg_temp.ok('1 direcção recebe sem multa (35 000)', (r->>'total')::numeric = 35000);
  perform pg_temp.ok('1 multa perdoada de 2 000 para conferir', exists (select 1 from educacao.para_conferir where tipo = 'multa_perdoada' and valor = 2000
     and por = '00000000-0000-0000-0000-0000000000f4' and mensagem like 'Multa perdoada: Ana Aluna (processo n.º 1), 2000 Kz na factura%'));
  perform pg_temp.ok('1 a dona recebeu o aviso', exists (select 1 from public.notifications where user_id = '00000000-0000-0000-0000-0000000000f3' and message like 'Diogo Director: Multa perdoada%'));
  perform pg_temp.ok('1 a função antiga não está exposta', not has_function_privilege('authenticated', 'educacao._pagar_base(uuid, uuid[], text, jsonb, jsonb, uuid, boolean)', 'execute'));
  -- Receber normal (com multa): nada para conferir.
  perform pg_temp.quem('f1');
  r := educacao.pagar('00000000-0000-0000-0000-0000000000c1', array[pg_temp.c('c1', 'propina', '2026-10-01')], 'numerario');
  perform pg_temp.ok('1 secretaria recebe Outubro com multa (22 000), nada a conferir', (r->>'total')::numeric = 22000 and (select count(*) from educacao.para_conferir) = 1);
end $$;

-- 2. Dispensa, desconto, bolsa e matrícula anulada ficam para conferir.
do $$
declare m uuid := (select id from educacao.matriculas where aluno_id = '00000000-0000-0000-0000-0000000000c2');
begin
  perform pg_temp.quem('f4');
  perform educacao.cobranca_dispensar(pg_temp.c('c2', 'propina', '2026-09-01'), 'Irmão com bolsa social');
  perform pg_temp.ok('2 dispensa para conferir com o valor', exists (select 1 from educacao.para_conferir where tipo = 'cobranca_dispensada' and valor = 20000
     and mensagem like 'Dispensada: Propina de Setembro%de Bruno Aluno (20000 Kz). Motivo: Irmão com bolsa social'));
  perform educacao.matricula_desconto(m, 50, 'Filho de professor');
  perform pg_temp.ok('2 desconto para conferir', exists (select 1 from educacao.para_conferir where tipo = 'desconto' and mensagem = 'Desconto de Bruno Aluno: de 0% para 50%. Motivo: Filho de professor'));
  perform educacao.matricula_desconto(m, 50, 'Filho de professor');
  perform pg_temp.ok('2 o mesmo desconto outra vez não repete', (select count(*) from educacao.para_conferir where tipo = 'desconto') = 1);
  perform educacao.matricula_estado(m, 'anulada', 'Saiu da escola');
  perform pg_temp.ok('2 matrícula anulada para conferir, com o que ficou por pagar', exists (select 1 from educacao.para_conferir where tipo = 'matricula_anulada'
     and mensagem like 'Matrícula anulada: Bruno Aluno. Ficaram % Kz em propinas por pagar. Motivo: Saiu da escola'));
  perform pg_temp.ok('2 dona avisada da dispensa e do desconto (não da anulação)', (select count(*) from public.notifications) = 3);
end $$;

-- 3. Sem internet: propina abaixo do valor e multa perdoada pela secretaria.
do $$
declare
  ap uuid := '11111111-1111-4111-8111-111111111111'; s uuid; r jsonb; d date := (now() at time zone 'Africa/Luanda')::date;
  h text;
begin
  perform pg_temp.quem('f1');
  perform educacao.contingencia_preparar(ap);
  s := (select id from public.invoice_series where offline_terminal is not null and series_year = 2026);
  h := encode(extensions.digest(d::text || ';FR BOSS-CT1-26/1;' || 10000::numeric(15,2)::text || ';0', 'sha256'), 'hex');
  r := educacao.pagar_contingencia(ap, s, 1, now() - interval '5 minutes', d, '00000000-0000-0000-0000-0000000000c1',
         jsonb_build_array(jsonb_build_object('cobranca', pg_temp.c('c1', 'propina', '2026-11-01'), 'produto', '00000000-0000-0000-0000-0000000000b1',
           'nome', 'Propina de Novembro', 'quantidade', 1, 'preco', 10000, 'taxa', 0, 'isencao', 'M11', 'subtotal', 10000, 'iva', 0)),
         '[{"forma":"numerario","valor":10000}]', 10000, h, null, '00000000-0000-0000-0000-0000000000f1');
  perform pg_temp.ok('3 factura entra (já impressa) mas com aviso: ' || coalesce(r->>'mensagem', ''), r->>'numero' = 'FR BOSS-CT1-26/1' and r->>'estado' = 'aviso'
     and r->>'mensagem' like '%saiu por 10000 Kz e no BOSS vale 20000 Kz.%' and r->>'mensagem' like '%A multa de%(2000 Kz) saiu perdoada por quem não é da direcção.%');
  perform pg_temp.ok('3 para conferir, por quem emitiu, dona avisada', exists (select 1 from educacao.para_conferir where tipo = 'sem_internet' and por = '00000000-0000-0000-0000-0000000000f1'
     and mensagem like 'Factura FR BOSS-CT1-26/1 sem internet (Ana Aluna):%') and (select count(*) from public.notifications) = 4);
  r := educacao.pagar_contingencia(ap, s, 1, now(), d, '00000000-0000-0000-0000-0000000000c1', '[]', '[]', 10000, h);
  perform pg_temp.ok('3 repetida não volta a conferir', (r->>'repetida')::boolean and (select count(*) from educacao.para_conferir where tipo = 'sem_internet') = 1);
end $$;

-- 4. Sem internet pela direcção, com a multa perdoada: só a regra de valor; certo = sem avisos.
do $$
declare ap uuid := '11111111-1111-4111-8111-111111111111'; s uuid := (select id from public.invoice_series where offline_terminal is not null and series_year = 2026);
  r jsonb; d date := (now() at time zone 'Africa/Luanda')::date; h text;
begin
  perform pg_temp.quem('f1');
  h := encode(extensions.digest(d::text || ';FR BOSS-CT1-26/2;' || 20000::numeric(15,2)::text || ';' || (select hash from public.invoices where series_id = s and invoice_number = 1), 'sha256'), 'hex');
  r := educacao.pagar_contingencia(ap, s, 2, now() - interval '4 minutes', d, '00000000-0000-0000-0000-0000000000c1',
         jsonb_build_array(jsonb_build_object('cobranca', pg_temp.c('c1', 'propina', '2026-12-01'), 'produto', '00000000-0000-0000-0000-0000000000b1',
           'nome', 'Propina de Dezembro', 'quantidade', 1, 'preco', 20000, 'taxa', 0, 'isencao', 'M11', 'subtotal', 20000, 'iva', 0)),
         '[{"forma":"numerario","valor":20000}]', 20000, h, null, '00000000-0000-0000-0000-0000000000f4');
  perform pg_temp.ok('4 emitida pela direcção sem multa: sem avisos novos (' || coalesce(r->>'mensagem', 'nenhum') || ')',
     coalesce(r->>'mensagem', '') not like '%multa%' and coalesce(r->>'mensagem', '') not like '%vale%');
end $$;

-- 5. Fecho: secretaria e direcção vêem; só a direcção marca conferido.
do $$
declare f jsonb; e text;
begin
  perform pg_temp.quem('f1');
  f := educacao.fecho();
  perform pg_temp.ok('5 fecho com para conferir (' || jsonb_array_length(f->'para_conferir') || ')', jsonb_array_length(f->'para_conferir') = 5 and f ? 'dinheiro');
  e := pg_temp.erro(format('select educacao.conferido(%L)', f->'para_conferir'->0->>'id'));
  perform pg_temp.ok('5 secretaria não marca conferido', e like 'Sem permissão%');
  perform educacao.fechar(null, 'Tudo certo');
  perform pg_temp.quem('f4');
  f := educacao.conferido((f->'para_conferir'->0->>'id')::uuid);
  perform pg_temp.ok('5 direcção marca conferido', exists (select 1 from jsonb_array_elements(f) x where (x->>'visto')::boolean and x->>'visto_por' = 'Diogo Director'));
  f := educacao.fecho();
  perform pg_temp.ok('5 dia fechado continua a mostrar o que está por conferir, já com o visto', (f->>'ja_fechado')::boolean
     and exists (select 1 from jsonb_array_elements(f->'para_conferir') x where (x->>'visto')::boolean));
end $$;

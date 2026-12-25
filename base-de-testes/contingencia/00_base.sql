-- Réplica mínima do BOSS para provar as migrações da Educação sem internet num Postgres local (porta 5499).
-- A facturação (séries, numeração, hash, AGT, imutabilidade das linhas) é cópia da réplica do boss-hotel
-- (base-de-testes/contingencia/01_extra.sql), feita com os gatilhos da produção de 25/12/2026.
-- auth.uid() lê t.uid; public.is_owner_or_manager lê t.dono.
create schema if not exists extensions;
create extension if not exists pgcrypto schema extensions;
do $$ begin
  create role anon; create role authenticated; create role service_role; create role authenticator;
exception when duplicate_object then null; end $$;
alter role authenticator set pgrst.db_schemas = 'public, graphql_public';
create schema if not exists auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid', true),'')::uuid $$;
create table public.companies (id uuid primary key, name text, nif text, address text);
create table public.profiles (id uuid primary key, full_name text, company_id uuid, email text, phone text);
create table public.establishments (id uuid primary key, company_id uuid, name text, code text, address text, phone text);
create table public.establishment_members (user_id uuid, establishment_id uuid, company_id uuid);
create table public.billing_settings (company_id uuid, city text, phone text);
create table public.warehouses (id uuid primary key default gen_random_uuid(), company_id uuid, establishment_id uuid, is_active boolean default true, is_default boolean default true, created_at timestamptz default now());
create table public.billing_clients (id uuid primary key default gen_random_uuid(), company_id uuid, name text, nif text, client_type text, email text, phone text, is_active boolean default true, created_at timestamptz default now());
create table public.billing_products (id uuid primary key default gen_random_uuid(), company_id uuid, name text, category text, price numeric default 0, vat_rate numeric default 14, promo_price numeric, promo_until date, tax_exemption_code text, is_active boolean default true);
create function public.product_current_price(p numeric, pp numeric, pu date) returns numeric language sql as $$ select coalesce(case when pp is not null and (pu is null or pu >= current_date) then pp end, p) $$;
create function public.get_user_company_id(uuid) returns uuid language sql as $$ select '00000000-0000-0000-0000-00000000c0c0'::uuid $$;
create function public.is_owner_or_manager(uuid) returns boolean language sql as $$ select coalesce(nullif(current_setting('t.dono', true), '')::boolean, false) $$;
create function public.establishment_working_house(uuid, uuid) returns uuid language sql as $$ select null::uuid $$;
create function public.establishment_scope_of(uuid) returns uuid[] language sql as $$ select null::uuid[] $$;
create function public.company_module_state(uuid, text) returns text language sql as $$ select 'activo' $$;
create function public.company_module_activate(text) returns jsonb language sql as $$ select '{}'::jsonb $$;
create function public.company_module_blocker(uuid, text) returns text language sql as $$ select null::text $$;
create function public.regime_sem_iva_codigo(uuid) returns text language sql as $$ select nullif(current_setting('t.regime', true), '') $$;
create table public.invoice_series (id uuid primary key default gen_random_uuid(), company_id uuid, establishment_id uuid, document_type text,
  series_code text, series_year int, current_number int default 0, is_active boolean default true, offline_terminal text, description text, agt_series_code text);

create table public.invoices (id uuid primary key default gen_random_uuid(), company_id uuid, client_id uuid, document_type text, issue_date date, due_date date,
  series_id uuid, invoice_number int, full_number text, subtotal numeric(15,2), total_vat numeric(15,2), total numeric(15,2), retention_rate numeric, global_discount_rate numeric,
  currency text, settlement_amount numeric, is_self_billing boolean, warehouse_id uuid, establishment_id uuid, notes text, system_entry_date timestamptz,
  submission_status text, status text default 'draft', issued_by uuid, hash text, previous_hash text, issued_at timestamptz, credit_note_ref uuid, nc_settlement text,
  payment_method text, public_token uuid default gen_random_uuid());
create table public.invoice_items (id uuid primary key default gen_random_uuid(), invoice_id uuid, company_id uuid, product_id uuid, description text, quantity numeric,
  unit_price numeric, vat_rate numeric, discount_percent numeric, tax_exemption_code text, subtotal numeric, vat_amount numeric, total numeric, sort_order int,
  reference_document_no text, reference_item_line_no int, reference_reason text);
create table public.invoice_audit_log (company_id uuid, invoice_id uuid, user_id uuid, action text, details jsonb);
create table public.document_payments (invoice_id uuid, company_id uuid, line_no int, source_document_no text, source_document_date date, credit_amount numeric, debit_amount numeric, payment_method text, payment_date date);

-- Numeração: séries normais pelo contador; séries com dono só com loja.contingencia = 'on' e o número seguinte (produção).
create function public.assign_invoice_number() returns trigger language plpgsql as $$
declare v_series_code text; v_next_num int; sr public.invoice_series;
begin
  IF NEW.series_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.invoice_series s WHERE s.id = NEW.series_id AND s.offline_terminal IS NOT NULL) THEN
    IF coalesce(current_setting('loja.contingencia', true), '') <> 'on' THEN
      RAISE EXCEPTION 'Esta série é só para as facturas emitidas sem internet no BOSS Loja.' USING ERRCODE = '23514';
    END IF;
    SELECT s.series_code, s.current_number INTO v_series_code, v_next_num FROM public.invoice_series s WHERE s.id = NEW.series_id AND s.company_id = NEW.company_id FOR UPDATE;
    IF NEW.invoice_number IS DISTINCT FROM v_next_num + 1 THEN
      RAISE EXCEPTION 'O número % não é o seguinte da série % (o seguinte é %).', NEW.invoice_number, v_series_code, v_next_num + 1 USING ERRCODE = '23514';
    END IF;
    UPDATE public.invoice_series SET current_number = NEW.invoice_number WHERE id = NEW.series_id;
    NEW.full_number := NEW.document_type || ' ' || v_series_code || '/' || NEW.invoice_number;
    RETURN NEW;
  END IF;
  select * into sr from public.invoice_series x where x.company_id = new.company_id and x.document_type = new.document_type and x.offline_terminal is null and x.is_active limit 1;
  if sr.id is null then
    insert into public.invoice_series (company_id, document_type, series_code, series_year) values (new.company_id, new.document_type, '2026', 2026) returning * into sr;
  end if;
  update public.invoice_series set current_number = current_number + 1 where id = sr.id returning current_number into v_next_num;
  new.series_id := sr.id; new.invoice_number := v_next_num; new.full_number := new.document_type || ' ' || sr.series_code || '/' || v_next_num;
  return new;
end $$;
create trigger trg_assign_invoice_number before insert on public.invoices for each row execute function public.assign_invoice_number();

CREATE FUNCTION public.generate_invoice_hash() RETURNS trigger LANGUAGE plpgsql AS $function$
DECLARE prev_hash TEXT; hash_input TEXT;
BEGIN
  IF NEW.status = 'issued' AND (OLD.status IS NULL OR OLD.status = 'draft') THEN
    SELECT hash INTO prev_hash FROM public.invoices WHERE series_id = NEW.series_id AND company_id = NEW.company_id
      AND invoice_number < NEW.invoice_number AND status = 'issued' ORDER BY invoice_number DESC LIMIT 1;
    NEW.previous_hash := COALESCE(prev_hash, '0');
    hash_input := NEW.issue_date::TEXT || ';' || NEW.full_number || ';' || NEW.total::TEXT || ';' || NEW.previous_hash;
    NEW.hash := encode(extensions.digest(hash_input::bytea, 'sha256'), 'hex');
    NEW.issued_at := now();
  END IF;
  RETURN NEW;
END; $function$;
create trigger trg_generate_invoice_hash before update on public.invoices for each row execute function public.generate_invoice_hash();

CREATE FUNCTION public.mark_invoice_agt_pending() RETURNS trigger LANGUAGE plpgsql AS $function$
BEGIN
  IF NEW.status = 'issued' AND (OLD.status IS DISTINCT FROM 'issued') AND NEW.document_type IN ('FT','FR','NC','RC','FA','FG','ND','AF')
     AND NEW.submission_status IS NULL THEN
    NEW.submission_status := 'pending'; NEW.system_entry_date := COALESCE(NEW.system_entry_date, now());
  END IF;
  RETURN NEW;
END; $function$;
create trigger trg_invoice_agt_pending before update on public.invoices for each row execute function public.mark_invoice_agt_pending();

CREATE FUNCTION public.enforce_invoice_items_immutability() RETURNS trigger LANGUAGE plpgsql AS $function$
DECLARE parent_locked boolean;
BEGIN
  SELECT (status = 'issued' OR COALESCE(submission_status, '') IN ('sent','submitted','accepted','pending','contingency') OR issued_at IS NOT NULL)
    INTO parent_locked FROM public.invoices WHERE id = COALESCE(NEW.invoice_id, OLD.invoice_id);
  IF COALESCE(parent_locked, false) THEN
    RAISE EXCEPTION 'Linhas de documento fiscal já emitido não podem ser alteradas.' USING ERRCODE = 'check_violation';
  END IF;
  RETURN COALESCE(NEW, OLD);
END; $function$;
create trigger trg_enforce_invoice_items_immutability before insert or delete or update on public.invoice_items for each row execute function public.enforce_invoice_items_immutability();

-- Preço com o IVA incluído (migração 20270611090000_iva_simplificado_e_exclusao_sem_iva.sql).
create or replace function public.preco_com_iva_incluido(p_preco numeric, p_taxa numeric)
returns numeric language sql immutable set search_path = ''
as $$
  select round(coalesce(p_preco, 0), 2)
       + ceil(round(round(coalesce(p_preco, 0) * 100) * coalesce(p_taxa, 0) * 100) / 10000) / 100
$$;

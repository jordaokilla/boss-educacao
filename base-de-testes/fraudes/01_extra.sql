-- O que a réplica da contingência não tem e o corte das fraudes usa: papéis da empresa, nível de acesso e o sino.
create type public.app_role as enum ('owner', 'manager', 'member');
create table public.user_roles (user_id uuid, company_id uuid, role public.app_role);
alter table public.profiles add column if not exists access_level text default 'colaborador';
create table public.notifications (id uuid primary key default gen_random_uuid(), company_id uuid, user_id uuid, type text, title text,
  message text, link text, reference_id uuid, is_read boolean default false, created_at timestamptz default now());

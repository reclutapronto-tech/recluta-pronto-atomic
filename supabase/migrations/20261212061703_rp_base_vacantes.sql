-- BORRADOR PARA REVISION. Generar migracion versionada mediante Supabase CLI.
-- Proyecto objetivo: recluta-pronto-atomic. No aplicar al proyecto anterior.
-- Sin registros de negocio, sin modificar tablas ni politicas de Atomic existentes.
-- Solo administradores activos pueden acceder a los recursos nuevos en esta fase.
begin;

create table public.rp_plants (
  id bigint generated always as identity primary key,
  source_id text not null unique check (btrim(source_id) <> ''),
  name text not null check (btrim(name) <> ''),
  address text,
  municipality text,
  state text,
  postal_code text,
  map_url text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Una ubicacion fisica puede ser compartida por distintas empresas.
create table public.rp_plant_companies (
  plant_id bigint not null references public.rp_plants(id) on delete restrict,
  company_id bigint not null references public.companies(id) on delete restrict,
  primary key (plant_id, company_id)
);
create index rp_plant_companies_company_idx on public.rp_plant_companies(company_id);

create table public.rp_jobs (
  id bigint generated always as identity primary key,
  source_id text not null unique check (btrim(source_id) <> ''),
  company_id bigint not null references public.companies(id) on delete restrict,
  plant_id bigint references public.rp_plants(id) on delete restrict,
  title text not null check (btrim(title) <> ''),
  category text,
  status text not null default 'pending_validation' check (status in ('active','suspended','closed','pending_validation','historical')),
  last_confirmed_on date,
  reported_openings integer check (reported_openings >= 0),
  openings_reported_on date,
  currency text not null default 'MXN' check (currency = 'MXN'),
  daily_salary numeric(12,2) check (daily_salary >= 0),
  weekly_base numeric(12,2) check (weekly_base >= 0),
  weekly_gross numeric(12,2) check (weekly_gross >= 0),
  weekly_net numeric(12,2) check (weekly_net >= 0),
  weekly_reported_total numeric(12,2) check (weekly_reported_total >= 0),
  salary_note text,
  education text,
  experience_months integer check (experience_months >= 0),
  age_min smallint check (age_min >= 0),
  age_max smallint check (age_max >= 0),
  compensation_details jsonb check (jsonb_typeof(compensation_details) = 'object'),
  profile_details jsonb check (jsonb_typeof(profile_details) = 'object'),
  schedule_details jsonb check (jsonb_typeof(schedule_details) = 'object'),
  benefits jsonb check (jsonb_typeof(benefits) = 'array'),
  required_documents jsonb check (jsonb_typeof(required_documents) = 'array'),
  hiring_steps jsonb check (jsonb_typeof(hiring_steps) = 'array'),
  transport_details jsonb check (jsonb_typeof(transport_details) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint rp_jobs_plant_company_fk foreign key (plant_id, company_id)
    references public.rp_plant_companies(plant_id, company_id) on delete restrict,
  constraint rp_jobs_age_order check (age_min is null or age_max is null or age_min <= age_max),
  constraint rp_jobs_reported_openings_date check (reported_openings is null or openings_reported_on is not null),
  constraint rp_jobs_active_confirmed check (status <> 'active' or last_confirmed_on is not null)
);
create index rp_jobs_company_idx on public.rp_jobs(company_id);
create index rp_jobs_plant_idx on public.rp_jobs(plant_id);
create index rp_jobs_status_idx on public.rp_jobs(status);

create function public.rp_touch_job_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.rp_touch_job_updated_at() from public, anon, authenticated;
create trigger rp_jobs_touch before update on public.rp_jobs
for each row execute function public.rp_touch_job_updated_at();

create table public.rp_job_assignments (
  job_id bigint not null references public.rp_jobs(id) on delete restrict,
  sales_id bigint not null references public.sales(id) on delete restrict,
  active boolean not null default true,
  assigned_at timestamptz not null default now(),
  primary key(job_id, sales_id)
);
create index rp_job_assignments_sales_idx on public.rp_job_assignments(sales_id);

-- Evidencia administrativa sanitizada. Nunca guardar credenciales ni datos personales.
create table public.rp_job_sources (
  id bigint generated always as identity primary key,
  job_id bigint not null references public.rp_jobs(id) on delete restrict,
  source_ref text not null check (btrim(source_ref) <> ''),
  observed_on date,
  original_excerpt text,
  pending_validation text,
  created_at timestamptz not null default now()
);
create index rp_job_sources_job_idx on public.rp_job_sources(job_id);

-- Los originales se identifican por contenido. Una ruta puede reutilizarse.
-- Los archivos de candidatos y documentos con accesos compartidos quedan fuera.
create table public.rp_job_assets (
  id bigint generated always as identity primary key,
  job_id bigint not null references public.rp_jobs(id) on delete restrict,
  title text not null check (btrim(title) <> ''),
  category text not null check (category in ('logo','cover','flyer','route','map','route_photo','interview_pass','transport_pass','induction_pass','application_form','official_document','vacancy_capture','photo','video')),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  storage_path text not null,
  mime_type text not null check (mime_type in ('image/png','image/jpeg','image/webp','application/pdf','video/mp4')),
  bytes bigint not null check (bytes > 0),
  access_level text not null default 'administrative' check (access_level in ('job_sheet','administrative','restricted')),
  approval_status text not null default 'pending' check (approval_status in ('pending','approved','rejected')),
  active boolean not null default true,
  source_ref text not null check (btrim(source_ref) <> ''),
  collected_on date,
  reviewed_at timestamptz,
  reviewed_by bigint references public.sales(id) on delete restrict,
  sort_order integer not null default 0 check (sort_order >= 0),
  created_at timestamptz not null default now(),
  constraint rp_job_assets_content_path check (storage_path ~ ('^originales/' || sha256 || '\.(png|jpg|jpeg|webp|pdf|mp4)$')),
  constraint rp_job_assets_review check (approval_status = 'pending' or (reviewed_at is not null and reviewed_by is not null)),
  unique (job_id, sha256, category)
);

-- Politicas deliberadamente cerradas en fase 2A: no acceso a reclutadores todavia.
-- sales es el registro de identidad nativo, no user_metadata.
do $$
declare
  tbl text;
  seq_name text;
  admin_check constant text := '(exists (select 1 from public.sales s where s.user_id = (select auth.uid()) and s.administrator is true and s.disabled is false))';
begin
  foreach tbl in array array['rp_plants','rp_plant_companies','rp_jobs','rp_job_assignments','rp_job_sources','rp_job_assets'] loop
    execute format('alter table public.%I enable row level security', tbl);
    execute format('revoke all on table public.%I from public, anon, authenticated', tbl);
    execute format('grant select, insert, update on table public.%I to authenticated', tbl);
    execute format('grant all on table public.%I to service_role', tbl);
    execute format('create policy rp_admin_read on public.%I for select to authenticated using (%s)', tbl, admin_check);
    execute format('create policy rp_admin_insert on public.%I for insert to authenticated with check (%s)', tbl, admin_check);
    execute format('create policy rp_admin_update on public.%I for update to authenticated using (%s) with check (%s)', tbl, admin_check, admin_check);
    if tbl in ('rp_plants','rp_jobs','rp_job_sources','rp_job_assets') then
      seq_name := pg_get_serial_sequence(format('public.%I',tbl),'id');
      execute format('revoke all on sequence %s from public, anon, authenticated', seq_name);
      execute format('grant usage, select on sequence %s to authenticated, service_role', seq_name);
    end if;
  end loop;
end;
$$;

-- Bucket separado del bucket publico attachments de Atomic.
insert into storage.buckets (id,name,public)
values ('rp-vacantes-privado','rp-vacantes-privado',false);

create policy rp_vacantes_admin_read on storage.objects for select to authenticated
using (bucket_id = 'rp-vacantes-privado' and exists (
  select 1 from public.sales s where s.user_id = (select auth.uid()) and s.administrator is true and s.disabled is false
));
create policy rp_vacantes_admin_upload on storage.objects for insert to authenticated
with check (bucket_id = 'rp-vacantes-privado' and name ~ '^originales/[0-9a-f]{64}\.(png|jpg|jpeg|webp|pdf|mp4)$' and exists (
  select 1 from public.sales s where s.user_id = (select auth.uid()) and s.administrator is true and s.disabled is false
));
-- No update/delete policy for this bucket. Upload with upsert:false.
commit;

-- patch-09: الدليل العام (زوّار بدون حساب) + نظام الحجوزات للمستشفيات/السياحة/الخدمات
alter table tenants drop constraint if exists tenants_business_type_check;
alter table tenants add constraint tenants_business_type_check check (business_type in ('retail','pharmacy','supermarket','restaurant','mall','contracting','other','health','tourism','service'));

create table if not exists public_profiles (
  tenant_id uuid primary key references tenants(id) on delete cascade,
  listed boolean not null default false,
  category text not null default 'shop' check (category in ('restaurant','shop','mall','pharmacy','health','tourism','other')),
  subcategory text, description text, logo_url text, cover_url text,
  phone text, whatsapp text, address text, lat double precision, lng double precision,
  hours text, delivers boolean not null default false, show_catalog boolean not null default true,
  updated_at timestamptz not null default now()
);
create index if not exists ix_pp_cat on public_profiles (category) where listed;
create index if not exists ix_pp_geo on public_profiles (lat, lng) where listed;
alter table public_profiles enable row level security;
drop policy if exists p_pp on public_profiles;
create policy p_pp on public_profiles for all to authenticated
  using (cx_is_super() or (tenant_id = cx_my_tenant() and cx_my_role() = 'cfo'))
  with check (cx_is_super() or (tenant_id = cx_my_tenant() and cx_my_role() = 'cfo'));

alter table products add column if not exists is_public boolean not null default true;
create index if not exists ix_prod_pub on products (tenant_id, name) where is_active;

create or replace function pub_search(p_category text default null, p_sub text default null, p_lat double precision default null, p_lng double precision default null, p_q text default null, p_limit int default 20, p_offset int default 0)
returns jsonb language sql stable security definer set search_path=public as $$
  select coalesce(jsonb_agg(r), '[]'::jsonb) from (
    select t.id, t.name, t.code, t.business_type, p.category, p.subcategory, p.logo_url, p.address, p.phone, p.whatsapp, p.delivers, p.hours,
      case when p_lat is null or p_lng is null or p.lat is null or p.lng is null then null
        else round((6371 * 2 * asin(sqrt(least(1, power(sin(radians(p.lat - p_lat) / 2), 2) + cos(radians(p_lat)) * cos(radians(p.lat)) * power(sin(radians(p.lng - p_lng) / 2), 2)))))::numeric, 1) end as distance_km
    from public_profiles p join tenants t on t.id = p.tenant_id
    where p.listed and t.is_active and t.sub_status <> 'expired'
      and (p_category is null or p.category = p_category) and (p_sub is null or p.subcategory = p_sub)
      and (p_q is null or p_q = '' or t.name ilike '%' || p_q || '%' or p.description ilike '%' || p_q || '%')
    order by 13 nulls last, t.name
    limit least(greatest(p_limit, 1), 50) offset greatest(p_offset, 0)
  ) r $$;

create or replace function pub_profile(p_id uuid) returns jsonb language sql stable security definer set search_path=public as $$
  select to_jsonb(x) from (select t.id, t.name, t.code, t.business_type, p.category, p.subcategory, p.description, p.logo_url, p.cover_url, p.phone, p.whatsapp, p.address, p.lat, p.lng, p.hours, p.delivers, p.show_catalog
    from public_profiles p join tenants t on t.id = p.tenant_id where t.id = p_id and p.listed and t.is_active and t.sub_status <> 'expired') x $$;

create or replace function pub_catalog(p_id uuid, p_limit int default 30, p_offset int default 0) returns jsonb language sql stable security definer set search_path=public as $$
  select coalesce(jsonb_agg(r), '[]'::jsonb) from (
    select pr.id, pr.name, pr.price, pr.category, pr.unit from products pr
    where pr.tenant_id = p_id and pr.is_active and pr.is_public
      and exists (select 1 from public_profiles p join tenants t on t.id = p.tenant_id where p.tenant_id = p_id and p.listed and p.show_catalog and t.is_active and t.sub_status <> 'expired')
    order by pr.name limit least(greatest(p_limit, 1), 60) offset greatest(p_offset, 0)) r $$;
grant execute on function pub_search(text,text,double precision,double precision,text,int,int), pub_profile(uuid), pub_catalog(uuid,int,int) to anon, authenticated;

-- نظام الحجوزات (مستشفيات / عيادات / سياحة / خدمات)
create table if not exists svc_services (id uuid primary key default gen_random_uuid(), tenant_id uuid not null references tenants(id) on delete cascade, name text not null, price bigint not null default 0 check (price >= 0), duration_min int not null default 30, is_active boolean not null default true, created_at timestamptz not null default now());
create table if not exists svc_clients (id uuid primary key default gen_random_uuid(), tenant_id uuid not null references tenants(id) on delete cascade, name text not null, phone text, notes text, created_at timestamptz not null default now());
create table if not exists svc_bookings (id uuid primary key default gen_random_uuid(), tenant_id uuid not null references tenants(id) on delete cascade, client_id uuid references svc_clients(id) on delete set null, service_id uuid references svc_services(id) on delete set null, title text not null, starts_at timestamptz not null, duration_min int not null default 30, price bigint not null default 0 check (price >= 0), paid bigint not null default 0 check (paid >= 0), status text not null default 'booked' check (status in ('booked','done','cancelled','no_show')), notes text, created_at timestamptz not null default now());
create index if not exists ix_svc_s on svc_services (tenant_id, name);
create index if not exists ix_svc_c on svc_clients (tenant_id, name);
create index if not exists ix_svc_b on svc_bookings (tenant_id, starts_at desc);
create index if not exists ix_svc_bc on svc_bookings (client_id);
do $$ declare t text; begin foreach t in array array['svc_services','svc_clients','svc_bookings'] loop
  execute format('alter table %I enable row level security', t);
  execute format('drop policy if exists p_%1$s on %1$I', t);
  execute format('create policy p_%1$s on %1$I for all to authenticated using (cx_is_super() or tenant_id = cx_my_tenant()) with check (cx_is_super() or tenant_id = cx_my_tenant())', t);
end loop; end $$;

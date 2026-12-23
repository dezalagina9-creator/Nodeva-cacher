-- patch-14: تأكيد موقع النشاط + بحث الزائر داخل نطاق (محيط) بالكيلومتر
alter table public_profiles add column if not exists location_confirmed boolean not null default false;
drop function if exists pub_search(text,text,double precision,double precision,text,int,int);
create or replace function pub_search(p_category text default null, p_sub text default null, p_lat double precision default null, p_lng double precision default null, p_q text default null, p_limit int default 20, p_offset int default 0, p_radius_km double precision default null)
returns jsonb language sql stable security definer set search_path=public as $$
  select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from (
    select z.id, z.name, z.code, z.business_type, z.category, z.subcategory, z.logo_url, z.address, z.phone, z.whatsapp, z.delivers, z.hours, round(z.d::numeric, 1) as distance_km from (
      select t.id, t.name, t.code, t.business_type, p.category, p.subcategory, p.logo_url, p.address, p.phone, p.whatsapp, p.delivers, p.hours,
        case when p_lat is null or p_lng is null or not p.location_confirmed or p.lat is null or p.lng is null then null
          else 6371 * 2 * asin(sqrt(least(1, power(sin(radians(p.lat - p_lat) / 2), 2) + cos(radians(p_lat)) * cos(radians(p.lat)) * power(sin(radians(p.lng - p_lng) / 2), 2)))) end as d
      from public_profiles p join tenants t on t.id = p.tenant_id
      where p.listed and t.is_active and t.sub_status <> 'expired'
        and (p_category is null or p.category = p_category) and (p_sub is null or p.subcategory = p_sub)
        and (p_q is null or p_q = '' or t.name ilike '%' || p_q || '%' or p.description ilike '%' || p_q || '%')
    ) z where (p_radius_km is null or (z.d is not null and z.d <= p_radius_km))
    order by z.d nulls last, z.name
    limit least(greatest(p_limit, 1), 50) offset greatest(p_offset, 0)
  ) r $$;
grant execute on function pub_search(text,text,double precision,double precision,text,int,int,double precision) to anon, authenticated;

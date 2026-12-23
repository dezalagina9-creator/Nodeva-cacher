-- patch-18: صورة المنتج في المتجر العام
alter table products add column if not exists image_url text;
create or replace function pub_catalog(p_id uuid, p_limit int default 30, p_offset int default 0) returns jsonb language sql stable security definer set search_path=public as $$
  select coalesce(jsonb_agg(r), '[]'::jsonb) from (
    select pr.id, pr.name, pr.price, pr.category, pr.unit, pr.image_url from products pr
    where pr.tenant_id = p_id and pr.is_active and pr.is_public
      and exists (select 1 from public_profiles p join tenants t on t.id = p.tenant_id where p.tenant_id = p_id and p.listed and p.show_catalog and t.is_active and t.sub_status <> 'expired')
    order by pr.category nulls last, pr.name limit least(greatest(p_limit, 1), 60) offset greatest(p_offset, 0)) r $$;
grant execute on function pub_catalog(uuid,int,int) to anon, authenticated;

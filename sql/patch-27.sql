-- patch-27: أصناف المطعم من شاشة «الأصناف» (products العامة) تظهر في منيو الزائر وتتطلب، من غير ما المالك يكررها في المنيو
create or replace function rs_public_menu(p_code text, p_table text default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare t tenants; tb dining_tables; res jsonb;
begin
  select * into t from tenants where code = lower(p_code) and is_active and business_type = 'restaurant'; if not found then return null; end if;
  if p_table is not null then select * into tb from dining_tables where token = p_table and tenant_id = t.id and is_active; end if;
  res := jsonb_build_object('tenant', jsonb_build_object('id', t.id, 'name', t.name, 'currency', t.currency, 'delivery_fee', coalesce((t.settings->>'delivery_fee')::int, 0), 'lat', t.settings->'lat', 'lng', t.settings->'lng', 'accepting', coalesce((t.settings->>'accepting')::boolean, true)),
    'table', case when tb.id is null then null else jsonb_build_object('id', tb.id, 'label', tb.label) end,
    'categories', coalesce((select jsonb_agg(to_jsonb(c) order by c.sort, c.name) from (
        select id::text as id, name, name_en, sort from menu_categories where tenant_id = t.id and is_active
        union all
        select 'p:' || pr.category, pr.category, null::text, 900 from products pr where pr.tenant_id = t.id and pr.is_active and pr.is_public and coalesce(pr.category,'') <> '' group by pr.category) c), '[]'::jsonb),
    'items', coalesce((select jsonb_agg(to_jsonb(i) order by i.sort, i.name) from (
        select id::text as id, category_id::text as category_id, name, name_en, description, price::bigint as price, discount_pct, image_url, sort from menu_items where tenant_id = t.id and is_available
        union all
        select pr.id::text, case when coalesce(pr.category,'') <> '' then 'p:' || pr.category else null end, pr.name, null::text, null::text, pr.price::bigint, 0, pr.image_url, 900 from products pr
          where pr.tenant_id = t.id and pr.is_active and pr.is_public and not exists (select 1 from menu_items m where m.tenant_id = t.id and lower(m.name) = lower(pr.name))) i), '[]'::jsonb),
    'builders', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'name', b.name, 'name_en', b.name_en, 'base_price', b.base_price, 'image_url', b.image_url,
        'groups', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'name_en', g.name_en, 'min_pick', g.min_pick, 'max_pick', g.max_pick,
            'options', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name, 'name_en', o.name_en, 'price', o.price, 'image_url', o.image_url, 'max_qty', o.max_qty) order by o.sort, o.name) from menu_builder_options o where o.group_id = g.id and o.is_available), '[]'::jsonb)) order by g.sort, g.name) from menu_builder_groups g where g.builder_id = b.id), '[]'::jsonb)) order by b.sort, b.name)
      from menu_builders b where b.tenant_id = t.id and b.is_available), '[]'::jsonb));
  return res;
end $$;
grant execute on function rs_public_menu(text, text) to anon, authenticated;

-- rs_place_order: يقبل id صنف من products العامة لو مش في menu_items (الدالة الكاملة اتطبقت على القاعدة؛ التعديل: فرع else بيدوّر في menu_items ثم products is_active and is_public ويدخل rest_order_items بـ item_id null وسعر المنتج)

-- patch-22: «ابنِ طلبك» (برجر/بيتزا/ساندويتش…): المالك يعرّف الخطوات والإضافات، والعميل يركّب طلبه والسعر يتحسب في السيرفر
create table if not exists menu_builders (
  id uuid primary key default gen_random_uuid(), tenant_id uuid not null references tenants(id) on delete cascade,
  name text not null, name_en text, base_price int not null default 0 check (base_price >= 0), image_url text, is_available boolean not null default true, sort int not null default 0);
create table if not exists menu_builder_groups (
  id uuid primary key default gen_random_uuid(), tenant_id uuid not null references tenants(id) on delete cascade, builder_id uuid not null references menu_builders(id) on delete cascade,
  name text not null, name_en text, min_pick int not null default 0 check (min_pick >= 0), max_pick int not null default 1 check (max_pick >= 1), sort int not null default 0);
create table if not exists menu_builder_options (
  id uuid primary key default gen_random_uuid(), tenant_id uuid not null references tenants(id) on delete cascade, group_id uuid not null references menu_builder_groups(id) on delete cascade,
  name text not null, name_en text, price int not null default 0 check (price >= 0), image_url text, max_qty int not null default 1 check (max_qty between 1 and 5), is_available boolean not null default true, sort int not null default 0);
create index if not exists ix_mbg_b on menu_builder_groups (builder_id); create index if not exists ix_mbo_g on menu_builder_options (group_id);
do $$ declare t text; begin foreach t in array array['menu_builders','menu_builder_groups','menu_builder_options'] loop
  execute format('alter table %I enable row level security', t);
  execute format('drop policy if exists p_%1$s on %1$I', t);
  execute format('create policy p_%1$s on %1$I for all to authenticated using (tenant_id = cx_my_tenant() and cx_my_role() in (''cfo'',''branch_manager'')) with check (tenant_id = cx_my_tenant() and cx_my_role() in (''cfo'',''branch_manager''))', t);
  execute format('grant select, insert, update, delete on %I to authenticated', t); end loop; end $$;

create or replace function rs_public_menu(p_code text, p_table text default null) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare t tenants; tb dining_tables; res jsonb;
begin
  select * into t from tenants where code = lower(p_code) and is_active and business_type = 'restaurant'; if not found then return null; end if;
  if p_table is not null then select * into tb from dining_tables where token = p_table and tenant_id = t.id and is_active; end if;
  res := jsonb_build_object('tenant', jsonb_build_object('id', t.id, 'name', t.name, 'currency', t.currency, 'delivery_fee', coalesce((t.settings->>'delivery_fee')::int, 0), 'lat', t.settings->'lat', 'lng', t.settings->'lng', 'accepting', coalesce((t.settings->>'accepting')::boolean, true)),
    'table', case when tb.id is null then null else jsonb_build_object('id', tb.id, 'label', tb.label) end,
    'categories', coalesce((select jsonb_agg(to_jsonb(c) order by c.sort, c.name) from (select id, name, name_en, sort from menu_categories where tenant_id = t.id and is_active) c), '[]'::jsonb),
    'items', coalesce((select jsonb_agg(to_jsonb(i) order by i.sort, i.name) from (select id, category_id, name, name_en, description, price, discount_pct, image_url, sort from menu_items where tenant_id = t.id and is_available) i), '[]'::jsonb),
    'builders', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'name', b.name, 'name_en', b.name_en, 'base_price', b.base_price, 'image_url', b.image_url,
        'groups', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'name_en', g.name_en, 'min_pick', g.min_pick, 'max_pick', g.max_pick,
            'options', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name, 'name_en', o.name_en, 'price', o.price, 'image_url', o.image_url, 'max_qty', o.max_qty) order by o.sort, o.name) from menu_builder_options o where o.group_id = g.id and o.is_available), '[]'::jsonb)) order by g.sort, g.name) from menu_builder_groups g where g.builder_id = b.id), '[]'::jsonb)) order by b.sort, b.name)
      from menu_builders b where b.tenant_id = t.id and b.is_available), '[]'::jsonb));
  return res;
end $$;

create or replace function rs_place_order(p_code text, p_table text, p_kind text, p_name text, p_phone text, p_address text, p_lat double precision, p_lng double precision, p_notes text, p_items jsonb, p_customer uuid default null) returns jsonb language plpgsql security definer set search_path=public as $$
declare t tenants; tb dining_tables; br uuid; sub int := 0; fee int := 0; n int; o rest_orders; it jsonb; mi menu_items; q int; cust uuid; ph text := regexp_replace(coalesce(p_phone,''), '[^0-9+]', '', 'g');
  b menu_builders; g menu_builder_groups; pk jsonb; op menu_builder_options; pq int; cnt int; unit int; lbl text; unitp int;
begin
  select * into t from tenants where code = lower(p_code) and is_active and business_type = 'restaurant'; if not found then raise exception 'no_restaurant'; end if;
  if not coalesce((t.settings->>'accepting')::boolean, true) then raise exception 'closed'; end if;
  if p_kind not in ('dine_in','delivery','pickup') then raise exception 'bad_kind'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 60 then raise exception 'no_items'; end if;
  if p_kind = 'dine_in' then select * into tb from dining_tables where token = p_table and tenant_id = t.id and is_active; if not found then raise exception 'bad_table'; end if; br := tb.branch_id;
  else if length(regexp_replace(ph,'\D','','g')) < 8 then raise exception 'phone_required'; end if;
    if p_kind = 'delivery' then if (p_lat is null or p_lng is null or abs(p_lat) > 90 or abs(p_lng) > 180) and coalesce(trim(p_address),'') = '' then raise exception 'address_required'; end if; fee := coalesce((t.settings->>'delivery_fee')::int, 0); end if; end if;
  if br is null then select id into br from branches where tenant_id = t.id and is_active order by created_at limit 1; end if;
  if p_customer is not null then select id into cust from rest_customers where token = p_customer and tenant_id = t.id; end if;
  insert into tenant_counters (tenant_id, name, value) values (t.id, 'rs_order', 1) on conflict (tenant_id, name) do update set value = tenant_counters.value + 1 returning value into n;
  insert into rest_orders (tenant_id, branch_id, order_no, kind, table_id, customer_id, customer_name, phone, address, lat, lng, notes, subtotal, delivery_fee, total)
    values (t.id, br, n, p_kind, tb.id, cust, left(p_name,80), nullif(ph,''), left(p_address,300), p_lat, p_lng, left(p_notes,300), 0, fee, 0) returning * into o;
  for it in select * from jsonb_array_elements(p_items) loop
    q := least(99, greatest(1, coalesce((it->>'qty')::int, 1)));
    if it ? 'builder' then
      select * into b from menu_builders where id = (it->>'builder')::uuid and tenant_id = t.id and is_available; if not found then raise exception 'item_unavailable'; end if;
      unitp := b.base_price; lbl := '';
      for g in select * from menu_builder_groups where builder_id = b.id order by sort, name loop
        cnt := 0;
        for pk in select * from jsonb_array_elements(coalesce(it->'picks','[]'::jsonb)) loop
          select * into op from menu_builder_options where id = (pk->>'id')::uuid and group_id = g.id and is_available;
          if found then pq := least(op.max_qty, greatest(1, coalesce((pk->>'qty')::int, 1))); cnt := cnt + pq; unitp := unitp + pq * op.price; lbl := lbl || case when lbl = '' then '' else '، ' end || op.name || case when pq > 1 then ' ×' || pq else '' end; end if;
        end loop;
        if cnt < g.min_pick or cnt > g.max_pick then raise exception 'bad_selection'; end if;
      end loop;
      insert into rest_order_items (order_id, tenant_id, item_id, name, qty, price, note) values (o.id, t.id, null, left(b.name || ' (' || lbl || ')', 300), q, unitp, left(it->>'note',200)); sub := sub + q * unitp;
    else
      select * into mi from menu_items where id = (it->>'id')::uuid and tenant_id = t.id and is_available; if not found then raise exception 'item_unavailable'; end if;
      insert into rest_order_items (order_id, tenant_id, item_id, name, qty, price, note) values (o.id, t.id, mi.id, mi.name, q, (mi.price * (100 - coalesce(mi.discount_pct,0)) / 100), left(it->>'note',200)); sub := sub + q * (mi.price * (100 - coalesce(mi.discount_pct,0)) / 100);
    end if;
  end loop;
  update rest_orders set subtotal = sub, total = sub + fee where id = o.id;
  return jsonb_build_object('id', o.id, 'track', o.track_token, 'order_no', n, 'total', sub + fee);
end $$;

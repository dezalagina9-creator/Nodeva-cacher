-- patch-04: وضع المطاعم (منيو، طاولات QR، طلبات، توصيل، طيار، عميل ضيف/برقم موبايل)
-- يتشغّل مرة واحدة (آمن لو اتشغّل تاني)
set search_path = public, extensions;
alter table profiles drop constraint if exists profiles_role_check;
alter table profiles add constraint profiles_role_check check (role in ('super_admin','cfo','accountant','branch_manager','cashier','storekeeper','driver'));

create table if not exists menu_categories (id uuid primary key default gen_random_uuid(), tenant_id uuid not null references tenants(id) on delete cascade, name text not null, name_en text, sort int not null default 0, is_active boolean not null default true);
create table if not exists menu_items (id uuid primary key default gen_random_uuid(), tenant_id uuid not null references tenants(id) on delete cascade, category_id uuid references menu_categories(id) on delete set null, name text not null, name_en text, description text, price int not null check (price >= 0), image_url text, is_available boolean not null default true, sort int not null default 0);
create table if not exists dining_tables (id uuid primary key default gen_random_uuid(), tenant_id uuid not null references tenants(id) on delete cascade, branch_id uuid references branches(id) on delete set null, label text not null, token text not null unique default replace(gen_random_uuid()::text,'-',''), is_active boolean not null default true);
create table if not exists rest_customers (id uuid primary key default gen_random_uuid(), tenant_id uuid not null references tenants(id) on delete cascade, phone text not null, name text, pin_hash text not null, token uuid not null default gen_random_uuid(), created_at timestamptz not null default now(), unique (tenant_id, phone));
create table if not exists rest_orders (
  id uuid primary key default gen_random_uuid(), tenant_id uuid not null references tenants(id) on delete cascade, branch_id uuid references branches(id) on delete set null, order_no int not null,
  kind text not null check (kind in ('dine_in','delivery','pickup')), table_id uuid references dining_tables(id) on delete set null, customer_id uuid references rest_customers(id) on delete set null,
  customer_name text, phone text, address text, lat double precision, lng double precision, notes text,
  status text not null default 'new' check (status in ('new','preparing','ready','out','delivered','cancelled')),
  subtotal int not null, delivery_fee int not null default 0, total int not null, driver_id uuid references auth.users(id) on delete set null,
  track_token text not null unique default replace(gen_random_uuid()::text,'-',''), created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index if not exists rest_orders_t on rest_orders (tenant_id, created_at desc);
create index if not exists rest_orders_drv on rest_orders (driver_id) where driver_id is not null;
create table if not exists rest_order_items (id uuid primary key default gen_random_uuid(), order_id uuid not null references rest_orders(id) on delete cascade, tenant_id uuid not null, item_id uuid, name text not null, qty int not null check (qty > 0), price int not null, note text);
create index if not exists rest_oi_o on rest_order_items (order_id);
create table if not exists driver_pos (driver_id uuid primary key references auth.users(id) on delete cascade, tenant_id uuid not null, lat double precision not null, lng double precision not null, updated_at timestamptz not null default now());
do $$ declare t text; begin foreach t in array array['menu_categories','menu_items','dining_tables','rest_customers','rest_orders','rest_order_items','driver_pos'] loop execute format('alter table %I enable row level security', t); end loop; end $$;

-- صلاحيات الموظفين (الكتابة على الطلبات بتتم عن طريق الدوال تحت عشان نضمن مسار الحالات)
drop policy if exists p_mc on menu_categories; create policy p_mc on menu_categories for all to authenticated using (tenant_id = cx_my_tenant() and cx_my_role() in ('cfo','branch_manager')) with check (tenant_id = cx_my_tenant() and cx_my_role() in ('cfo','branch_manager'));
drop policy if exists p_mc_r on menu_categories; create policy p_mc_r on menu_categories for select to authenticated using (tenant_id = cx_my_tenant());
drop policy if exists p_mi on menu_items; create policy p_mi on menu_items for all to authenticated using (tenant_id = cx_my_tenant() and cx_my_role() in ('cfo','branch_manager')) with check (tenant_id = cx_my_tenant() and cx_my_role() in ('cfo','branch_manager'));
drop policy if exists p_mi_r on menu_items; create policy p_mi_r on menu_items for select to authenticated using (tenant_id = cx_my_tenant());
drop policy if exists p_dt on dining_tables; create policy p_dt on dining_tables for all to authenticated using (tenant_id = cx_my_tenant() and cx_my_role() in ('cfo','branch_manager')) with check (tenant_id = cx_my_tenant() and cx_my_role() in ('cfo','branch_manager'));
drop policy if exists p_dt_r on dining_tables; create policy p_dt_r on dining_tables for select to authenticated using (tenant_id = cx_my_tenant());
drop policy if exists p_ro on rest_orders; create policy p_ro on rest_orders for select to authenticated using (tenant_id = cx_my_tenant() and (cx_my_role() in ('cfo','branch_manager','cashier','accountant') or driver_id = auth.uid()));
drop policy if exists p_roi on rest_order_items; create policy p_roi on rest_order_items for select to authenticated using (tenant_id = cx_my_tenant() and exists (select 1 from rest_orders o where o.id = order_id));
drop policy if exists p_dp on driver_pos; create policy p_dp on driver_pos for select to authenticated using (tenant_id = cx_my_tenant() and cx_my_role() in ('cfo','branch_manager','cashier'));

-- ===== دوال الموظفين =====
create or replace function rs_set_status(p_order uuid, p_status text) returns void language plpgsql security definer set search_path=public as $$
declare o rest_orders; r text := cx_my_role(); ok boolean := false;
begin
  select * into o from rest_orders where id = p_order and tenant_id = cx_my_tenant(); if not found then raise exception 'not_found'; end if;
  if r = 'driver' then
    if o.driver_id is distinct from auth.uid() then raise exception 'not_yours'; end if;
    ok := (o.status = 'ready' and p_status = 'out') or (o.status = 'out' and p_status = 'delivered');
  elsif r in ('cfo','branch_manager','cashier') then
    ok := (p_status = 'cancelled' and o.status in ('new','preparing'))
       or (o.status = 'new' and p_status = 'preparing') or (o.status = 'preparing' and p_status = 'ready')
       or (o.status = 'ready' and p_status = 'out' and o.kind = 'delivery') or (o.status = 'ready' and p_status = 'delivered' and o.kind <> 'delivery')
       or (o.status = 'out' and p_status = 'delivered');
  end if;
  if not ok then raise exception 'bad_transition'; end if;
  update rest_orders set status = p_status, updated_at = now() where id = p_order;
end $$;
create or replace function rs_assign_driver(p_order uuid, p_driver uuid) returns void language plpgsql security definer set search_path=public as $$
begin
  if cx_my_role() not in ('cfo','branch_manager','cashier') then raise exception 'forbidden'; end if;
  if p_driver is not null and not exists (select 1 from profiles where user_id = p_driver and tenant_id = cx_my_tenant() and role = 'driver' and is_active) then raise exception 'bad_driver'; end if;
  update rest_orders set driver_id = p_driver, updated_at = now() where id = p_order and tenant_id = cx_my_tenant() and kind = 'delivery' and status not in ('delivered','cancelled');
end $$;
create or replace function rs_drivers() returns table (user_id uuid, full_name text, lat double precision, lng double precision, pos_at timestamptz) language sql stable security definer set search_path=public as $$
  select p.user_id, p.full_name, d.lat, d.lng, d.updated_at from profiles p left join driver_pos d on d.driver_id = p.user_id
  where p.tenant_id = cx_my_tenant() and p.role = 'driver' and p.is_active and cx_my_role() in ('cfo','branch_manager','cashier') $$;
create or replace function rs_driver_ping(p_lat double precision, p_lng double precision) returns void language plpgsql security definer set search_path=public as $$
begin
  if cx_my_role() <> 'driver' or abs(p_lat) > 90 or abs(p_lng) > 180 then raise exception 'forbidden'; end if;
  insert into driver_pos (driver_id, tenant_id, lat, lng, updated_at) values (auth.uid(), cx_my_tenant(), p_lat, p_lng, now())
  on conflict (driver_id) do update set lat = excluded.lat, lng = excluded.lng, updated_at = now();
end $$;

-- ===== دوال العميل (من غير حساب موظف) =====
create or replace function rs_public_menu(p_code text, p_table text default null) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare t tenants; tb dining_tables; res jsonb;
begin
  select * into t from tenants where code = lower(p_code) and is_active and business_type = 'restaurant'; if not found then return null; end if;
  if p_table is not null then select * into tb from dining_tables where token = p_table and tenant_id = t.id and is_active; end if;
  res := jsonb_build_object('tenant', jsonb_build_object('id', t.id, 'name', t.name, 'currency', t.currency, 'delivery_fee', coalesce((t.settings->>'delivery_fee')::int, 0), 'lat', t.settings->'lat', 'lng', t.settings->'lng', 'accepting', coalesce((t.settings->>'accepting')::boolean, true)),
    'table', case when tb.id is null then null else jsonb_build_object('id', tb.id, 'label', tb.label) end,
    'categories', coalesce((select jsonb_agg(to_jsonb(c) order by c.sort, c.name) from (select id, name, name_en, sort from menu_categories where tenant_id = t.id and is_active) c), '[]'::jsonb),
    'items', coalesce((select jsonb_agg(to_jsonb(i) order by i.sort, i.name) from (select id, category_id, name, name_en, description, price, image_url, sort from menu_items where tenant_id = t.id and is_available) i), '[]'::jsonb));
  return res;
end $$;
create or replace function rs_customer_auth(p_code text, p_phone text, p_pin text, p_name text default null) returns jsonb language plpgsql security definer set search_path=public, extensions as $$
declare t tenants; c rest_customers; ph text := regexp_replace(coalesce(p_phone,''), '[^0-9+]', '', 'g');
begin
  select * into t from tenants where code = lower(p_code) and is_active and business_type = 'restaurant'; if not found then raise exception 'no_restaurant'; end if;
  if length(regexp_replace(ph,'\D','','g')) < 8 or p_pin !~ '^\d{4,8}$' then raise exception 'bad_input'; end if;
  select * into c from rest_customers where tenant_id = t.id and phone = ph;
  if not found then insert into rest_customers (tenant_id, phone, name, pin_hash) values (t.id, ph, nullif(trim(p_name),''), crypt(p_pin, gen_salt('bf'))) returning * into c;
  elsif c.pin_hash <> crypt(p_pin, c.pin_hash) then raise exception 'wrong_pin'; end if;
  return jsonb_build_object('token', c.token, 'name', c.name, 'phone', c.phone);
end $$;
create or replace function rs_place_order(p_code text, p_table text, p_kind text, p_name text, p_phone text, p_address text, p_lat double precision, p_lng double precision, p_notes text, p_items jsonb, p_customer uuid default null) returns jsonb language plpgsql security definer set search_path=public as $$
declare t tenants; tb dining_tables; br uuid; sub int := 0; fee int := 0; n int; o rest_orders; it jsonb; mi menu_items; q int; cust uuid; ph text := regexp_replace(coalesce(p_phone,''), '[^0-9+]', '', 'g');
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
    select * into mi from menu_items where id = (it->>'id')::uuid and tenant_id = t.id and is_available; if not found then raise exception 'item_unavailable'; end if;
    insert into rest_order_items (order_id, tenant_id, item_id, name, qty, price, note) values (o.id, t.id, mi.id, mi.name, q, mi.price, left(it->>'note',200)); sub := sub + q * mi.price;
  end loop;
  update rest_orders set subtotal = sub, total = sub + fee where id = o.id;
  return jsonb_build_object('id', o.id, 'track', o.track_token, 'order_no', n, 'total', sub + fee);
end $$;
create or replace function rs_track(p_track text) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare o rest_orders; t tenants; d driver_pos;
begin
  select * into o from rest_orders where track_token = p_track; if not found then return null; end if;
  select * into t from tenants where id = o.tenant_id;
  if o.driver_id is not null and o.status = 'out' then select * into d from driver_pos where driver_id = o.driver_id; end if;
  return jsonb_build_object('order_no', o.order_no, 'kind', o.kind, 'status', o.status, 'subtotal', o.subtotal, 'delivery_fee', o.delivery_fee, 'total', o.total, 'created_at', o.created_at, 'updated_at', o.updated_at,
    'address', o.address, 'lat', o.lat, 'lng', o.lng, 'restaurant', t.name, 'rest_lat', t.settings->'lat', 'rest_lng', t.settings->'lng',
    'driver', case when d.driver_id is null then null else jsonb_build_object('lat', d.lat, 'lng', d.lng, 'at', d.updated_at, 'name', (select full_name from profiles where user_id = o.driver_id)) end,
    'items', coalesce((select jsonb_agg(jsonb_build_object('name', i.name, 'qty', i.qty, 'price', i.price)) from rest_order_items i where i.order_id = o.id), '[]'::jsonb));
end $$;
create or replace function rs_my_orders(p_customer uuid) returns jsonb language sql stable security definer set search_path=public as $$
  select coalesce(jsonb_agg(jsonb_build_object('track', o.track_token, 'order_no', o.order_no, 'status', o.status, 'total', o.total, 'created_at', o.created_at) order by o.created_at desc), '[]'::jsonb)
  from (select o.* from rest_orders o join rest_customers c on c.id = o.customer_id where c.token = p_customer order by o.created_at desc limit 20) o $$;

revoke all on function rs_set_status(uuid,text), rs_assign_driver(uuid,uuid), rs_drivers(), rs_driver_ping(double precision,double precision) from public, anon;
grant execute on function rs_set_status(uuid,text), rs_assign_driver(uuid,uuid), rs_drivers(), rs_driver_ping(double precision,double precision) to authenticated;
grant execute on function rs_public_menu(text,text), rs_customer_auth(text,text,text,text), rs_place_order(text,text,text,text,text,text,double precision,double precision,text,jsonb,uuid), rs_track(text), rs_my_orders(uuid) to anon, authenticated;

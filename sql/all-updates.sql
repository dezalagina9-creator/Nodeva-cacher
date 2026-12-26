-- Nodeva Cashier: كل التحديثات في ملف واحد (01 + 02 + 03). آمن لو اتشغّل أكتر من مرة. شغّله بعد schema.sql

-- Nodeva Cashier — تحديث 1: إدارة المستخدمين من السوبر أدمن + ترحيل البيع في خطوة واحدة + تقارير
-- شغّله بعد schema.sql. آمن للتكرار.

drop policy if exists p_prof_w on profiles;
create policy p_prof_w on profiles for all to authenticated using (cx_is_super()) with check (cx_is_super());

create or replace function cx_post_sale(p jsonb) returns text
language plpgsql security invoker set search_path = public as $$
declare v_id uuid := (p->>'id')::uuid; it jsonb; pay jsonb; mv jsonb; v_tenant uuid := cx_my_tenant();
begin
  if exists (select 1 from invoices where id = v_id) then return 'duplicate'; end if;
  insert into invoices(id,tenant_id,branch_id,shift_id,invoice_no,is_return,ref_invoice_id,subtotal,discount,tax,total,change_given,created_by,created_at)
  values (v_id, v_tenant, (p->>'branch_id')::uuid, nullif(p->>'shift_id','')::uuid, p->>'invoice_no', coalesce((p->>'is_return')::boolean,false),
          nullif(p->>'ref_invoice_id','')::uuid, (p->>'subtotal')::bigint, (p->>'discount')::bigint, (p->>'tax')::bigint, (p->>'total')::bigint,
          coalesce((p->>'change_given')::bigint,0), auth.uid(), coalesce((p->>'created_at')::timestamptz, now()));
  for it in select * from jsonb_array_elements(p->'items') loop
    insert into invoice_items(id,tenant_id,invoice_id,product_id,batch_id,name,qty,unit_price,discount,tax,cost)
    values ((it->>'id')::uuid, v_tenant, v_id, (it->>'product_id')::uuid, nullif(it->>'batch_id','')::uuid, it->>'name', (it->>'qty')::numeric,
            (it->>'unit_price')::bigint, (it->>'discount')::bigint, (it->>'tax')::bigint, nullif(it->>'cost','')::bigint);
  end loop;
  for pay in select * from jsonb_array_elements(p->'payments') loop
    insert into payments(id,tenant_id,invoice_id,method,amount,ref) values ((pay->>'id')::uuid, v_tenant, v_id, pay->>'method', (pay->>'amount')::bigint, nullif(pay->>'ref',''));
  end loop;
  for mv in select * from jsonb_array_elements(p->'movements') loop
    insert into stock_movements(id,tenant_id,warehouse_id,product_id,batch_id,qty,kind,ref_id,created_by)
    values ((mv->>'id')::uuid, v_tenant, (mv->>'warehouse_id')::uuid, (mv->>'product_id')::uuid, nullif(mv->>'batch_id','')::uuid, (mv->>'qty')::numeric, mv->>'kind', v_id, auth.uid());
  end loop;
  return 'ok';
end $$;

create or replace function cx_stock_report() returns table(warehouse_id uuid, warehouse_name text, product_id uuid, product_name text, qty numeric)
language sql stable security invoker set search_path = public as $$
  select w.id, w.name, p.id, p.name, s.qty from warehouse_stock s join warehouses w on w.id = s.warehouse_id join products p on p.id = s.product_id order by w.name, p.name $$;
create or replace function cx_returns_report(p_from timestamptz, p_to timestamptz) returns table(branch_id uuid, branch_name text, returns_count bigint, returns_total bigint)
language sql stable security invoker set search_path = public as $$
  select b.id, b.name, count(i.id), coalesce(sum(i.total),0)::bigint from branches b left join invoices i on i.branch_id = b.id and i.is_return and i.created_at >= p_from and i.created_at < p_to group by 1,2 order by 2 $$;
create or replace function cx_shifts_report(p_from timestamptz, p_to timestamptz) returns table(branch_name text, cashier_id uuid, opened_at timestamptz, closed_at timestamptz, expected_cash bigint, counted_cash bigint, variance bigint)
language sql stable security invoker set search_path = public as $$
  select b.name, s.cashier_id, s.opened_at, s.closed_at, s.expected_cash, s.counted_cash, s.variance from shifts s join branches b on b.id = s.branch_id where s.opened_at >= p_from and s.opened_at < p_to order by s.opened_at desc $$;
grant execute on function cx_post_sale(jsonb), cx_stock_report(), cx_returns_report(timestamptz,timestamptz), cx_shifts_report(timestamptz,timestamptz), cx_sales_report(timestamptz,timestamptz), cx_damage_report(timestamptz,timestamptz) to authenticated;

-- أول سوبر أدمن: بعد ما تعمل حساب (من Supabase → Authentication → Add user)، شغّل ده بإيميلك:
-- insert into profiles(user_id, role, full_name) select id, 'super_admin', 'المالك' from auth.users where email = 'ضع-إيميلك-هنا' on conflict (user_id) do update set role = 'super_admin', tenant_id = null;


-- Nodeva Cashier — تحديث 2: كود الشركة، شاشات لكل موظف، الجرد والهالك، طباعة الباركود، الموظفين والحضور والرواتب
-- شغّله بعد schema.sql و patch-01.sql. آمن للتكرار.

-- ===== 1) الشركة والمستخدمين =====
alter table tenants add column if not exists code text;
create unique index if not exists tenants_code_uq on tenants (lower(code));
alter table tenants add column if not exists settings jsonb not null default '{"weekly_off":[5],"salary_basis":"thirty"}'::jsonb;
alter table profiles add column if not exists username text;
alter table profiles add column if not exists screens text[];     -- null = الافتراضي حسب الدور

create or replace function cx_has_screen(s text) returns boolean language sql stable security definer set search_path=public as
$$ select coalesce((select p.screens is null or s = any(p.screens) from profiles p where p.user_id = auth.uid() and p.is_active), false) $$;

-- مخزن هالك لكل فرع (للفروع الموجودة)
insert into warehouses (tenant_id, branch_id, name, kind)
select b.tenant_id, b.id, 'هالك ' || b.name, 'damaged' from branches b
where not exists (select 1 from warehouses w where w.branch_id = b.id and w.kind = 'damaged');

alter table stock_movements drop constraint if exists stock_movements_kind_check;
alter table stock_movements add constraint stock_movements_kind_check check (kind in ('purchase','sale','return','adjust','transfer_out','transfer_in','damage','opening','count','destroy'));

-- ===== 2) ترحيل البيع بعد التحقق من صلاحية شاشة الكاشير =====
create or replace function cx_post_sale(p jsonb) returns text
language plpgsql security invoker set search_path = public as $$
declare v_id uuid := (p->>'id')::uuid; it jsonb; pay jsonb; mv jsonb; v_tenant uuid := cx_my_tenant();
begin
  if not cx_has_screen('pos') then raise exception 'لا توجد صلاحية شاشة الكاشير'; end if;
  if exists (select 1 from invoices where id = v_id) then return 'duplicate'; end if;
  insert into invoices(id,tenant_id,branch_id,shift_id,invoice_no,is_return,ref_invoice_id,subtotal,discount,tax,total,change_given,created_by,created_at)
  values (v_id, v_tenant, (p->>'branch_id')::uuid, nullif(p->>'shift_id','')::uuid, p->>'invoice_no', coalesce((p->>'is_return')::boolean,false),
          nullif(p->>'ref_invoice_id','')::uuid, (p->>'subtotal')::bigint, (p->>'discount')::bigint, (p->>'tax')::bigint, (p->>'total')::bigint,
          coalesce((p->>'change_given')::bigint,0), auth.uid(), coalesce((p->>'created_at')::timestamptz, now()));
  for it in select * from jsonb_array_elements(p->'items') loop
    insert into invoice_items(id,tenant_id,invoice_id,product_id,batch_id,name,qty,unit_price,discount,tax,cost)
    values ((it->>'id')::uuid, v_tenant, v_id, (it->>'product_id')::uuid, nullif(it->>'batch_id','')::uuid, it->>'name', (it->>'qty')::numeric,
            (it->>'unit_price')::bigint, (it->>'discount')::bigint, (it->>'tax')::bigint, nullif(it->>'cost','')::bigint);
  end loop;
  for pay in select * from jsonb_array_elements(p->'payments') loop
    insert into payments(id,tenant_id,invoice_id,method,amount,ref) values ((pay->>'id')::uuid, v_tenant, v_id, pay->>'method', (pay->>'amount')::bigint, nullif(pay->>'ref',''));
  end loop;
  for mv in select * from jsonb_array_elements(p->'movements') loop
    insert into stock_movements(id,tenant_id,warehouse_id,product_id,batch_id,qty,kind,ref_id,created_by)
    values ((mv->>'id')::uuid, v_tenant, (mv->>'warehouse_id')::uuid, (mv->>'product_id')::uuid, nullif(mv->>'batch_id','')::uuid, (mv->>'qty')::numeric, mv->>'kind', v_id, auth.uid());
  end loop;
  return 'ok';
end $$;

-- ===== 3) الجرد والهالك =====
create table if not exists stocktakes (
  id uuid primary key,
  tenant_id uuid not null references tenants(id) on delete cascade,
  warehouse_id uuid not null references warehouses(id),
  full_count boolean not null default true, note text,
  created_by uuid references auth.users(id), created_at timestamptz not null default now()
);
create table if not exists stocktake_lines (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  stocktake_id uuid not null references stocktakes(id) on delete cascade,
  product_id uuid not null references products(id),
  system_qty numeric(14,3) not null, counted numeric(14,3) not null, damaged numeric(14,3) not null, destroyed numeric(14,3) not null, diff numeric(14,3) not null
);
create index if not exists stl_idx on stocktake_lines(stocktake_id);
alter table stocktakes enable row level security; alter table stocktake_lines enable row level security;
drop policy if exists p_st_r on stocktakes; create policy p_st_r on stocktakes for select to authenticated using (tenant_id = cx_my_tenant() and cx_has_screen('stocktake') and exists (select 1 from warehouses w where w.id = warehouse_id and (w.branch_id is null or cx_can_branch(w.branch_id))));
drop policy if exists p_stl_r on stocktake_lines; create policy p_stl_r on stocktake_lines for select to authenticated using (exists (select 1 from stocktakes s where s.id = stocktake_id));

-- رصيد المخزن الحالي لشاشة الجرد
create or replace function cx_warehouse_stock(p_wh uuid) returns table(product_id uuid, qty numeric)
language sql stable security invoker set search_path = public as $$
  select product_id, sum(qty) from stock_movements where warehouse_id = p_wh group by product_id $$;

-- ترحيل جرد كامل: خطوط + حركات (تسوية الفرق، نقل الهالك، إعدام). بدون تكرار
create or replace function cx_post_stocktake(p jsonb) returns text
language plpgsql security invoker set search_path = public as $$
declare v_id uuid := (p->>'id')::uuid; l jsonb; m jsonb; v_tenant uuid := cx_my_tenant();
begin
  if not cx_has_screen('stocktake') then raise exception 'لا توجد صلاحية شاشة الجرد'; end if;
  if exists (select 1 from stocktakes where id = v_id) then return 'duplicate'; end if;
  insert into stocktakes(id,tenant_id,warehouse_id,full_count,note,created_by) values (v_id, v_tenant, (p->>'warehouse_id')::uuid, coalesce((p->>'full_count')::boolean,true), p->>'note', auth.uid());
  for l in select * from jsonb_array_elements(p->'lines') loop
    insert into stocktake_lines(tenant_id,stocktake_id,product_id,system_qty,counted,damaged,destroyed,diff)
    values (v_tenant, v_id, (l->>'product_id')::uuid, (l->>'system')::numeric, (l->>'counted')::numeric, (l->>'damaged')::numeric, (l->>'destroyed')::numeric, (l->>'diff')::numeric);
  end loop;
  for m in select * from jsonb_array_elements(p->'movements') loop
    insert into stock_movements(id,tenant_id,warehouse_id,product_id,qty,kind,reason,ref_id,created_by)
    values ((m->>'id')::uuid, v_tenant, (m->>'warehouse_id')::uuid, (m->>'product_id')::uuid, (m->>'qty')::numeric, m->>'kind', m->>'reason', v_id, auth.uid());
  end loop;
  return 'ok';
end $$;

-- سياسة كتابة حركات المخزون: أمين المخزن والمدير والمالي، وللكاشير بيع/مرتجع فقط
drop policy if exists p_sm_w on stock_movements;
create policy p_sm_w on stock_movements for insert to authenticated with check (
  tenant_id = cx_my_tenant() and exists (select 1 from warehouses w where w.id = warehouse_id and (w.branch_id is null or cx_can_branch(w.branch_id)))
  and (cx_my_role() in ('cfo','branch_manager','storekeeper') or (cx_my_role() = 'cashier' and kind in ('sale','return'))));

-- تقرير الهالك بالأسماء (مخزن الفرع فقط حتى لا يتكرر العد)
drop function if exists cx_damage_report(timestamptz, timestamptz);
create or replace function cx_damage_report(p_from timestamptz, p_to timestamptz)
returns table(warehouse_id uuid, warehouse_name text, product_id uuid, product_name text, qty numeric)
language sql stable security invoker set search_path = public as $$
  select w.id, w.name, p.id, p.name, -sum(m.qty) from stock_movements m join warehouses w on w.id = m.warehouse_id and w.kind <> 'damaged' join products p on p.id = m.product_id
  where m.kind = 'damage' and m.created_at >= p_from and m.created_at < p_to group by 1,2,3,4 order by 2,4 $$;
create or replace function cx_destroy_report(p_from timestamptz, p_to timestamptz)
returns table(warehouse_name text, product_name text, qty numeric)
language sql stable security invoker set search_path = public as $$
  select w.name, p.name, -sum(m.qty) from stock_movements m join warehouses w on w.id = m.warehouse_id join products p on p.id = m.product_id
  where m.kind = 'destroy' and m.created_at >= p_from and m.created_at < p_to group by 1,2 order by 1,2 $$;

-- ===== 4) أكواد الباركود الداخلية =====
create table if not exists tenant_counters (tenant_id uuid not null references tenants(id) on delete cascade, name text not null, value bigint not null default 0, primary key (tenant_id, name));
alter table tenant_counters enable row level security;      -- بدون سياسات: الوصول عبر الدالة فقط
create or replace function cx_next_barcode() returns text language plpgsql security definer set search_path = public as $$
declare v_t uuid := cx_my_tenant(); n bigint; body text; acc int := 0; i int;
begin
  if v_t is null or not (cx_has_screen('barcode_print') or cx_has_screen('products')) then raise exception 'غير مسموح'; end if;
  insert into tenant_counters(tenant_id,name,value) values (v_t,'barcode',1) on conflict (tenant_id,name) do update set value = tenant_counters.value + 1 returning value into n;
  body := '20000' || lpad(n::text, 7, '0');
  for i in 1..12 loop acc := acc + substr(body, i, 1)::int * (case when i % 2 = 1 then 1 else 3 end); end loop;
  return body || ((10 - acc % 10) % 10)::text;
end $$;
grant execute on function cx_next_barcode() to authenticated;

-- ===== 5) الموظفين والحضور =====
create table if not exists employees (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  branch_id uuid references branches(id) on delete set null,
  code text, name text not null, job_title text, phone text,
  salary bigint not null default 0 check (salary >= 0),           -- بالقروش
  fingerprint_pin text,                                            -- رقم الموظف على جهاز البصمة
  hire_date date, is_active boolean not null default true, created_at timestamptz not null default now()
);
create unique index if not exists emp_pin_uq on employees (tenant_id, fingerprint_pin) where fingerprint_pin is not null;
create index if not exists emp_tenant_idx on employees (tenant_id, branch_id);
create table if not exists att_devices (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  branch_id uuid references branches(id) on delete set null,
  name text not null, brand text, serial_no text, protocol text not null default 'adms' check (protocol in ('adms','manual')),
  last_seen timestamptz, created_at timestamptz not null default now()
);
create unique index if not exists attdev_serial_uq on att_devices (serial_no) where serial_no is not null;
create table if not exists att_pending_devices (serial_no text primary key, last_seen timestamptz not null default now(), ip text);   -- أجهزة اتصلت بالسيرفر وبانتظار الاعتماد
create table if not exists att_logs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  branch_id uuid references branches(id) on delete set null,
  employee_id uuid references employees(id) on delete set null,
  pin text not null, ts timestamp not null,                       -- وقت محلي بدون منطقة زمنية (زي ما الجهاز بيسجّل)
  source text not null default 'device', device_id uuid references att_devices(id) on delete set null,
  created_by uuid references auth.users(id), created_at timestamptz not null default now(),
  unique (tenant_id, pin, ts)
);
create index if not exists attlog_idx on att_logs (tenant_id, ts desc);
create index if not exists attlog_emp_idx on att_logs (employee_id, ts);
alter table employees enable row level security; alter table att_devices enable row level security; alter table att_pending_devices enable row level security; alter table att_logs enable row level security;
-- الكل بحسب نطاق الفرع، والشاشة المناسبة
drop policy if exists p_emp on employees; create policy p_emp on employees for all to authenticated
  using (tenant_id = cx_my_tenant() and (branch_id is null or cx_can_branch(branch_id)) and (cx_has_screen('hr_employees') or cx_has_screen('hr_payroll') or cx_has_screen('hr_attendance')))
  with check (tenant_id = cx_my_tenant() and cx_has_screen('hr_employees') and cx_my_role() in ('cfo','accountant','branch_manager'));
drop policy if exists p_attdev on att_devices; create policy p_attdev on att_devices for all to authenticated
  using (tenant_id = cx_my_tenant() and (branch_id is null or cx_can_branch(branch_id)) and cx_has_screen('hr_devices'))
  with check (tenant_id = cx_my_tenant() and cx_has_screen('hr_devices') and cx_my_role() in ('cfo','accountant','branch_manager'));
drop policy if exists p_attlog_r on att_logs; create policy p_attlog_r on att_logs for select to authenticated
  using (tenant_id = cx_my_tenant() and (branch_id is null or cx_can_branch(branch_id)) and (cx_has_screen('hr_attendance') or cx_has_screen('hr_payroll')));
drop policy if exists p_attlog_w on att_logs; create policy p_attlog_w on att_logs for insert to authenticated
  with check (tenant_id = cx_my_tenant() and cx_has_screen('hr_attendance') and cx_my_role() in ('cfo','accountant','branch_manager'));
-- أجهزة البصمة المعلّقة: السوبر أدمن والمدير المالي يشوفوها ويعتمدوها
drop policy if exists p_pend on att_pending_devices; create policy p_pend on att_pending_devices for select to authenticated using (cx_has_screen('hr_devices') or cx_is_super());
drop policy if exists p_pend_d on att_pending_devices; create policy p_pend_d on att_pending_devices for delete to authenticated using (cx_has_screen('hr_devices') or cx_is_super());

-- ===== 6) صلاحيات الاستعلام =====
grant execute on function cx_post_sale(jsonb), cx_post_stocktake(jsonb), cx_warehouse_stock(uuid), cx_damage_report(timestamptz,timestamptz), cx_destroy_report(timestamptz,timestamptz), cx_has_screen(text) to authenticated;


-- Nodeva Cashier — تحديث 3: بيانات أجهزة البصمة (تُضاف من شاشة الأجهزة)
alter table att_devices add column if not exists model text;
alter table att_devices add column if not exists ip_address text;
alter table att_devices add column if not exists port int;
alter table att_devices add column if not exists comm_key text;
alter table att_devices add column if not exists location text;
alter table att_devices add column if not exists notes text;
alter table att_devices add column if not exists is_active boolean not null default true;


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
-- patch-05: اشتراك وتجربة 15 يوم + أنشطة + مقاولات + حذف حساب (آمن لو اتشغّل تاني)
set search_path = public, extensions;
alter table tenants add column if not exists activities text[] not null default '{}';
alter table tenants add column if not exists planned_branches int not null default 1;
alter table tenants add column if not exists sub_status text not null default 'active';
alter table tenants add column if not exists trial_ends_at timestamptz;
alter table tenants add column if not exists subscription_until timestamptz;
alter table tenants add column if not exists owner_email text;
alter table tenants drop constraint if exists tenants_sub_status_check; alter table tenants add constraint tenants_sub_status_check check (sub_status in ('trial','active','expired'));
alter table tenants drop constraint if exists tenants_business_type_check; alter table tenants add constraint tenants_business_type_check check (business_type in ('retail','pharmacy','supermarket','restaurant','mall','contracting','other'));

create table if not exists platform_settings (key text primary key, value text not null);
alter table platform_settings enable row level security;
drop policy if exists p_ps on platform_settings; create policy p_ps on platform_settings for all to authenticated using (cx_is_super()) with check (cx_is_super());
insert into platform_settings (key, value) values ('bank_info', 'اكتب بيانات حسابك البنكي هنا من صفحة السوبر أدمن'), ('price_per_branch', '50000') on conflict (key) do nothing;

create table if not exists payment_requests (id uuid primary key default gen_random_uuid(), tenant_id uuid not null references tenants(id) on delete cascade, requested_by uuid, months int not null check (months between 1 and 24), amount int not null, reference text not null, note text, status text not null default 'pending' check (status in ('pending','approved','rejected')), created_at timestamptz not null default now(), decided_at timestamptz);
alter table payment_requests enable row level security;
drop policy if exists p_pr on payment_requests; create policy p_pr on payment_requests for all to authenticated using (cx_is_super()) with check (cx_is_super());

-- الاشتراك: الشركة شغّالة لو (active ومفيش تاريخ انتهاء أو لسه) أو (trial ولسه فيه وقت). الشركات اللي عملها السوبر أدمن يدوي = active من غير انتهاء.
create or replace function cx_tenant_ok(t tenants) returns boolean language sql stable as $$ select t.is_active and ((t.sub_status = 'active' and (t.subscription_until is null or t.subscription_until > now())) or (t.sub_status = 'trial' and t.trial_ends_at > now())) $$;
create or replace function cx_my_tenant() returns uuid language sql stable security definer set search_path=public as $$
  select p.tenant_id from profiles p join tenants t on t.id = p.tenant_id where p.user_id = auth.uid() and p.is_active and cx_tenant_ok(t) $$;

create or replace function nv_my_subscription() returns jsonb language plpgsql stable security definer set search_path=public as $$
declare p profiles; t tenants; st text; dl int; pr payment_requests;
begin
  select * into p from profiles where user_id = auth.uid() and is_active; if not found then return null; end if;
  if p.tenant_id is null then return jsonb_build_object('state', 'active'); end if;
  select * into t from tenants where id = p.tenant_id;
  st := case when not t.is_active then 'suspended' when cx_tenant_ok(t) then (case when t.sub_status = 'trial' then 'trial' else 'active' end) else 'expired' end;
  dl := case when t.sub_status = 'trial' then ceil(extract(epoch from (t.trial_ends_at - now())) / 86400)::int when t.subscription_until is not null then ceil(extract(epoch from (t.subscription_until - now())) / 86400)::int else null end;
  select * into pr from payment_requests where tenant_id = t.id order by created_at desc limit 1;
  return jsonb_build_object('state', st, 'days_left', dl, 'trial_ends_at', t.trial_ends_at, 'subscription_until', t.subscription_until, 'planned_branches', t.planned_branches, 'role', p.role,
    'bank_info', (select value from platform_settings where key = 'bank_info'), 'price_per_branch', coalesce((select value::int from platform_settings where key = 'price_per_branch'), 0),
    'last_request', case when pr.id is null then null else jsonb_build_object('status', pr.status, 'reference', pr.reference, 'months', pr.months, 'amount', pr.amount, 'created_at', pr.created_at) end);
end $$;

create or replace function nv_signup_company(p_name text, p_code text, p_activities text[], p_biz text, p_branches int, p_owner_name text) returns jsonb language plpgsql security definer set search_path=public as $$
declare uid uuid := auth.uid(); em text; t tenants; i int; b uuid; v_code text := lower(trim(p_code)); uname text;
begin
  if uid is null then raise exception 'no_session'; end if;
  if exists (select 1 from profiles where user_id = uid) then raise exception 'already_has_company'; end if;
  if v_code !~ '^[a-z0-9-]{2,20}$' then raise exception 'bad_code'; end if;
  if exists (select 1 from tenants where tenants.code = v_code) then raise exception 'code_taken'; end if;
  if coalesce(trim(p_name),'') = '' then raise exception 'bad_name'; end if;
  if p_biz not in ('retail','pharmacy','supermarket','restaurant','mall','contracting','other') then raise exception 'bad_biz'; end if;
  if p_branches is null or p_branches < 1 or p_branches > 50 then raise exception 'bad_branches'; end if;
  select email into em from auth.users where id = uid;
  insert into tenants (name, code, business_type, has_branches, activities, planned_branches, sub_status, trial_ends_at, owner_email)
    values (left(trim(p_name), 80), v_code, p_biz, p_branches > 1, coalesce(p_activities, '{}'), p_branches, 'trial', now() + interval '15 days', em) returning * into t;
  for i in 1..p_branches loop
    insert into branches (tenant_id, name) values (t.id, case when p_branches = 1 then 'الفرع' else 'فرع ' || i end) returning id into b;
    insert into warehouses (tenant_id, branch_id, name, kind) values (t.id, b, 'مخزن فرع ' || i, 'branch'), (t.id, b, 'هالك فرع ' || i, 'damaged');
  end loop;
  uname := regexp_replace(lower(split_part(coalesce(em,'owner'), '@', 1)), '[^a-z0-9]', '', 'g'); if uname = '' then uname := 'owner'; end if;
  insert into profiles (user_id, tenant_id, full_name, role, branch_ids, username, screens) values (uid, t.id, coalesce(nullif(trim(p_owner_name),''), uname), 'cfo', '{}', uname, null);
  return jsonb_build_object('tenant_id', t.id, 'code', v_code, 'trial_ends_at', t.trial_ends_at);
end $$;

create or replace function nv_request_payment(p_months int, p_reference text, p_note text default null) returns void language plpgsql security definer set search_path=public as $$
declare p profiles; t tenants; price int;
begin
  select * into p from profiles where user_id = auth.uid() and is_active and role = 'cfo'; if not found then raise exception 'forbidden'; end if;
  if coalesce(trim(p_reference),'') = '' then raise exception 'reference_required'; end if;
  select * into t from tenants where id = p.tenant_id; price := coalesce((select value::int from platform_settings where key = 'price_per_branch'), 0);
  insert into payment_requests (tenant_id, requested_by, months, amount, reference, note) values (t.id, auth.uid(), greatest(1, least(24, p_months)), price * greatest(1, t.planned_branches) * greatest(1, least(24, p_months)), left(p_reference, 120), left(p_note, 300));
end $$;

create or replace function nv_decide_payment(p_req uuid, p_ok boolean) returns void language plpgsql security definer set search_path=public as $$
declare r payment_requests; t tenants; base timestamptz;
begin
  if not cx_is_super() then raise exception 'forbidden'; end if;
  select * into r from payment_requests where id = p_req and status = 'pending'; if not found then raise exception 'not_found'; end if;
  if p_ok then
    select * into t from tenants where id = r.tenant_id;
    base := greatest(now(), case when t.sub_status = 'active' then coalesce(t.subscription_until, now()) when t.sub_status = 'trial' then coalesce(t.trial_ends_at, now()) else now() end);
    update tenants set sub_status = 'active', subscription_until = base + (r.months * 30) * interval '1 day' where id = r.tenant_id;
  end if;
  update payment_requests set status = case when p_ok then 'approved' else 'rejected' end, decided_at = now() where id = p_req;
end $$;

create or replace function nv_delete_account() returns void language plpgsql security definer set search_path=public as $$
declare p profiles;
begin
  select * into p from profiles where user_id = auth.uid(); if not found then raise exception 'no_profile'; end if;
  if p.role = 'super_admin' then raise exception 'forbidden'; end if;
  delete from profiles where user_id = auth.uid();
  if p.role = 'cfo' and not exists (select 1 from profiles where tenant_id = p.tenant_id and role = 'cfo') then update tenants set is_active = false where id = p.tenant_id; end if;
  delete from auth.users where id = auth.uid();
end $$;

create or replace function rs_delete_customer(p_customer uuid) returns void language sql security definer set search_path=public as $$ delete from rest_customers where token = p_customer $$;
create or replace function rs_list_restaurants() returns jsonb language sql stable security definer set search_path=public as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', t.name, 'code', t.code) order by t.name), '[]'::jsonb) from tenants t
  where t.business_type = 'restaurant' and t.code is not null and cx_tenant_ok(t) and coalesce((t.settings->>'accepting')::boolean, true) and coalesce((t.settings->>'delivery_enabled')::boolean, true) $$;

-- المقاولات
create table if not exists projects (id uuid primary key default gen_random_uuid(), tenant_id uuid not null references tenants(id) on delete cascade, branch_id uuid references branches(id) on delete set null, name text not null, client text, budget int not null default 0 check (budget >= 0), status text not null default 'active' check (status in ('active','paused','done')), start_date date, end_date date, created_at timestamptz not null default now());
create table if not exists project_entries (id uuid primary key default gen_random_uuid(), tenant_id uuid not null references tenants(id) on delete cascade, project_id uuid not null references projects(id) on delete cascade, kind text not null check (kind in ('material','labor','other','income')), description text not null, qty numeric not null default 1 check (qty > 0), unit_price int not null default 0 check (unit_price >= 0), amount int not null check (amount >= 0), entry_date date not null default current_date, created_at timestamptz not null default now());
create index if not exists project_entries_p on project_entries (project_id, entry_date desc);
alter table projects enable row level security; alter table project_entries enable row level security;
drop policy if exists p_pj on projects; create policy p_pj on projects for select to authenticated using (tenant_id = cx_my_tenant() and cx_has_screen('ct_projects'));
drop policy if exists p_pj_w on projects; create policy p_pj_w on projects for all to authenticated using (tenant_id = cx_my_tenant() and cx_my_role() in ('cfo','branch_manager') and cx_has_screen('ct_projects')) with check (tenant_id = cx_my_tenant() and cx_my_role() in ('cfo','branch_manager'));
drop policy if exists p_pe on project_entries; create policy p_pe on project_entries for select to authenticated using (tenant_id = cx_my_tenant() and cx_has_screen('ct_projects'));
drop policy if exists p_pe_w on project_entries; create policy p_pe_w on project_entries for all to authenticated using (tenant_id = cx_my_tenant() and cx_my_role() in ('cfo','branch_manager','accountant') and cx_has_screen('ct_projects')) with check (tenant_id = cx_my_tenant() and cx_my_role() in ('cfo','branch_manager','accountant'));

revoke all on function nv_my_subscription(), nv_signup_company(text,text,text[],text,int,text), nv_request_payment(int,text,text), nv_decide_payment(uuid,boolean), nv_delete_account() from public, anon;
grant execute on function nv_my_subscription(), nv_signup_company(text,text,text[],text,int,text), nv_request_payment(int,text,text), nv_decide_payment(uuid,boolean), nv_delete_account() to authenticated;
grant execute on function rs_delete_customer(uuid), rs_list_restaurants() to anon, authenticated;
-- patch-06: بيانات العملاء والموردين + أرصدة افتتاحية (للاستيراد من إكسل)
alter table customers add column if not exists address text; alter table customers add column if not exists notes text; alter table customers add column if not exists opening_balance bigint not null default 0;
alter table suppliers add column if not exists address text; alter table suppliers add column if not exists notes text; alter table suppliers add column if not exists opening_balance bigint not null default 0;
create unique index if not exists customers_phone_uq on customers (tenant_id, phone) where phone is not null and phone <> '';
create unique index if not exists suppliers_phone_uq on suppliers (tenant_id, phone) where phone is not null and phone <> '';
-- patch-07: دخول بجوجل + دعوات بالإيميل + محركات + أدوات النسب + خصم المنيو + تغيير النشاط
alter table profiles add column if not exists email text;
update profiles p set email = lower(u.email) from auth.users u where u.id = p.user_id and p.email is null;
alter table tenants add column if not exists engines text[] not null default '{}';
update tenants set engines = array_remove(array[case when business_type='restaurant' then 'restaurant' end, case when business_type='contracting' then 'contracting' end], null) where engines = '{}';
alter table menu_items add column if not exists discount_pct int not null default 0 check (discount_pct between 0 and 90);

create table if not exists invites (
  email text primary key, tenant_id uuid references tenants(id) on delete cascade, role text not null,
  full_name text, branch_ids uuid[] not null default '{}', screens text[], created_by uuid, created_at timestamptz not null default now(), claimed_at timestamptz
);
alter table invites enable row level security;
drop policy if exists p_inv on invites;
create policy p_inv on invites for all to authenticated using (cx_is_super() or (tenant_id = cx_my_tenant() and cx_my_role() = 'cfo')) with check (cx_is_super() or (tenant_id = cx_my_tenant() and cx_my_role() = 'cfo' and role not in ('super_admin','cfo')));

-- أول دخول بجوجل: يربط الحساب بالدعوة اللي حددها السوبر أدمن / المدير المالي
create or replace function nv_claim_profile() returns jsonb language plpgsql security definer set search_path=public as $$
declare uid uuid := auth.uid(); em text := lower(coalesce(auth.jwt()->>'email','')); inv invites; p profiles;
begin
  if uid is null or em = '' then raise exception 'no_session'; end if;
  select * into p from profiles where user_id = uid;
  if found then update profiles set email = em where user_id = uid and email is distinct from em; return jsonb_build_object('status','ok'); end if;
  select * into p from profiles where lower(email) = em and user_id <> uid;
  if found then update profiles set user_id = uid where user_id = p.user_id; return jsonb_build_object('status','ok'); end if;
  select * into inv from invites where email = em and claimed_at is null;
  if not found then return jsonb_build_object('status','no_invite'); end if;
  insert into profiles (user_id, tenant_id, full_name, role, branch_ids, username, screens, email)
    values (uid, inv.tenant_id, coalesce(nullif(inv.full_name,''), split_part(em,'@',1)), inv.role, inv.branch_ids, regexp_replace(split_part(em,'@',1),'[^a-z0-9._-]','','g') || '-' || substr(uid::text,1,4), inv.screens, em);
  update invites set claimed_at = now() where email = em;
  return jsonb_build_object('status','ok');
end $$;

-- السوبر أدمن: يضيف حساب رئيسي (شركة + دعوة المدير المالي بإيميله)
create or replace function nv_admin_add_owner(p_email text, p_name text, p_code text, p_branches int, p_status text, p_engines text[] default '{}') returns uuid language plpgsql security definer set search_path=public as $$
declare t tenants; i int; b uuid; v_code text := lower(trim(p_code)); em text := lower(trim(p_email));
begin
  if not cx_is_super() then raise exception 'forbidden'; end if;
  if em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'bad_email'; end if;
  if v_code !~ '^[a-z0-9-]{2,20}$' then raise exception 'bad_code'; end if;
  if exists (select 1 from tenants where tenants.code = v_code) then raise exception 'code_taken'; end if;
  if p_branches is null or p_branches < 1 or p_branches > 50 then raise exception 'bad_branches'; end if;
  insert into tenants (name, code, business_type, has_branches, activities, planned_branches, sub_status, trial_ends_at, owner_email, engines)
    values (left(trim(p_name),80), v_code, 'retail', p_branches > 1, '{}', p_branches, case when p_status='trial' then 'trial' else 'active' end, case when p_status='trial' then now() + interval '15 days' end, em, coalesce(p_engines,'{}')) returning * into t;
  for i in 1..p_branches loop
    insert into branches (tenant_id, name) values (t.id, case when p_branches = 1 then 'الفرع' else 'فرع ' || i end) returning id into b;
    insert into warehouses (tenant_id, branch_id, name, kind) values (t.id, b, 'مخزن فرع ' || i, 'branch'), (t.id, b, 'هالك فرع ' || i, 'damaged');
  end loop;
  insert into invites (email, tenant_id, role, full_name, created_by) values (em, t.id, 'cfo', null, auth.uid()) on conflict (email) do update set tenant_id = excluded.tenant_id, role = 'cfo', claimed_at = null;
  return t.id;
end $$;

-- المالك: أول مرة يختار نوع النشاط (بعدها بس السوبر أدمن يغيّره)
create or replace function nv_set_activities(p_activities text[], p_biz text) returns void language plpgsql security definer set search_path=public as $$
declare p profiles; t tenants;
begin
  select * into p from profiles where user_id = auth.uid() and is_active and role = 'cfo'; if not found then raise exception 'forbidden'; end if;
  select * into t from tenants where id = p.tenant_id; if coalesce(array_length(t.activities,1),0) > 0 then raise exception 'already_set'; end if;
  if p_biz not in ('retail','pharmacy','supermarket','restaurant','mall','contracting','other') then raise exception 'bad_biz'; end if;
  if coalesce(array_length(p_activities,1),0) = 0 then raise exception 'no_activity'; end if;
  update tenants set activities = p_activities, business_type = p_biz,
    engines = (select array_agg(distinct e) from unnest(engines || array_remove(array[case when p_biz='restaurant' then 'restaurant' end, case when p_biz='contracting' then 'contracting' end], null)) e) where id = t.id;
end $$;

-- السوبر أدمن: تغيير النشاط = مسح كل بيانات الشركة (الأصناف والفواتير…) والإبقاء على الفروع والمستخدمين
create or replace function nv_admin_reset_activity(p_tenant uuid, p_activities text[], p_biz text) returns void language plpgsql security definer set search_path=public as $$
declare r record; pass int; left_ int; keep text[] := array['tenants','profiles','branches','warehouses','invites','payment_requests'];
begin
  if not cx_is_super() then raise exception 'forbidden'; end if;
  for pass in 1..12 loop
    left_ := 0;
    for r in select c.table_name from information_schema.columns c join information_schema.tables t on t.table_schema=c.table_schema and t.table_name=c.table_name and t.table_type='BASE TABLE' where c.table_schema='public' and c.column_name='tenant_id' and c.table_name <> all(keep) loop
      begin execute format('delete from public.%I where tenant_id = $1', r.table_name) using p_tenant;
      exception when foreign_key_violation then left_ := left_ + 1; end;
    end loop;
    exit when left_ = 0;
  end loop;
  update tenants set activities = coalesce(p_activities,'{}'), business_type = p_biz where id = p_tenant;
end $$;

create or replace function nv_set_engines(p_tenant uuid, p_engines text[]) returns void language plpgsql security definer set search_path=public as $$
begin if not cx_is_super() then raise exception 'forbidden'; end if; update tenants set engines = coalesce(p_engines,'{}') where id = p_tenant; end $$;

-- أدوات النسب (المدير المالي فقط)
create or replace function nv_price_adjust(p_percent numeric, p_ids uuid[], p_round int default 0, p_target text default 'products') returns int language plpgsql security definer set search_path=public as $$
declare tn uuid := cx_my_tenant(); n int; k numeric := 1 + p_percent / 100; rd int := greatest(coalesce(p_round,0),1);
begin
  if tn is null or cx_my_role() not in ('cfo','super_admin') then raise exception 'forbidden'; end if;
  if p_percent < -90 or p_percent > 500 then raise exception 'bad_percent'; end if;
  if p_target = 'menu' then
    update menu_items set price = greatest(1, (round(price * k / rd) * rd)::int) where tenant_id = tn and (p_ids is null or id = any(p_ids));
  else
    update products set price = greatest(1, (round(price * k / rd) * rd)::bigint), updated_at = now() where tenant_id = tn and (p_ids is null or id = any(p_ids));
  end if;
  get diagnostics n = row_count; return n;
end $$;
create or replace function nv_salary_adjust(p_percent numeric, p_ids uuid[]) returns int language plpgsql security definer set search_path=public as $$
declare tn uuid := cx_my_tenant(); n int;
begin
  if tn is null or cx_my_role() not in ('cfo','super_admin') then raise exception 'forbidden'; end if;
  if p_percent < -90 or p_percent > 300 then raise exception 'bad_percent'; end if;
  update employees set salary = round(salary * (1 + p_percent / 100))::bigint where tenant_id = tn and (p_ids is null or id = any(p_ids));
  get diagnostics n = row_count; return n;
end $$;
create or replace function nv_set_discount(p_ids uuid[], p_pct int) returns int language plpgsql security definer set search_path=public as $$
declare tn uuid := cx_my_tenant(); n int;
begin
  if tn is null or cx_my_role() not in ('cfo','super_admin','branch_manager') then raise exception 'forbidden'; end if;
  if p_pct < 0 or p_pct > 90 then raise exception 'bad_percent'; end if;
  update menu_items set discount_pct = p_pct where tenant_id = tn and id = any(p_ids); get diagnostics n = row_count; return n;
end $$;

-- واتساب / بيانات الدفع (تظهر لأي مستخدم مسجّل)
create or replace function nv_contact() returns jsonb language sql stable security definer set search_path=public as $$
  select jsonb_build_object('whatsapp', (select value from platform_settings where key='whatsapp'), 'bank_info', (select value from platform_settings where key='bank_info'), 'price_per_branch', (select value from platform_settings where key='price_per_branch')) $$;

-- خصم المنيو يتحسب في السيرفر ويظهر للزائر
do $$ declare d text; begin
  select pg_get_functiondef('rs_public_menu(text,text)'::regprocedure) into d;
  if d not like '%discount_pct%' then execute replace(d, 'price, image_url, sort from menu_items', 'price, discount_pct, image_url, sort from menu_items'); end if;
  select pg_get_functiondef(oid) into d from pg_proc where proname = 'rs_place_order' and pronamespace = 'public'::regnamespace limit 1;
  if d not like '%discount_pct%' then execute replace(d, 'mi.price', '(mi.price * (100 - coalesce(mi.discount_pct,0)) / 100)'); end if;
end $$;

-- لا تسجيل ذاتي بعد النهارده: الشركات بتتضاف من السوبر أدمن بس
revoke execute on function nv_signup_company(text,text,text[],text,int,text) from authenticated, anon;
revoke all on function nv_claim_profile(), nv_admin_add_owner(text,text,text,int,text,text[]), nv_set_activities(text[],text), nv_admin_reset_activity(uuid,text[],text), nv_set_engines(uuid,text[]), nv_price_adjust(numeric,uuid[],int,text), nv_salary_adjust(numeric,uuid[]), nv_set_discount(uuid[],int), nv_contact() from public, anon;
grant execute on function nv_claim_profile(), nv_admin_add_owner(text,text,text,int,text,text[]), nv_set_activities(text[],text), nv_admin_reset_activity(uuid,text[],text), nv_set_engines(uuid,text[]), nv_price_adjust(numeric,uuid[],int,text), nv_salary_adjust(numeric,uuid[]), nv_set_discount(uuid[],int), nv_contact() to authenticated;

-- المسؤول الرئيسي (الدعم)
insert into invites (email, tenant_id, role, full_name) select 'blacksystem2026@gmail.com', (select id from tenants where code='system'), 'super_admin', 'الدعم' where not exists (select 1 from profiles where lower(email)='blacksystem2026@gmail.com');
-- patch-08: المدير المالي يدير موظفيه (صلاحيات/فرع/إيقاف) من غير ما يلمس حسابات الإدارة
create or replace function nv_team_update(p_user uuid, p_branch_ids uuid[], p_screens text[], p_active boolean, p_set_screens boolean default false, p_set_branches boolean default false) returns void language plpgsql security definer set search_path=public as $$
declare tn uuid := cx_my_tenant(); t profiles;
begin
  if tn is null or cx_my_role() <> 'cfo' then raise exception 'forbidden'; end if;
  select * into t from profiles where user_id = p_user and tenant_id = tn; if not found or t.role in ('cfo','super_admin') then raise exception 'forbidden'; end if;
  update profiles set is_active = coalesce(p_active, is_active), screens = case when p_set_screens then p_screens else screens end, branch_ids = case when p_set_branches then coalesce(p_branch_ids,'{}') else branch_ids end where user_id = p_user;
end $$;
revoke all on function nv_team_update(uuid,uuid[],text[],boolean,boolean,boolean) from public, anon;
grant execute on function nv_team_update(uuid,uuid[],text[],boolean,boolean,boolean) to authenticated;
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
-- patch-10: السماح بأنواع النشاط الجديدة (مستشفيات/سياحة/خدمات) في دوال الاختيار وإعادة الضبط
do $$ declare d text; f text; begin
  foreach f in array array['nv_set_activities(text[],text)','nv_admin_reset_activity(uuid,text[],text)'] loop
    select pg_get_functiondef(f::regprocedure) into d;
    if d not like '%''service''%' then
      d := replace(d, '''contracting'',''other''', '''contracting'',''health'',''tourism'',''service'',''other''');
      execute d;
    end if;
  end loop;
end $$;
-- patch-11: صلاحيات الجداول لمستخدمي التطبيق (الحماية الفعلية RLS)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;
-- patch-12: أي حد يدخل بجوجل لأول مرة (ومعاه مفيش دعوة) بياخد شركة جديدة تجربة 15 يوم، ويختار نشاطه. بعد التجربة بيتوقف لحد ما السوبر أدمن يفعّله.
create or replace function nv_claim_profile() returns jsonb language plpgsql security definer set search_path=public as $$
declare uid uuid := auth.uid(); em text := lower(coalesce(auth.jwt()->>'email','')); inv invites; p profiles; t tenants; b uuid; v_code text;
begin
  if uid is null or em = '' then raise exception 'no_session'; end if;
  select * into p from profiles where user_id = uid;
  if found then update profiles set email = em where user_id = uid and email is distinct from em; return jsonb_build_object('status','ok'); end if;
  select * into p from profiles where lower(email) = em and user_id <> uid;
  if found then update profiles set user_id = uid where user_id = p.user_id; return jsonb_build_object('status','ok'); end if;
  select * into inv from invites where email = em and claimed_at is null;
  if found then
    insert into profiles (user_id, tenant_id, full_name, role, branch_ids, username, screens, email)
      values (uid, inv.tenant_id, coalesce(nullif(inv.full_name,''), split_part(em,'@',1)), inv.role, inv.branch_ids, regexp_replace(split_part(em,'@',1),'[^a-z0-9._-]','','g') || '-' || substr(uid::text,1,4), inv.screens, em);
    update invites set claimed_at = now() where email = em;
    return jsonb_build_object('status','ok');
  end if;
  v_code := 'u' || substr(md5(uid::text), 1, 9);
  insert into tenants (name, code, business_type, has_branches, activities, planned_branches, sub_status, trial_ends_at, owner_email)
    values (split_part(em,'@',1), v_code, 'retail', false, '{}', 1, 'trial', now() + interval '15 days', em) returning * into t;
  insert into branches (tenant_id, name) values (t.id, 'الفرع') returning id into b;
  insert into warehouses (tenant_id, branch_id, name, kind) values (t.id, b, 'مخزن الفرع', 'branch'), (t.id, b, 'هالك الفرع', 'damaged');
  insert into profiles (user_id, tenant_id, full_name, role, branch_ids, username, email)
    values (uid, t.id, split_part(em,'@',1), 'cfo', '{}', regexp_replace(split_part(em,'@',1),'[^a-z0-9._-]','','g') || '-' || substr(uid::text,1,4), em);
  return jsonb_build_object('status','ok','new',true);
end $$;
-- patch-13: الديون (الآجل): دفتر حركات للعملاء (ليك) والموردين (عليك)
create table if not exists party_ledger (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  party_kind text not null check (party_kind in ('customer','supplier')),
  party_id uuid not null,
  kind text not null check (kind in ('credit','payment')),
  delta bigint not null check (delta <> 0),
  note text, created_by uuid default auth.uid(), created_at timestamptz not null default now()
);
create index if not exists ix_pl on party_ledger (tenant_id, party_kind, party_id, created_at desc);
alter table party_ledger enable row level security;
drop policy if exists p_pl_r on party_ledger; drop policy if exists p_pl_i on party_ledger;
create policy p_pl_r on party_ledger for select to authenticated using (tenant_id = cx_my_tenant() and cx_my_role() in ('cfo','accountant','branch_manager','cashier'));
create policy p_pl_i on party_ledger for insert to authenticated with check (tenant_id = cx_my_tenant() and cx_my_role() in ('cfo','accountant','branch_manager','cashier'));

create or replace function nv_party_balances(p_kind text, p_q text default null, p_limit int default 50, p_offset int default 0) returns jsonb language sql stable security definer set search_path=public as $$
  select coalesce(jsonb_agg(r), '[]'::jsonb) from (
    select x.id, x.name, x.phone, x.opening_balance + coalesce((select sum(l.delta) from party_ledger l where l.tenant_id = x.tenant_id and l.party_kind = p_kind and l.party_id = x.id), 0) as balance
    from (select id, tenant_id, name, phone, opening_balance from customers where p_kind = 'customer' union all select id, tenant_id, name, phone, opening_balance from suppliers where p_kind = 'supplier') x
    where x.tenant_id = cx_my_tenant() and cx_my_role() in ('cfo','accountant','branch_manager','cashier') and (p_q is null or p_q = '' or x.name ilike '%' || p_q || '%')
    order by 4 desc, x.name limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)) r $$;

create or replace function nv_debt_totals() returns jsonb language sql stable security definer set search_path=public as $$
  select jsonb_build_object(
    'receivable', coalesce((select sum(b) from (select c.opening_balance + coalesce((select sum(delta) from party_ledger l where l.party_kind='customer' and l.party_id=c.id),0) b from customers c where c.tenant_id = cx_my_tenant()) q where b > 0), 0),
    'payable', coalesce((select sum(b) from (select s.opening_balance + coalesce((select sum(delta) from party_ledger l where l.party_kind='supplier' and l.party_id=s.id),0) b from suppliers s where s.tenant_id = cx_my_tenant()) q where b > 0), 0))
  where cx_my_role() in ('cfo','accountant','branch_manager','cashier') $$;
revoke all on function nv_party_balances(text,text,int,int), nv_debt_totals() from public, anon;
grant execute on function nv_party_balances(text,text,int,int), nv_debt_totals() to authenticated;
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
-- patch-15: الدفع المسبق المباشر للتاجر (Kashier / Paymob / تحويل بإيصال). مفاتيح التاجر ما بتتقرا إلا من السيرفر (Edge Functions) أو من المالك نفسه.
create table if not exists store_payment_settings (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null unique references tenants(id) on delete cascade,
  is_prepaid_enabled boolean not null default false,
  active_gateway text not null default 'manual_transfer' check (active_gateway in ('paymob','kashier','manual_transfer','both')),
  paymob_api_key text, paymob_integration_id text, paymob_iframe_id text, paymob_hmac_secret text,
  kashier_merchant_id text, kashier_api_key text, kashier_mode text not null default 'live' check (kashier_mode in ('test','live')),
  instapay_address text, mobile_wallet_number text,
  updated_at timestamptz not null default now()
);
alter table store_payment_settings enable row level security;
drop policy if exists p_sps_s on store_payment_settings; drop policy if exists p_sps_i on store_payment_settings; drop policy if exists p_sps_u on store_payment_settings;
create policy p_sps_s on store_payment_settings for select to authenticated using (tenant_id = cx_my_tenant() and cx_my_role() = 'cfo');
create policy p_sps_i on store_payment_settings for insert to authenticated with check (tenant_id = cx_my_tenant() and cx_my_role() = 'cfo');
create policy p_sps_u on store_payment_settings for update to authenticated using (tenant_id = cx_my_tenant() and cx_my_role() = 'cfo') with check (tenant_id = cx_my_tenant() and cx_my_role() = 'cfo');
revoke all on store_payment_settings from anon;

create or replace function get_store_public_payment_methods(p_store_id uuid) returns jsonb language sql stable security definer set search_path=public as $$
  select coalesce((select jsonb_build_object('is_prepaid_enabled', s.is_prepaid_enabled, 'active_gateway', s.active_gateway,
      'paymob', s.is_prepaid_enabled and s.active_gateway in ('paymob','both') and coalesce(s.paymob_api_key,'') <> '' and coalesce(s.paymob_integration_id,'') <> '' and coalesce(s.paymob_iframe_id,'') <> '' and coalesce(s.paymob_hmac_secret,'') <> '',
      'kashier', s.is_prepaid_enabled and s.active_gateway in ('kashier','both') and coalesce(s.kashier_merchant_id,'') <> '' and coalesce(s.kashier_api_key,'') <> '',
      'instapay_address', s.instapay_address, 'mobile_wallet_number', s.mobile_wallet_number)
    from store_payment_settings s join tenants t on t.id = s.tenant_id where s.tenant_id = p_store_id and t.is_active and t.sub_status <> 'expired'),
    jsonb_build_object('is_prepaid_enabled', false)) $$;

alter table rest_orders add column if not exists payment_status text not null default 'unpaid' check (payment_status in ('unpaid','pending_verification','paid','failed'));
alter table rest_orders add column if not exists payment_method text, add column if not exists receipt_image_url text, add column if not exists pay_ref text;

-- المشتري: تسجيل إيصال التحويل على طلبه (بيتحقق منه المطعم)
create or replace function rs_set_payment(p_track text, p_method text, p_receipt_url text default null) returns jsonb language plpgsql security definer set search_path=public as $$
declare o rest_orders;
begin
  select * into o from rest_orders where track_token = p_track; if not found then raise exception 'not_found'; end if;
  if o.payment_status = 'paid' then raise exception 'already_paid'; end if;
  if p_method = 'manual_transfer' then
    if p_receipt_url is null or p_receipt_url !~ '^https://[^/]+/storage/v1/object/public/receipts/' then raise exception 'bad_receipt'; end if;
    update rest_orders set payment_method = 'manual_transfer', receipt_image_url = p_receipt_url, payment_status = 'pending_verification', updated_at = now() where id = o.id;
  else raise exception 'bad_method'; end if;
  return jsonb_build_object('ok', true);
end $$;
create or replace function rs_pay_status(p_track text) returns jsonb language sql stable security definer set search_path=public as $$
  select jsonb_build_object('payment_status', payment_status, 'payment_method', payment_method) from rest_orders where track_token = p_track $$;
-- المطعم: يأكد أو يرفض الإيصال
create or replace function rs_verify_payment(p_order uuid, p_ok boolean) returns void language plpgsql security definer set search_path=public as $$
declare o rest_orders;
begin
  select * into o from rest_orders where id = p_order and tenant_id = cx_my_tenant(); if not found then raise exception 'not_found'; end if;
  if cx_my_role() not in ('cfo','branch_manager','cashier') then raise exception 'forbidden'; end if;
  if o.payment_method <> 'manual_transfer' or o.payment_status <> 'pending_verification' then raise exception 'bad_state'; end if;
  update rest_orders set payment_status = case when p_ok then 'paid' else 'failed' end, updated_at = now() where id = o.id;
end $$;
revoke all on function rs_set_payment(text,text,text), rs_pay_status(text), rs_verify_payment(uuid,boolean), get_store_public_payment_methods(uuid) from public;
grant execute on function rs_set_payment(text,text,text), rs_pay_status(text), get_store_public_payment_methods(uuid) to anon, authenticated;
grant execute on function rs_verify_payment(uuid,boolean) to authenticated;

-- مخزن صور الإيصالات: رفع فقط (صور، حد 5MB). أسماء الملفات عشوائية مش مخمّنة.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('receipts', 'receipts', true, 5242880, array['image/jpeg','image/png','image/webp']) on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists receipts_insert on storage.objects;
create policy receipts_insert on storage.objects for insert to anon, authenticated with check (bucket_id = 'receipts');


-- patch-16: البيع الآجل من الكاشير بيتسجّل تلقائي في دفتر الديون + حد ائتمان للعميل
alter table customers add column if not exists credit_limit bigint not null default 0 check (credit_limit >= 0);

create or replace function cx_post_sale(p jsonb) returns text
language plpgsql security invoker set search_path = public as $$
declare v_id uuid := (p->>'id')::uuid; it jsonb; pay jsonb; mv jsonb; v_tenant uuid := cx_my_tenant();
begin
  if not cx_has_screen('pos') then raise exception 'لا توجد صلاحية شاشة الكاشير'; end if;
  if exists (select 1 from invoices where id = v_id) then return 'duplicate'; end if;
  insert into invoices(id,tenant_id,branch_id,shift_id,invoice_no,is_return,ref_invoice_id,subtotal,discount,tax,total,change_given,created_by,created_at)
  values (v_id, v_tenant, (p->>'branch_id')::uuid, nullif(p->>'shift_id','')::uuid, p->>'invoice_no', coalesce((p->>'is_return')::boolean,false),
          nullif(p->>'ref_invoice_id','')::uuid, (p->>'subtotal')::bigint, (p->>'discount')::bigint, (p->>'tax')::bigint, (p->>'total')::bigint,
          coalesce((p->>'change_given')::bigint,0), auth.uid(), coalesce((p->>'created_at')::timestamptz, now()));
  for it in select * from jsonb_array_elements(p->'items') loop
    insert into invoice_items(id,tenant_id,invoice_id,product_id,batch_id,name,qty,unit_price,discount,tax,cost)
    values ((it->>'id')::uuid, v_tenant, v_id, (it->>'product_id')::uuid, nullif(it->>'batch_id','')::uuid, it->>'name', (it->>'qty')::numeric,
            (it->>'unit_price')::bigint, (it->>'discount')::bigint, (it->>'tax')::bigint, nullif(it->>'cost','')::bigint);
  end loop;
  for pay in select * from jsonb_array_elements(p->'payments') loop
    insert into payments(id,tenant_id,invoice_id,method,amount,ref) values ((pay->>'id')::uuid, v_tenant, v_id, pay->>'method', (pay->>'amount')::bigint, nullif(pay->>'ref',''));
  end loop;
  -- البيع الآجل: كل دفعة method=credit لازم ref = رقم العميل، وبتتسجّل في دفتر الديون (المرتجع بيقلّل الدين)
  for pay in select * from jsonb_array_elements(p->'payments') loop
    if pay->>'method' = 'credit' then
      if nullif(pay->>'ref','') is null or not exists (select 1 from customers c where c.id = (pay->>'ref')::uuid and c.tenant_id = v_tenant) then raise exception 'البيع الآجل لازم يتحدد له عميل'; end if;
      insert into party_ledger(tenant_id, party_kind, party_id, kind, delta, note)
      values (v_tenant, 'customer', (pay->>'ref')::uuid, case when coalesce((p->>'is_return')::boolean,false) then 'payment' else 'credit' end,
              case when coalesce((p->>'is_return')::boolean,false) then -(pay->>'amount')::bigint else (pay->>'amount')::bigint end, 'فاتورة ' || (p->>'invoice_no'));
    end if;
  end loop;
  for mv in select * from jsonb_array_elements(p->'movements') loop
    insert into stock_movements(id,tenant_id,warehouse_id,product_id,batch_id,qty,kind,ref_id,created_by)
    values ((mv->>'id')::uuid, v_tenant, (mv->>'warehouse_id')::uuid, (mv->>'product_id')::uuid, nullif(mv->>'batch_id','')::uuid, (mv->>'qty')::numeric, mv->>'kind', v_id, auth.uid());
  end loop;
  return 'ok';
end $$;
grant execute on function cx_post_sale(jsonb) to authenticated;


-- patch-17: متجر مخصص لكل نشاط (قالب/ألوان/أقسام)، صور المتجر، خدمات الزائر، وطلب حجز من الزائر
alter table public_profiles add column if not exists store jsonb not null default '{}'::jsonb;
alter table svc_bookings drop constraint if exists svc_bookings_status_check;
alter table svc_bookings add constraint svc_bookings_status_check check (status in ('requested','booked','done','cancelled','no_show'));
alter table svc_bookings add column if not exists request_phone text;

create or replace function pub_profile(p_id uuid) returns jsonb language sql stable security definer set search_path=public as $$
  select to_jsonb(x) from (select t.id, t.name, t.code, t.business_type, t.activities, p.category, p.subcategory, p.description, p.logo_url, p.cover_url, p.phone, p.whatsapp, p.address, p.lat, p.lng, p.hours, p.delivers, p.show_catalog, p.store
    from public_profiles p join tenants t on t.id = p.tenant_id where t.id = p_id and p.listed and t.is_active and t.sub_status <> 'expired') x $$;

create or replace function pub_services(p_id uuid) returns jsonb language sql stable security definer set search_path=public as $$
  select coalesce(jsonb_agg(r), '[]'::jsonb) from (
    select s.id, s.name, s.price, s.duration_min from svc_services s
    where s.tenant_id = p_id and s.is_active
      and exists (select 1 from public_profiles p join tenants t on t.id = p.tenant_id where p.tenant_id = p_id and p.listed and t.is_active and t.sub_status <> 'expired')
    order by s.name limit 60) r $$;

-- طلب حجز من الزائر (بدون حساب): بيدخل كـ «طلب» والنشاط بيأكده أو يرفضه. حماية بسيطة من الإزعاج.
create or replace function pub_request_booking(p_id uuid, p_service uuid, p_name text, p_phone text, p_at timestamptz, p_note text default null) returns text
language plpgsql security definer set search_path=public as $$
declare s svc_services; c uuid; ph text := regexp_replace(coalesce(p_phone,''), '[^0-9+]', '', 'g'); nm text := btrim(coalesce(p_name,''));
begin
  if not exists (select 1 from public_profiles p join tenants t on t.id = p.tenant_id where p.tenant_id = p_id and p.listed and t.is_active and t.sub_status <> 'expired') then raise exception 'unavailable'; end if;
  if length(nm) < 2 or length(nm) > 80 then raise exception 'bad_name'; end if;
  if length(ph) < 8 or length(ph) > 16 then raise exception 'bad_phone'; end if;
  if p_at is null or p_at < now() - interval '1 hour' or p_at > now() + interval '1 year' then raise exception 'bad_time'; end if;
  if (select count(*) from svc_bookings where tenant_id = p_id and status = 'requested' and request_phone = ph and created_at > now() - interval '1 day') >= 3 then raise exception 'too_many'; end if;
  if (select count(*) from svc_bookings where tenant_id = p_id and status = 'requested' and created_at > now() - interval '1 hour') >= 40 then raise exception 'busy'; end if;
  select * into s from svc_services where id = p_service and tenant_id = p_id and is_active;
  select id into c from svc_clients where tenant_id = p_id and phone = ph limit 1;
  if c is null then insert into svc_clients(tenant_id, name, phone, notes) values (p_id, nm, ph, 'من الدليل العام') returning id into c; end if;
  insert into svc_bookings(tenant_id, client_id, service_id, title, starts_at, duration_min, price, status, notes, request_phone)
  values (p_id, c, s.id, coalesce(s.name, 'طلب حجز'), p_at, coalesce(s.duration_min, 30), coalesce(s.price, 0), 'requested', left(nullif(btrim(coalesce(p_note,'')), ''), 300), ph);
  return 'ok';
end $$;
grant execute on function pub_profile(uuid), pub_services(uuid), pub_request_booking(uuid,uuid,text,text,timestamptz,text) to anon, authenticated;

-- صور المتجر (لوجو/غلاف/معرض): الرفع للمالك فقط داخل مجلد شركته
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('store-media', 'store-media', true, 3145728, array['image/jpeg','image/png','image/webp']) on conflict (id) do update set public = true, file_size_limit = 3145728, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists store_media_ins on storage.objects; drop policy if exists store_media_upd on storage.objects; drop policy if exists store_media_del on storage.objects;
create policy store_media_ins on storage.objects for insert to authenticated with check (bucket_id = 'store-media' and (storage.foldername(name))[1] = cx_my_tenant()::text and cx_my_role() = 'cfo');
create policy store_media_upd on storage.objects for update to authenticated using (bucket_id = 'store-media' and (storage.foldername(name))[1] = cx_my_tenant()::text and cx_my_role() = 'cfo');
create policy store_media_del on storage.objects for delete to authenticated using (bucket_id = 'store-media' and (storage.foldername(name))[1] = cx_my_tenant()::text and cx_my_role() = 'cfo');


-- patch-18: صورة المنتج في المتجر العام
alter table products add column if not exists image_url text;
create or replace function pub_catalog(p_id uuid, p_limit int default 30, p_offset int default 0) returns jsonb language sql stable security definer set search_path=public as $$
  select coalesce(jsonb_agg(r), '[]'::jsonb) from (
    select pr.id, pr.name, pr.price, pr.category, pr.unit, pr.image_url from products pr
    where pr.tenant_id = p_id and pr.is_active and pr.is_public
      and exists (select 1 from public_profiles p join tenants t on t.id = p.tenant_id where p.tenant_id = p_id and p.listed and p.show_catalog and t.is_active and t.sub_status <> 'expired')
    order by pr.category nulls last, pr.name limit least(greatest(p_limit, 1), 60) offset greatest(p_offset, 0)) r $$;
grant execute on function pub_catalog(uuid,int,int) to anon, authenticated;


-- patch-20: اسم مستخدم فريد + فحص التكرار
create unique index if not exists ux_profiles_username on profiles (lower(username)) where username is not null;
create or replace function nv_username_check(p_username text) returns text language plpgsql stable security definer set search_path=public as $$
declare u text := lower(btrim(coalesce(p_username,'')));
begin
  if auth.uid() is null then raise exception 'forbidden'; end if;
  if u !~ '^[a-z0-9._-]{3,30}$' then return 'invalid'; end if;
  if exists (select 1 from profiles where lower(username) = u and user_id <> auth.uid()) then return 'taken'; end if;
  return 'ok';
end $$;
create or replace function nv_set_username(p_username text) returns text language plpgsql security definer set search_path=public as $$
declare u text := lower(btrim(coalesce(p_username,''))); r text;
begin
  r := nv_username_check(u); if r <> 'ok' then return r; end if;
  update profiles set username = u where user_id = auth.uid(); return 'ok';
exception when unique_violation then return 'taken';
end $$;
revoke all on function nv_username_check(text), nv_set_username(text) from public; grant execute on function nv_username_check(text), nv_set_username(text) to authenticated;


-- patch-21: مخازن بأسماء يحددها المالك + أرفف وخانات + حد إعادة الطلب + أوامر شراء + مديولات اختيارية
alter table products add column if not exists reorder_level numeric(14,3) not null default 0 check (reorder_level >= 0);
alter table tenants add column if not exists modules text[];

drop policy if exists p_wh_owner on warehouses;
create policy p_wh_owner on warehouses for all to authenticated using (tenant_id = cx_my_tenant() and cx_my_role() = 'cfo') with check (tenant_id = cx_my_tenant() and cx_my_role() = 'cfo');

create table if not exists warehouse_locations (
  id uuid primary key default gen_random_uuid(), tenant_id uuid not null references tenants(id) on delete cascade,
  warehouse_id uuid not null references warehouses(id) on delete cascade, code text not null check (length(code) between 1 and 40), label text,
  created_at timestamptz not null default now(), unique (warehouse_id, code));
create table if not exists product_locations (
  tenant_id uuid not null references tenants(id) on delete cascade, warehouse_id uuid not null references warehouses(id) on delete cascade,
  product_id uuid not null references products(id) on delete cascade, location_id uuid not null references warehouse_locations(id) on delete cascade,
  primary key (warehouse_id, product_id));
create index if not exists ix_pl_loc on product_locations (location_id);

create table if not exists purchase_orders (
  id uuid primary key default gen_random_uuid(), tenant_id uuid not null references tenants(id) on delete cascade,
  supplier_id uuid references suppliers(id) on delete set null, warehouse_id uuid not null references warehouses(id),
  status text not null default 'draft' check (status in ('draft','received','cancelled')), pay_kind text not null default 'cash' check (pay_kind in ('cash','credit')),
  note text, total bigint not null default 0, created_by uuid default auth.uid(), created_at timestamptz not null default now(), received_at timestamptz);
create table if not exists purchase_lines (
  id uuid primary key default gen_random_uuid(), tenant_id uuid not null references tenants(id) on delete cascade,
  po_id uuid not null references purchase_orders(id) on delete cascade, product_id uuid not null references products(id),
  qty numeric(14,3) not null check (qty > 0), unit_cost bigint not null default 0 check (unit_cost >= 0));
create index if not exists ix_pol_po on purchase_lines (po_id);
create index if not exists ix_po_t on purchase_orders (tenant_id, created_at desc);

do $$ declare t text; begin foreach t in array array['warehouse_locations','product_locations','purchase_orders','purchase_lines'] loop
  execute format('alter table %I enable row level security', t);
  execute format('drop policy if exists p_%1$s on %1$I', t);
  execute format('create policy p_%1$s on %1$I for all to authenticated using (tenant_id = cx_my_tenant() and cx_my_role() in (''cfo'',''branch_manager'',''storekeeper'',''accountant'')) with check (tenant_id = cx_my_tenant() and cx_my_role() in (''cfo'',''branch_manager'',''storekeeper'',''accountant''))', t);
end loop; end $$;
grant select, insert, update, delete on warehouse_locations, product_locations, purchase_orders, purchase_lines to authenticated;

-- النواقص: رصيد كل الأصناف (من غير مخازن الهالك) لحد ما يوصل لحد إعادة الطلب
create or replace function nv_low_stock() returns jsonb language sql stable security invoker set search_path=public as $$
  select coalesce(jsonb_agg(r order by r.qty), '[]'::jsonb) from (
    select p.id as product_id, p.name, p.unit, p.reorder_level, coalesce(sum(m.qty) filter (where w.kind <> 'damaged'), 0) as qty
    from products p left join stock_movements m on m.product_id = p.id left join warehouses w on w.id = m.warehouse_id
    where p.is_active and p.reorder_level > 0 group by p.id having coalesce(sum(m.qty) filter (where w.kind <> 'damaged'), 0) <= p.reorder_level) r $$;

-- استلام أمر شراء: حركات مخزون دخول + تحديث آخر تكلفة + دين للمورد لو الشراء آجل. مرة واحدة فقط.
create or replace function nv_receive_po(p_po uuid) returns text language plpgsql security definer set search_path=public as $$
declare o purchase_orders; l purchase_lines; v_total bigint := 0; w warehouses;
begin
  select * into o from purchase_orders where id = p_po and tenant_id = cx_my_tenant() for update; if not found then raise exception 'not_found'; end if;
  if cx_my_role() not in ('cfo','branch_manager','storekeeper','accountant') then raise exception 'forbidden'; end if;
  select * into w from warehouses where id = o.warehouse_id; if w.branch_id is not null and not cx_can_branch(w.branch_id) then raise exception 'forbidden'; end if;
  if o.status = 'received' then return 'already'; end if; if o.status <> 'draft' then raise exception 'bad_state'; end if;
  for l in select * from purchase_lines where po_id = p_po loop
    insert into stock_movements(id, tenant_id, warehouse_id, product_id, qty, kind, reason, ref_id, created_by) values (gen_random_uuid(), o.tenant_id, o.warehouse_id, l.product_id, l.qty, 'purchase', 'استلام أمر شراء', o.id, auth.uid());
    if l.unit_cost > 0 then update products set cost = l.unit_cost where id = l.product_id; end if;
    v_total := v_total + round(l.qty * l.unit_cost);
  end loop;
  update purchase_orders set status = 'received', received_at = now(), total = v_total where id = o.id;
  if o.pay_kind = 'credit' and o.supplier_id is not null and v_total > 0 then
    insert into party_ledger(tenant_id, party_kind, party_id, kind, delta, note) values (o.tenant_id, 'supplier', o.supplier_id, 'credit', v_total, 'أمر شراء ' || left(o.id::text, 8));
  end if;
  return 'ok';
end $$;

create or replace function nv_set_modules(p_modules text[]) returns void language plpgsql security definer set search_path=public as $$
begin
  if cx_my_role() <> 'cfo' then raise exception 'forbidden'; end if;
  update tenants set modules = (select coalesce(array_agg(distinct m), '{}') from unnest(p_modules) m where m in ('inventory','purchasing','hr','finance','reports','sales','services','restaurant','contracting')) where id = cx_my_tenant();
end $$;
revoke all on function nv_low_stock(), nv_receive_po(uuid), nv_set_modules(text[]) from public; grant execute on function nv_low_stock(), nv_receive_po(uuid), nv_set_modules(text[]) to authenticated;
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
-- patch-23: بحث الدليل بالأنشطة (pub_search2)
create or replace function pub_search2(p_category text default null, p_acts text[] default null, p_lat double precision default null, p_lng double precision default null, p_q text default null, p_limit int default 20, p_offset int default 0, p_radius_km double precision default null) returns jsonb language sql stable security definer set search_path=public as $$
  select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from (
    select z.id, z.name, z.code, z.business_type, z.category, z.subcategory, z.logo_url, z.address, z.phone, z.whatsapp, z.delivers, z.hours, z.activities, round(z.d::numeric, 1) as distance_km from (
      select t.id, t.name, t.code, t.business_type, p.category, p.subcategory, p.logo_url, p.address, p.phone, p.whatsapp, p.delivers, p.hours, t.activities,
        case when p_lat is null or p_lng is null or not p.location_confirmed or p.lat is null or p.lng is null then null
          else 6371 * 2 * asin(sqrt(least(1, power(sin(radians(p.lat - p_lat) / 2), 2) + cos(radians(p_lat)) * cos(radians(p.lat)) * power(sin(radians(p.lng - p_lng) / 2), 2)))) end as d
      from public_profiles p join tenants t on t.id = p.tenant_id
      where p.listed and t.is_active and t.sub_status <> 'expired'
        and (p_category is null or p.category = p_category)
        and ( (p_acts is null and coalesce(p_q,'') = '')
              or (p_acts is not null and t.activities && p_acts)
              or (coalesce(p_q,'') <> '' and (t.name ilike '%' || p_q || '%' or p.description ilike '%' || p_q || '%')) )
    ) z where (p_radius_km is null or (z.d is not null and z.d <= p_radius_km))
    order by z.d nulls last, z.name
    limit least(greatest(p_limit, 1), 50) offset greatest(p_offset, 0)
  ) r $$;
grant execute on function pub_search2(text, text[], double precision, double precision, text, int, int, double precision) to anon, authenticated;
-- patch-24: ربط الأجهزة (device_links) + nv_link_device. مطبّق على القاعدة الحية.
create table if not exists device_links (
  id uuid primary key default gen_random_uuid(), tenant_id uuid not null references tenants(id) on delete cascade, user_id uuid not null default auth.uid(),
  code text not null, name text not null, kind text not null default 'other' check (kind in ('phone','computer','tablet','other')),
  status text not null default 'pending' check (status in ('pending','linked')), created_at timestamptz not null default now(), linked_at timestamptz, linked_by uuid, last_seen timestamptz not null default now());
create index if not exists ix_dl_t on device_links (tenant_id, status);
alter table device_links enable row level security;
drop policy if exists p_dl_sel on device_links; create policy p_dl_sel on device_links for select to authenticated using (tenant_id = cx_my_tenant());
drop policy if exists p_dl_ins on device_links; create policy p_dl_ins on device_links for insert to authenticated with check (tenant_id = cx_my_tenant() and user_id = auth.uid());
drop policy if exists p_dl_upd on device_links; create policy p_dl_upd on device_links for update to authenticated using (tenant_id = cx_my_tenant()) with check (tenant_id = cx_my_tenant());
drop policy if exists p_dl_del on device_links; create policy p_dl_del on device_links for delete to authenticated using (tenant_id = cx_my_tenant() and (user_id = auth.uid() or cx_my_role() = 'cfo'));
grant select, insert, update, delete on device_links to authenticated;
do $$ begin alter publication supabase_realtime add table device_links; exception when duplicate_object then null; end $$;
alter table device_links replica identity full;
create or replace function nv_link_device(p_code text) returns text language plpgsql security definer set search_path=public as $$
declare d device_links;
begin
  select * into d from device_links where tenant_id = cx_my_tenant() and code = trim(p_code) and status = 'pending' and created_at > now() - interval '10 minutes' order by created_at desc limit 1;
  if not found then raise exception 'bad_code'; end if;
  update device_links set status = 'linked', linked_at = now(), linked_by = auth.uid() where id = d.id;
  return d.name;
end $$;
grant execute on function nv_link_device(text) to authenticated;
-- patch-25: جلسة جرد مشتركة (الموبايل يمسح، والكمبيوتر يشوف لحظياً)
create table if not exists stocktake_sessions (
  id uuid primary key default gen_random_uuid(), tenant_id uuid not null references tenants(id) on delete cascade, warehouse_id uuid not null references warehouses(id) on delete cascade,
  full_count boolean not null default true, status text not null default 'open' check (status in ('open','posted','cancelled')), created_by uuid default auth.uid(), created_at timestamptz not null default now(), posted_at timestamptz);
create unique index if not exists ux_sts_open on stocktake_sessions (warehouse_id) where status = 'open';
create table if not exists stocktake_counts (
  session_id uuid not null references stocktake_sessions(id) on delete cascade, tenant_id uuid not null, product_id uuid not null, mode text not null check (mode in ('count','damage','destroy')),
  qty numeric(14,3) not null default 0, updated_at timestamptz not null default now(), updated_by uuid default auth.uid(), primary key (session_id, product_id, mode));
alter table stocktake_sessions enable row level security; alter table stocktake_counts enable row level security;
drop policy if exists p_sts_sel on stocktake_sessions; create policy p_sts_sel on stocktake_sessions for select to authenticated using (tenant_id = cx_my_tenant());
drop policy if exists p_stc_sel on stocktake_counts; create policy p_stc_sel on stocktake_counts for select to authenticated using (tenant_id = cx_my_tenant());
grant select on stocktake_sessions, stocktake_counts to authenticated;
do $$ begin alter publication supabase_realtime add table stocktake_counts; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table stocktake_sessions; exception when duplicate_object then null; end $$;
alter table stocktake_counts replica identity full; alter table stocktake_sessions replica identity full;
create or replace function nv_count_open(p_wh uuid, p_full boolean default true) returns uuid language plpgsql security definer set search_path=public as $$
declare w warehouses; s uuid;
begin
  select * into w from warehouses where id = p_wh and tenant_id = cx_my_tenant(); if not found then raise exception 'forbidden'; end if;
  if cx_my_role() not in ('cfo','branch_manager','storekeeper','accountant') then raise exception 'forbidden'; end if;
  select id into s from stocktake_sessions where warehouse_id = p_wh and status = 'open';
  if s is null then begin insert into stocktake_sessions (tenant_id, warehouse_id, full_count) values (w.tenant_id, p_wh, p_full) returning id into s;
    exception when unique_violation then select id into s from stocktake_sessions where warehouse_id = p_wh and status = 'open'; end; end if;
  return s;
end $$;
create or replace function nv_count_add(p_session uuid, p_product uuid, p_mode text, p_qty numeric) returns void language plpgsql security definer set search_path=public as $$
declare s stocktake_sessions;
begin
  select * into s from stocktake_sessions where id = p_session and tenant_id = cx_my_tenant() and status = 'open'; if not found then raise exception 'session_closed'; end if;
  if cx_my_role() not in ('cfo','branch_manager','storekeeper','accountant') then raise exception 'forbidden'; end if;
  if p_mode not in ('count','damage','destroy') or p_qty is null or p_qty <= 0 or p_qty > 100000 then raise exception 'bad_qty'; end if;
  if not exists (select 1 from products where id = p_product and tenant_id = s.tenant_id) then raise exception 'bad_product'; end if;
  insert into stocktake_counts (session_id, tenant_id, product_id, mode, qty) values (s.id, s.tenant_id, p_product, p_mode, p_qty)
    on conflict (session_id, product_id, mode) do update set qty = stocktake_counts.qty + excluded.qty, updated_at = now(), updated_by = auth.uid();
end $$;
create or replace function nv_count_set(p_session uuid, p_product uuid, p_mode text, p_qty numeric) returns void language plpgsql security definer set search_path=public as $$
declare s stocktake_sessions;
begin
  select * into s from stocktake_sessions where id = p_session and tenant_id = cx_my_tenant() and status = 'open'; if not found then raise exception 'session_closed'; end if;
  if cx_my_role() not in ('cfo','branch_manager','storekeeper','accountant') then raise exception 'forbidden'; end if;
  if p_mode not in ('count','damage','destroy') or p_qty is null or p_qty < 0 or p_qty > 100000 then raise exception 'bad_qty'; end if;
  if p_qty = 0 then delete from stocktake_counts where session_id = s.id and product_id = p_product and mode = p_mode; return; end if;
  insert into stocktake_counts (session_id, tenant_id, product_id, mode, qty) values (s.id, s.tenant_id, p_product, p_mode, p_qty)
    on conflict (session_id, product_id, mode) do update set qty = excluded.qty, updated_at = now(), updated_by = auth.uid();
end $$;
create or replace function nv_count_close(p_session uuid, p_status text) returns void language plpgsql security definer set search_path=public as $$
begin
  if p_status not in ('posted','cancelled') then raise exception 'bad_status'; end if;
  if cx_my_role() not in ('cfo','branch_manager','storekeeper','accountant') then raise exception 'forbidden'; end if;
  update stocktake_sessions set status = p_status, posted_at = now() where id = p_session and tenant_id = cx_my_tenant() and status = 'open';
end $$;
grant execute on function nv_count_open(uuid, boolean), nv_count_add(uuid, uuid, text, numeric), nv_count_set(uuid, uuid, text, numeric), nv_count_close(uuid, text) to authenticated;

-- patch-26: حجز كامل من الزائر (فندق/خدمة/معرض…) بتفاصيل حسب النشاط + عربون يتدفع أونلاين لحساب التاجر
alter table svc_bookings add column if not exists details jsonb not null default '{}'::jsonb;
alter table svc_bookings add column if not exists track text;
alter table svc_bookings add column if not exists amount_due bigint not null default 0;
alter table svc_bookings add column if not exists pay_status text not null default 'none';
alter table svc_bookings add column if not exists pay_method text;
alter table svc_bookings add column if not exists pay_ref text;
update svc_bookings set track = replace(gen_random_uuid()::text, '-', '') where track is null;
alter table svc_bookings alter column track set default replace(gen_random_uuid()::text, '-', '');
alter table svc_bookings alter column track set not null;
create unique index if not exists ux_svc_bookings_track on svc_bookings(track);
alter table svc_bookings drop constraint if exists svc_bookings_amount_due_check;
alter table svc_bookings add constraint svc_bookings_amount_due_check check (amount_due >= 0);
alter table svc_bookings drop constraint if exists svc_bookings_pay_status_check;
alter table svc_bookings add constraint svc_bookings_pay_status_check check (pay_status in ('none','unpaid','paid'));

-- طلب حجز بتفاصيل: السيرفر هو اللي بيحسب السعر (سعر الخدمة × عدد الليالي × عدد الوحدات) والعربون من إعداد المتجر (deposit_pct)
create or replace function pub_request_booking2(p_id uuid, p_service uuid, p_name text, p_phone text, p_at timestamptz, p_note text default null, p_details jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path=public as $$
declare s svc_services; c uuid; ph text := regexp_replace(coalesce(p_phone,''), '[^0-9+]', '', 'g'); nm text := btrim(coalesce(p_name,''));
  d jsonb := '{}'::jsonb; k text; val jsonb; n int := 0; ci date; co date; nights int := 1; units int := 1; total bigint := 0; pct int := 0; due bigint := 0; at_ timestamptz := p_at; dur int; bk svc_bookings;
begin
  if not exists (select 1 from public_profiles p join tenants t on t.id = p.tenant_id where p.tenant_id = p_id and p.listed and t.is_active and t.sub_status <> 'expired') then raise exception 'unavailable'; end if;
  if length(nm) < 2 or length(nm) > 80 then raise exception 'bad_name'; end if;
  if length(ph) < 8 or length(ph) > 16 then raise exception 'bad_phone'; end if;
  if (select count(*) from svc_bookings where tenant_id = p_id and status = 'requested' and request_phone = ph and created_at > now() - interval '1 day') >= 3 then raise exception 'too_many'; end if;
  if (select count(*) from svc_bookings where tenant_id = p_id and status = 'requested' and created_at > now() - interval '1 hour') >= 40 then raise exception 'busy'; end if;
  -- تنظيف التفاصيل: مفاتيح إنجليزي قصيرة بس، قيم نصية/رقمية قصيرة، حد أقصى 14 خانة
  if jsonb_typeof(coalesce(p_details, '{}'::jsonb)) = 'object' then
    for k, val in select key, value from jsonb_each(p_details) loop
      exit when n >= 14;
      if k ~ '^[a-z_]{1,24}$' and jsonb_typeof(val) in ('string','number','boolean') then n := n + 1; d := d || jsonb_build_object(k, left(regexp_replace(val #>> '{}', '[[:cntrl:]]', ' ', 'g'), 160)); end if;
    end loop;
  end if;
  begin
    if coalesce(d->>'checkin','') <> '' then ci := (d->>'checkin')::date; end if;
    if coalesce(d->>'checkout','') <> '' then co := (d->>'checkout')::date; end if;
  exception when others then raise exception 'bad_time'; end;
  if ci is not null then
    if co is null or co <= ci or co - ci > 60 or ci < current_date - 1 or ci > current_date + 365 then raise exception 'bad_time'; end if;
    nights := co - ci; at_ := ((ci + time '14:00') at time zone 'Africa/Cairo');
  else
    if at_ is null or at_ < now() - interval '1 hour' or at_ > now() + interval '1 year' then raise exception 'bad_time'; end if;
  end if;
  if coalesce(d->>'rooms','') ~ '^[0-9]{1,2}$' then units := greatest(1, least(20, (d->>'rooms')::int)); end if;
  if coalesce(d->>'qty','') ~ '^[0-9]{1,2}$' then units := greatest(1, least(20, (d->>'qty')::int)); end if;
  select * into s from svc_services where id = p_service and tenant_id = p_id and is_active;
  if s.id is not null then total := coalesce(s.price, 0) * nights * units; end if;
  select case when p.store->>'deposit_pct' ~ '^[0-9]{1,3}$' then least(100, (p.store->>'deposit_pct')::int) else 0 end into pct from public_profiles p where p.tenant_id = p_id;
  due := round(total * coalesce(pct, 0) / 100.0);
  dur := case when ci is not null then nights * 1440 else coalesce(s.duration_min, 30) end;
  select id into c from svc_clients where tenant_id = p_id and phone = ph limit 1;
  if c is null then insert into svc_clients(tenant_id, name, phone, notes) values (p_id, nm, ph, 'من الدليل العام') returning id into c; end if;
  insert into svc_bookings(tenant_id, client_id, service_id, title, starts_at, duration_min, price, status, notes, request_phone, details, amount_due, pay_status)
  values (p_id, c, s.id, coalesce(s.name, 'طلب حجز'), at_, dur, total, 'requested', left(nullif(btrim(coalesce(p_note,'')), ''), 300), ph, d, due, case when due > 0 then 'unpaid' else 'none' end)
  returning * into bk;
  return jsonb_build_object('track', bk.track, 'total', total, 'amount_due', due, 'nights', nights, 'units', units, 'deposit_pct', coalesce(pct, 0));
end $$;

-- حالة الحجز للزائر برقم التتبع (32 حرف عشوائي): للتأكيد بعد الرجوع من بوابة الدفع
create or replace function pub_booking_status(p_track text) returns jsonb language sql stable security definer set search_path=public as $$
  select to_jsonb(x) from (select b.title, b.status, b.pay_status, b.price as total, b.amount_due, b.starts_at, b.duration_min, b.details, t.name as shop
    from svc_bookings b join tenants t on t.id = b.tenant_id where p_track ~ '^[a-f0-9]{32}$' and b.track = p_track) x $$;
grant execute on function pub_request_booking2(uuid,uuid,text,text,timestamptz,text,jsonb), pub_booking_status(text) to anon, authenticated;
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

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



-- Nodeva Cashier — مخطط قاعدة البيانات (مشروع Supabase مستقل، مش مربوط بالـ ERP)
create extension if not exists pgcrypto;

-- ===== الشركات (مول / سلسلة محلات / صيدلية) =====
create table if not exists tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  business_type text not null default 'retail' check (business_type in ('retail','pharmacy','supermarket','restaurant','mall','other')),
  has_branches boolean not null default false,
  currency text not null default 'EGP',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists branches (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  name text not null, code text, address text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists branches_tenant_idx on branches(tenant_id);
create table if not exists warehouses (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  branch_id uuid references branches(id) on delete cascade,
  name text not null,
  kind text not null default 'branch' check (kind in ('main','branch','damaged','returns','transit'))
);
create index if not exists warehouses_tenant_idx on warehouses(tenant_id, branch_id);

-- ===== المستخدمين (مرتبطين بـ auth.users) =====
create table if not exists profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  tenant_id uuid references tenants(id) on delete cascade,
  full_name text,
  role text not null check (role in ('super_admin','cfo','accountant','branch_manager','cashier','storekeeper')),
  branch_ids uuid[] not null default '{}',
  pin_hash text,                      -- للدخول بدون إنترنت (مجزّأ ومملّح)
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists profiles_tenant_idx on profiles(tenant_id);

-- دوال مساعدة للصلاحيات (SECURITY DEFINER عشان تتفادى تكرار RLS)
create or replace function cx_my_tenant() returns uuid language sql stable security definer set search_path=public as
$$ select tenant_id from profiles where user_id = auth.uid() and is_active $$;
create or replace function cx_my_role() returns text language sql stable security definer set search_path=public as
$$ select role from profiles where user_id = auth.uid() and is_active $$;
create or replace function cx_is_super() returns boolean language sql stable security definer set search_path=public as
$$ select coalesce((select role='super_admin' from profiles where user_id=auth.uid() and is_active), false) $$;
-- الفروع اللي المستخدم يقدر يشوفها: المدير المالي = كل فروع الشركة، غيره = فروعه، وشركة الفرع الواحد = فرعها
create or replace function cx_can_branch(b uuid) returns boolean language sql stable security definer set search_path=public as
$$ select exists (
  select 1 from profiles p join branches br on br.id = b and br.tenant_id = p.tenant_id
  where p.user_id = auth.uid() and p.is_active
    and (p.role = 'cfo' or b = any(p.branch_ids)
         or not (select has_branches from tenants t where t.id = p.tenant_id))
) $$;
create or replace function cx_can_report_all() returns boolean language sql stable security definer set search_path=public as
$$ select coalesce(cx_my_role() = 'cfo', false) $$;

-- ===== المنتجات =====
create table if not exists products (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  sku text not null, name text not null,
  price bigint not null check (price >= 0),          -- بالقروش
  cost bigint check (cost >= 0),
  tax_rate numeric(5,2) not null default 14,
  unit text not null default 'قطعة',
  track_batches boolean not null default false,
  category text,
  is_active boolean not null default true,
  updated_at timestamptz not null default now(),
  unique (tenant_id, sku)
);
create table if not exists product_barcodes (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  product_id uuid not null references products(id) on delete cascade,
  barcode text not null, unit_name text, unit_factor numeric(12,3) not null default 1,
  unique (tenant_id, barcode)
);
create index if not exists pb_product_idx on product_barcodes(product_id);
create table if not exists batches (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  product_id uuid not null references products(id) on delete cascade,
  batch_no text, expiry date, created_at timestamptz not null default now()
);
create index if not exists batches_product_idx on batches(product_id, expiry);

-- ===== حركات المخزون (دفتر فقط للإضافة، الرصيد = مجموع الحركات) =====
create table if not exists stock_movements (
  id uuid primary key,                     -- UUID من الجهاز → منع التكرار
  tenant_id uuid not null references tenants(id) on delete cascade,
  warehouse_id uuid not null references warehouses(id),
  product_id uuid not null references products(id),
  batch_id uuid references batches(id),
  qty numeric(14,3) not null,              -- موجب دخول / سالب خروج
  kind text not null check (kind in ('purchase','sale','return','adjust','transfer_out','transfer_in','damage','opening','count')),
  reason text, ref_id uuid, approved_by uuid references auth.users(id),
  created_by uuid references auth.users(id), created_at timestamptz not null default now()
);
create index if not exists sm_wh_prod_idx on stock_movements(warehouse_id, product_id);
create index if not exists sm_tenant_time_idx on stock_movements(tenant_id, created_at desc);
create or replace view warehouse_stock with (security_invoker = true) as
  select tenant_id, warehouse_id, product_id, sum(qty) as qty from stock_movements group by 1,2,3;

-- ===== الورديات والفواتير =====
create table if not exists shifts (
  id uuid primary key,
  tenant_id uuid not null references tenants(id) on delete cascade,
  branch_id uuid not null references branches(id),
  cashier_id uuid not null references auth.users(id),
  device_id text, opened_at timestamptz not null default now(), closed_at timestamptz,
  opening_cash bigint not null default 0, counted_cash bigint, expected_cash bigint, variance bigint
);
create index if not exists shifts_branch_idx on shifts(branch_id, opened_at desc);
create table if not exists invoices (
  id uuid primary key,
  tenant_id uuid not null references tenants(id) on delete cascade,
  branch_id uuid not null references branches(id),
  shift_id uuid references shifts(id),
  invoice_no text not null, is_return boolean not null default false, ref_invoice_id uuid references invoices(id),
  subtotal bigint not null, discount bigint not null default 0, tax bigint not null default 0, total bigint not null,
  change_given bigint not null default 0, customer_id uuid,
  created_by uuid references auth.users(id), created_at timestamptz not null default now(),
  e_invoice_uuid text, e_invoice_status text,
  unique (tenant_id, invoice_no)
);
create index if not exists inv_branch_time_idx on invoices(branch_id, created_at desc);
create index if not exists inv_shift_idx on invoices(shift_id);
create table if not exists invoice_items (
  id uuid primary key,
  tenant_id uuid not null references tenants(id) on delete cascade,
  invoice_id uuid not null references invoices(id) on delete cascade,
  product_id uuid not null references products(id), batch_id uuid references batches(id),
  name text not null, qty numeric(14,3) not null, unit_price bigint not null, discount bigint not null default 0, tax bigint not null default 0, cost bigint
);
create index if not exists ii_invoice_idx on invoice_items(invoice_id);
create index if not exists ii_product_idx on invoice_items(product_id);
create table if not exists payments (
  id uuid primary key,
  tenant_id uuid not null references tenants(id) on delete cascade,
  invoice_id uuid not null references invoices(id) on delete cascade,
  method text not null check (method in ('cash','card','wallet','loyalty','credit')), amount bigint not null check (amount > 0), ref text
);
create index if not exists pay_invoice_idx on payments(invoice_id);

-- ===== عروض / عملاء / موردين / مشتريات / أجهزة / سجل تدقيق =====
create table if not exists promotions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  name text not null, config jsonb not null, is_active boolean not null default true
);
create table if not exists customers (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  name text not null, phone text, points bigint not null default 0
);
create table if not exists suppliers (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  name text not null, phone text
);
create table if not exists purchases (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  warehouse_id uuid not null references warehouses(id), supplier_id uuid references suppliers(id),
  total bigint not null default 0, created_by uuid references auth.users(id), created_at timestamptz not null default now()
);
create table if not exists hardware_configs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  branch_id uuid references branches(id) on delete cascade, device_id text not null,
  config jsonb not null default '{}'::jsonb,   -- طابعة، قارئ، سير، ميزان، درج
  unique (tenant_id, device_id)
);
create table if not exists audit_log (
  id bigint generated always as identity primary key,
  tenant_id uuid, user_id uuid, action text not null, table_name text, row_id text, detail jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_tenant_idx on audit_log(tenant_id, created_at desc);
-- سجل التدقيق لا يتعدل ولا يتحذف
create or replace function cx_audit_immutable() returns trigger language plpgsql as $$ begin raise exception 'audit_log is immutable'; end $$;
drop trigger if exists audit_no_change on audit_log;
create trigger audit_no_change before update or delete on audit_log for each row execute function cx_audit_immutable();
-- الفواتير ما تتعدلش بعد الإنشاء (التصحيح بمرتجع)
create or replace function cx_invoice_immutable() returns trigger language plpgsql as $$ begin raise exception 'الفاتورة لا تُعدَّل، استخدم مرتجع'; end $$;
drop trigger if exists inv_no_update on invoices;
create trigger inv_no_update before update of subtotal,discount,tax,total,tenant_id,branch_id on invoices for each row execute function cx_invoice_immutable();
-- حركات المخزون لا تتعدل ولا تتحذف
drop trigger if exists sm_no_change on stock_movements;
create trigger sm_no_change before update or delete on stock_movements for each row execute function cx_audit_immutable();

-- ===== دوال التقارير (المدير المالي = كل الفروع، المحاسب/المدير = فروعه) =====
create or replace function cx_sales_report(p_from timestamptz, p_to timestamptz)
returns table(branch_id uuid, branch_name text, invoices bigint, sales bigint, returns bigint, discount bigint, tax bigint)
language sql stable security invoker set search_path=public as $$
  select b.id, b.name, count(i.id) filter (where not i.is_return),
         coalesce(sum(i.total) filter (where not i.is_return),0), coalesce(sum(i.total) filter (where i.is_return),0),
         coalesce(sum(i.discount),0), coalesce(sum(i.tax),0)
  from branches b left join invoices i on i.branch_id=b.id and i.created_at >= p_from and i.created_at < p_to
  group by b.id, b.name order by b.name $$;   -- RLS على branches/invoices بتحدد النطاق تلقائياً
create or replace function cx_damage_report(p_from timestamptz, p_to timestamptz)
returns table(warehouse_id uuid, product_id uuid, qty numeric) language sql stable security invoker set search_path=public as $$
  select warehouse_id, product_id, -sum(qty) from stock_movements where kind='damage' and created_at >= p_from and created_at < p_to group by 1,2 $$;

-- ===== RLS =====
do $$ declare t text; begin
  foreach t in array array['tenants','branches','warehouses','profiles','products','product_barcodes','batches','stock_movements','shifts','invoices','invoice_items','payments','promotions','customers','suppliers','purchases','hardware_configs','audit_log'] loop
    execute format('alter table %I enable row level security', t);
  end loop; end $$;

-- الشركة: المستخدم يشوف شركته، السوبر أدمن يشوف الكل (إدارة فقط)
drop policy if exists p_tenants on tenants; create policy p_tenants on tenants for select to authenticated using (id = cx_my_tenant() or cx_is_super());
drop policy if exists p_tenants_w on tenants; create policy p_tenants_w on tenants for all to authenticated using (cx_is_super()) with check (cx_is_super());
drop policy if exists p_branches on branches; create policy p_branches on branches for select to authenticated using (cx_is_super() or (tenant_id = cx_my_tenant() and cx_can_branch(id)));
drop policy if exists p_branches_w on branches; create policy p_branches_w on branches for all to authenticated using (cx_is_super()) with check (cx_is_super());
drop policy if exists p_wh on warehouses; create policy p_wh on warehouses for select to authenticated using (tenant_id = cx_my_tenant() and (branch_id is null or cx_can_branch(branch_id)) or cx_is_super());
drop policy if exists p_wh_w on warehouses; create policy p_wh_w on warehouses for all to authenticated using (cx_is_super()) with check (cx_is_super());
drop policy if exists p_prof on profiles; create policy p_prof on profiles for select to authenticated using (user_id = auth.uid() or cx_is_super() or (tenant_id = cx_my_tenant() and cx_my_role() = 'cfo'));
-- الكتابة في profiles بتتم عبر Edge Function بصلاحية الخدمة فقط (مفيش سياسة كتابة للعميل)

-- بيانات الشركة العامة (منتجات، باركود، دفعات، عروض، عملاء): قراءة لكل مستخدم الشركة، كتابة للمدراء
do $$ declare t text; begin
  foreach t in array array['products','product_barcodes','batches','promotions','customers','suppliers'] loop
    execute format('drop policy if exists p_r on %I', t);
    execute format('create policy p_r on %I for select to authenticated using (tenant_id = cx_my_tenant())', t);
    execute format('drop policy if exists p_w on %I', t);
    execute format('create policy p_w on %I for all to authenticated using (tenant_id = cx_my_tenant() and cx_my_role() in (''cfo'',''branch_manager'',''storekeeper'')) with check (tenant_id = cx_my_tenant() and cx_my_role() in (''cfo'',''branch_manager'',''storekeeper''))', t);
  end loop; end $$;
-- الكاشير يضيف عملاء بس
drop policy if exists p_cust_cashier on customers; create policy p_cust_cashier on customers for insert to authenticated with check (tenant_id = cx_my_tenant() and cx_my_role() = 'cashier');

-- المخزون: حسب فرع المخزن
drop policy if exists p_sm_r on stock_movements; create policy p_sm_r on stock_movements for select to authenticated using (tenant_id = cx_my_tenant() and exists (select 1 from warehouses w where w.id = warehouse_id and (w.branch_id is null or cx_can_branch(w.branch_id))) and cx_my_role() <> 'cashier' or (tenant_id = cx_my_tenant() and cx_my_role()='cashier' and exists (select 1 from warehouses w where w.id = warehouse_id and cx_can_branch(w.branch_id))));
drop policy if exists p_sm_w on stock_movements; create policy p_sm_w on stock_movements for insert to authenticated with check (tenant_id = cx_my_tenant() and exists (select 1 from warehouses w where w.id = warehouse_id and (w.branch_id is null or cx_can_branch(w.branch_id))) and (cx_my_role() in ('cfo','branch_manager','storekeeper') or (cx_my_role()='cashier' and kind in ('sale','return'))));

-- الورديات والفواتير: حسب الفرع. الكاشير يكتب فواتير فرعه، التقارير للمحاسب/المدير/المالي
drop policy if exists p_shift_r on shifts; create policy p_shift_r on shifts for select to authenticated using (tenant_id = cx_my_tenant() and cx_can_branch(branch_id) and (cx_my_role() <> 'cashier' or cashier_id = auth.uid()));
drop policy if exists p_shift_w on shifts; create policy p_shift_w on shifts for insert to authenticated with check (tenant_id = cx_my_tenant() and cx_can_branch(branch_id) and cashier_id = auth.uid());
drop policy if exists p_shift_u on shifts; create policy p_shift_u on shifts for update to authenticated using (tenant_id = cx_my_tenant() and cashier_id = auth.uid() and closed_at is null) with check (tenant_id = cx_my_tenant() and cashier_id = auth.uid());
drop policy if exists p_inv_r on invoices; create policy p_inv_r on invoices for select to authenticated using (tenant_id = cx_my_tenant() and cx_can_branch(branch_id) and (cx_my_role() <> 'cashier' or created_by = auth.uid()));
drop policy if exists p_inv_w on invoices; create policy p_inv_w on invoices for insert to authenticated with check (tenant_id = cx_my_tenant() and cx_can_branch(branch_id) and cx_my_role() in ('cashier','branch_manager') and created_by = auth.uid());
drop policy if exists p_ii_r on invoice_items; create policy p_ii_r on invoice_items for select to authenticated using (exists (select 1 from invoices i where i.id = invoice_id));
drop policy if exists p_ii_w on invoice_items; create policy p_ii_w on invoice_items for insert to authenticated with check (tenant_id = cx_my_tenant() and exists (select 1 from invoices i where i.id = invoice_id and i.created_by = auth.uid()));
drop policy if exists p_pay_r on payments; create policy p_pay_r on payments for select to authenticated using (exists (select 1 from invoices i where i.id = invoice_id));
drop policy if exists p_pay_w on payments; create policy p_pay_w on payments for insert to authenticated with check (tenant_id = cx_my_tenant() and exists (select 1 from invoices i where i.id = invoice_id and i.created_by = auth.uid()));
drop policy if exists p_pur on purchases; create policy p_pur on purchases for all to authenticated using (tenant_id = cx_my_tenant() and cx_my_role() in ('cfo','accountant','storekeeper','branch_manager')) with check (tenant_id = cx_my_tenant() and cx_my_role() in ('cfo','storekeeper','branch_manager'));
drop policy if exists p_hw on hardware_configs; create policy p_hw on hardware_configs for all to authenticated using (tenant_id = cx_my_tenant()) with check (tenant_id = cx_my_tenant() and cx_my_role() in ('cfo','branch_manager'));
drop policy if exists p_audit_r on audit_log; create policy p_audit_r on audit_log for select to authenticated using (tenant_id = cx_my_tenant() and cx_my_role() in ('cfo','accountant'));
drop policy if exists p_audit_w on audit_log; create policy p_audit_w on audit_log for insert to authenticated with check (tenant_id = cx_my_tenant() and user_id = auth.uid());

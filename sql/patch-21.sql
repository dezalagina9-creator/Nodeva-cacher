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

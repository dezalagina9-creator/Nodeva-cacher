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

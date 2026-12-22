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

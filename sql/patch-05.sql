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

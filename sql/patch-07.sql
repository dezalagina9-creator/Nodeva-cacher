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

-- patch-19: إصلاح "null value in column engines" عند تأكيد النشاط
create or replace function nv_set_activities(p_activities text[], p_biz text) returns void language plpgsql security definer set search_path=public as $$
declare p profiles; t tenants;
begin
  select * into p from profiles where user_id = auth.uid() and is_active and role = 'cfo'; if not found then raise exception 'forbidden'; end if;
  select * into t from tenants where id = p.tenant_id; if coalesce(array_length(t.activities,1),0) > 0 then raise exception 'already_set'; end if;
  if p_biz not in ('retail','pharmacy','supermarket','restaurant','mall','contracting','health','tourism','service','other') then raise exception 'bad_biz'; end if;
  if coalesce(array_length(p_activities,1),0) = 0 then raise exception 'no_activity'; end if;
  update tenants set activities = p_activities, business_type = p_biz,
    engines = coalesce((select array_agg(distinct e) from unnest(coalesce(engines,'{}') || array_remove(array[case when p_biz='restaurant' then 'restaurant' end, case when p_biz='contracting' then 'contracting' end], null)) e), '{}') where id = t.id;
end $$;
create or replace function tenants_fix_engines() returns trigger language plpgsql as $$ begin new.engines := coalesce(new.engines, '{}'); return new; end $$;
drop trigger if exists trg_tenants_engines on tenants;
create trigger trg_tenants_engines before insert or update on tenants for each row execute function tenants_fix_engines();
update tenants set engines = '{}' where engines is null;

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

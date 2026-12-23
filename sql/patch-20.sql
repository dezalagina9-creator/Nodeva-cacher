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

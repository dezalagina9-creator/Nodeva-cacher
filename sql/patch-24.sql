-- patch-24: ربط الأجهزة (device_links) + nv_link_device. مطبّق على القاعدة الحية.
create table if not exists device_links (
  id uuid primary key default gen_random_uuid(), tenant_id uuid not null references tenants(id) on delete cascade, user_id uuid not null default auth.uid(),
  code text not null, name text not null, kind text not null default 'other' check (kind in ('phone','computer','tablet','other')),
  status text not null default 'pending' check (status in ('pending','linked')), created_at timestamptz not null default now(), linked_at timestamptz, linked_by uuid, last_seen timestamptz not null default now());
create index if not exists ix_dl_t on device_links (tenant_id, status);
alter table device_links enable row level security;
drop policy if exists p_dl_sel on device_links; create policy p_dl_sel on device_links for select to authenticated using (tenant_id = cx_my_tenant());
drop policy if exists p_dl_ins on device_links; create policy p_dl_ins on device_links for insert to authenticated with check (tenant_id = cx_my_tenant() and user_id = auth.uid());
drop policy if exists p_dl_upd on device_links; create policy p_dl_upd on device_links for update to authenticated using (tenant_id = cx_my_tenant()) with check (tenant_id = cx_my_tenant());
drop policy if exists p_dl_del on device_links; create policy p_dl_del on device_links for delete to authenticated using (tenant_id = cx_my_tenant() and (user_id = auth.uid() or cx_my_role() = 'cfo'));
grant select, insert, update, delete on device_links to authenticated;
do $$ begin alter publication supabase_realtime add table device_links; exception when duplicate_object then null; end $$;
alter table device_links replica identity full;
create or replace function nv_link_device(p_code text) returns text language plpgsql security definer set search_path=public as $$
declare d device_links;
begin
  select * into d from device_links where tenant_id = cx_my_tenant() and code = trim(p_code) and status = 'pending' and created_at > now() - interval '10 minutes' order by created_at desc limit 1;
  if not found then raise exception 'bad_code'; end if;
  update device_links set status = 'linked', linked_at = now(), linked_by = auth.uid() where id = d.id;
  return d.name;
end $$;
grant execute on function nv_link_device(text) to authenticated;

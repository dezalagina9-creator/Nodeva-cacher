-- patch-17: متجر مخصص لكل نشاط (قالب/ألوان/أقسام)، صور المتجر، خدمات الزائر، وطلب حجز من الزائر
alter table public_profiles add column if not exists store jsonb not null default '{}'::jsonb;
alter table svc_bookings drop constraint if exists svc_bookings_status_check;
alter table svc_bookings add constraint svc_bookings_status_check check (status in ('requested','booked','done','cancelled','no_show'));
alter table svc_bookings add column if not exists request_phone text;

create or replace function pub_profile(p_id uuid) returns jsonb language sql stable security definer set search_path=public as $$
  select to_jsonb(x) from (select t.id, t.name, t.code, t.business_type, t.activities, p.category, p.subcategory, p.description, p.logo_url, p.cover_url, p.phone, p.whatsapp, p.address, p.lat, p.lng, p.hours, p.delivers, p.show_catalog, p.store
    from public_profiles p join tenants t on t.id = p.tenant_id where t.id = p_id and p.listed and t.is_active and t.sub_status <> 'expired') x $$;

create or replace function pub_services(p_id uuid) returns jsonb language sql stable security definer set search_path=public as $$
  select coalesce(jsonb_agg(r), '[]'::jsonb) from (
    select s.id, s.name, s.price, s.duration_min from svc_services s
    where s.tenant_id = p_id and s.is_active
      and exists (select 1 from public_profiles p join tenants t on t.id = p.tenant_id where p.tenant_id = p_id and p.listed and t.is_active and t.sub_status <> 'expired')
    order by s.name limit 60) r $$;

-- طلب حجز من الزائر (بدون حساب): بيدخل كـ «طلب» والنشاط بيأكده أو يرفضه. حماية بسيطة من الإزعاج.
create or replace function pub_request_booking(p_id uuid, p_service uuid, p_name text, p_phone text, p_at timestamptz, p_note text default null) returns text
language plpgsql security definer set search_path=public as $$
declare s svc_services; c uuid; ph text := regexp_replace(coalesce(p_phone,''), '[^0-9+]', '', 'g'); nm text := btrim(coalesce(p_name,''));
begin
  if not exists (select 1 from public_profiles p join tenants t on t.id = p.tenant_id where p.tenant_id = p_id and p.listed and t.is_active and t.sub_status <> 'expired') then raise exception 'unavailable'; end if;
  if length(nm) < 2 or length(nm) > 80 then raise exception 'bad_name'; end if;
  if length(ph) < 8 or length(ph) > 16 then raise exception 'bad_phone'; end if;
  if p_at is null or p_at < now() - interval '1 hour' or p_at > now() + interval '1 year' then raise exception 'bad_time'; end if;
  if (select count(*) from svc_bookings where tenant_id = p_id and status = 'requested' and request_phone = ph and created_at > now() - interval '1 day') >= 3 then raise exception 'too_many'; end if;
  if (select count(*) from svc_bookings where tenant_id = p_id and status = 'requested' and created_at > now() - interval '1 hour') >= 40 then raise exception 'busy'; end if;
  select * into s from svc_services where id = p_service and tenant_id = p_id and is_active;
  select id into c from svc_clients where tenant_id = p_id and phone = ph limit 1;
  if c is null then insert into svc_clients(tenant_id, name, phone, notes) values (p_id, nm, ph, 'من الدليل العام') returning id into c; end if;
  insert into svc_bookings(tenant_id, client_id, service_id, title, starts_at, duration_min, price, status, notes, request_phone)
  values (p_id, c, s.id, coalesce(s.name, 'طلب حجز'), p_at, coalesce(s.duration_min, 30), coalesce(s.price, 0), 'requested', left(nullif(btrim(coalesce(p_note,'')), ''), 300), ph);
  return 'ok';
end $$;
grant execute on function pub_profile(uuid), pub_services(uuid), pub_request_booking(uuid,uuid,text,text,timestamptz,text) to anon, authenticated;

-- صور المتجر (لوجو/غلاف/معرض): الرفع للمالك فقط داخل مجلد شركته
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('store-media', 'store-media', true, 3145728, array['image/jpeg','image/png','image/webp']) on conflict (id) do update set public = true, file_size_limit = 3145728, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists store_media_ins on storage.objects; drop policy if exists store_media_upd on storage.objects; drop policy if exists store_media_del on storage.objects;
create policy store_media_ins on storage.objects for insert to authenticated with check (bucket_id = 'store-media' and (storage.foldername(name))[1] = cx_my_tenant()::text and cx_my_role() = 'cfo');
create policy store_media_upd on storage.objects for update to authenticated using (bucket_id = 'store-media' and (storage.foldername(name))[1] = cx_my_tenant()::text and cx_my_role() = 'cfo');
create policy store_media_del on storage.objects for delete to authenticated using (bucket_id = 'store-media' and (storage.foldername(name))[1] = cx_my_tenant()::text and cx_my_role() = 'cfo');

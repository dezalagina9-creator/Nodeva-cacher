-- patch-26: حجز كامل من الزائر (فندق/خدمة/معرض…) بتفاصيل حسب النشاط + عربون يتدفع أونلاين لحساب التاجر
alter table svc_bookings add column if not exists details jsonb not null default '{}'::jsonb;
alter table svc_bookings add column if not exists track text;
alter table svc_bookings add column if not exists amount_due bigint not null default 0;
alter table svc_bookings add column if not exists pay_status text not null default 'none';
alter table svc_bookings add column if not exists pay_method text;
alter table svc_bookings add column if not exists pay_ref text;
update svc_bookings set track = replace(gen_random_uuid()::text, '-', '') where track is null;
alter table svc_bookings alter column track set default replace(gen_random_uuid()::text, '-', '');
alter table svc_bookings alter column track set not null;
create unique index if not exists ux_svc_bookings_track on svc_bookings(track);
alter table svc_bookings drop constraint if exists svc_bookings_amount_due_check;
alter table svc_bookings add constraint svc_bookings_amount_due_check check (amount_due >= 0);
alter table svc_bookings drop constraint if exists svc_bookings_pay_status_check;
alter table svc_bookings add constraint svc_bookings_pay_status_check check (pay_status in ('none','unpaid','paid'));

-- طلب حجز بتفاصيل: السيرفر هو اللي بيحسب السعر (سعر الخدمة × عدد الليالي × عدد الوحدات) والعربون من إعداد المتجر (deposit_pct)
create or replace function pub_request_booking2(p_id uuid, p_service uuid, p_name text, p_phone text, p_at timestamptz, p_note text default null, p_details jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path=public as $$
declare s svc_services; c uuid; ph text := regexp_replace(coalesce(p_phone,''), '[^0-9+]', '', 'g'); nm text := btrim(coalesce(p_name,''));
  d jsonb := '{}'::jsonb; k text; val jsonb; n int := 0; ci date; co date; nights int := 1; units int := 1; total bigint := 0; pct int := 0; due bigint := 0; at_ timestamptz := p_at; dur int; bk svc_bookings;
begin
  if not exists (select 1 from public_profiles p join tenants t on t.id = p.tenant_id where p.tenant_id = p_id and p.listed and t.is_active and t.sub_status <> 'expired') then raise exception 'unavailable'; end if;
  if length(nm) < 2 or length(nm) > 80 then raise exception 'bad_name'; end if;
  if length(ph) < 8 or length(ph) > 16 then raise exception 'bad_phone'; end if;
  if (select count(*) from svc_bookings where tenant_id = p_id and status = 'requested' and request_phone = ph and created_at > now() - interval '1 day') >= 3 then raise exception 'too_many'; end if;
  if (select count(*) from svc_bookings where tenant_id = p_id and status = 'requested' and created_at > now() - interval '1 hour') >= 40 then raise exception 'busy'; end if;
  -- تنظيف التفاصيل: مفاتيح إنجليزي قصيرة بس، قيم نصية/رقمية قصيرة، حد أقصى 14 خانة
  if jsonb_typeof(coalesce(p_details, '{}'::jsonb)) = 'object' then
    for k, val in select key, value from jsonb_each(p_details) loop
      exit when n >= 14;
      if k ~ '^[a-z_]{1,24}$' and jsonb_typeof(val) in ('string','number','boolean') then n := n + 1; d := d || jsonb_build_object(k, left(regexp_replace(val #>> '{}', '[[:cntrl:]]', ' ', 'g'), 160)); end if;
    end loop;
  end if;
  begin
    if coalesce(d->>'checkin','') <> '' then ci := (d->>'checkin')::date; end if;
    if coalesce(d->>'checkout','') <> '' then co := (d->>'checkout')::date; end if;
  exception when others then raise exception 'bad_time'; end;
  if ci is not null then
    if co is null or co <= ci or co - ci > 60 or ci < current_date - 1 or ci > current_date + 365 then raise exception 'bad_time'; end if;
    nights := co - ci; at_ := ((ci + time '14:00') at time zone 'Africa/Cairo');
  else
    if at_ is null or at_ < now() - interval '1 hour' or at_ > now() + interval '1 year' then raise exception 'bad_time'; end if;
  end if;
  if coalesce(d->>'rooms','') ~ '^[0-9]{1,2}$' then units := greatest(1, least(20, (d->>'rooms')::int)); end if;
  if coalesce(d->>'qty','') ~ '^[0-9]{1,2}$' then units := greatest(1, least(20, (d->>'qty')::int)); end if;
  select * into s from svc_services where id = p_service and tenant_id = p_id and is_active;
  if s.id is not null then total := coalesce(s.price, 0) * nights * units; end if;
  select case when p.store->>'deposit_pct' ~ '^[0-9]{1,3}$' then least(100, (p.store->>'deposit_pct')::int) else 0 end into pct from public_profiles p where p.tenant_id = p_id;
  due := round(total * coalesce(pct, 0) / 100.0);
  dur := case when ci is not null then nights * 1440 else coalesce(s.duration_min, 30) end;
  select id into c from svc_clients where tenant_id = p_id and phone = ph limit 1;
  if c is null then insert into svc_clients(tenant_id, name, phone, notes) values (p_id, nm, ph, 'من الدليل العام') returning id into c; end if;
  insert into svc_bookings(tenant_id, client_id, service_id, title, starts_at, duration_min, price, status, notes, request_phone, details, amount_due, pay_status)
  values (p_id, c, s.id, coalesce(s.name, 'طلب حجز'), at_, dur, total, 'requested', left(nullif(btrim(coalesce(p_note,'')), ''), 300), ph, d, due, case when due > 0 then 'unpaid' else 'none' end)
  returning * into bk;
  return jsonb_build_object('track', bk.track, 'total', total, 'amount_due', due, 'nights', nights, 'units', units, 'deposit_pct', coalesce(pct, 0));
end $$;

-- حالة الحجز للزائر برقم التتبع (32 حرف عشوائي): للتأكيد بعد الرجوع من بوابة الدفع
create or replace function pub_booking_status(p_track text) returns jsonb language sql stable security definer set search_path=public as $$
  select to_jsonb(x) from (select b.title, b.status, b.pay_status, b.price as total, b.amount_due, b.starts_at, b.duration_min, b.details, t.name as shop
    from svc_bookings b join tenants t on t.id = b.tenant_id where p_track ~ '^[a-f0-9]{32}$' and b.track = p_track) x $$;
grant execute on function pub_request_booking2(uuid,uuid,text,text,timestamptz,text,jsonb), pub_booking_status(text) to anon, authenticated;

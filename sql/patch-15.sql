-- patch-15: الدفع المسبق المباشر للتاجر (Kashier / Paymob / تحويل بإيصال). مفاتيح التاجر ما بتتقرا إلا من السيرفر (Edge Functions) أو من المالك نفسه.
create table if not exists store_payment_settings (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null unique references tenants(id) on delete cascade,
  is_prepaid_enabled boolean not null default false,
  active_gateway text not null default 'manual_transfer' check (active_gateway in ('paymob','kashier','manual_transfer','both')),
  paymob_api_key text, paymob_integration_id text, paymob_iframe_id text, paymob_hmac_secret text,
  kashier_merchant_id text, kashier_api_key text, kashier_mode text not null default 'live' check (kashier_mode in ('test','live')),
  instapay_address text, mobile_wallet_number text,
  updated_at timestamptz not null default now()
);
alter table store_payment_settings enable row level security;
drop policy if exists p_sps_s on store_payment_settings; drop policy if exists p_sps_i on store_payment_settings; drop policy if exists p_sps_u on store_payment_settings;
create policy p_sps_s on store_payment_settings for select to authenticated using (tenant_id = cx_my_tenant() and cx_my_role() = 'cfo');
create policy p_sps_i on store_payment_settings for insert to authenticated with check (tenant_id = cx_my_tenant() and cx_my_role() = 'cfo');
create policy p_sps_u on store_payment_settings for update to authenticated using (tenant_id = cx_my_tenant() and cx_my_role() = 'cfo') with check (tenant_id = cx_my_tenant() and cx_my_role() = 'cfo');
revoke all on store_payment_settings from anon;

create or replace function get_store_public_payment_methods(p_store_id uuid) returns jsonb language sql stable security definer set search_path=public as $$
  select coalesce((select jsonb_build_object('is_prepaid_enabled', s.is_prepaid_enabled, 'active_gateway', s.active_gateway,
      'paymob', s.is_prepaid_enabled and s.active_gateway in ('paymob','both') and coalesce(s.paymob_api_key,'') <> '' and coalesce(s.paymob_integration_id,'') <> '' and coalesce(s.paymob_iframe_id,'') <> '' and coalesce(s.paymob_hmac_secret,'') <> '',
      'kashier', s.is_prepaid_enabled and s.active_gateway in ('kashier','both') and coalesce(s.kashier_merchant_id,'') <> '' and coalesce(s.kashier_api_key,'') <> '',
      'instapay_address', s.instapay_address, 'mobile_wallet_number', s.mobile_wallet_number)
    from store_payment_settings s join tenants t on t.id = s.tenant_id where s.tenant_id = p_store_id and t.is_active and t.sub_status <> 'expired'),
    jsonb_build_object('is_prepaid_enabled', false)) $$;

alter table rest_orders add column if not exists payment_status text not null default 'unpaid' check (payment_status in ('unpaid','pending_verification','paid','failed'));
alter table rest_orders add column if not exists payment_method text, add column if not exists receipt_image_url text, add column if not exists pay_ref text;

-- المشتري: تسجيل إيصال التحويل على طلبه (بيتحقق منه المطعم)
create or replace function rs_set_payment(p_track text, p_method text, p_receipt_url text default null) returns jsonb language plpgsql security definer set search_path=public as $$
declare o rest_orders;
begin
  select * into o from rest_orders where track_token = p_track; if not found then raise exception 'not_found'; end if;
  if o.payment_status = 'paid' then raise exception 'already_paid'; end if;
  if p_method = 'manual_transfer' then
    if p_receipt_url is null or p_receipt_url !~ '^https://[^/]+/storage/v1/object/public/receipts/' then raise exception 'bad_receipt'; end if;
    update rest_orders set payment_method = 'manual_transfer', receipt_image_url = p_receipt_url, payment_status = 'pending_verification', updated_at = now() where id = o.id;
  else raise exception 'bad_method'; end if;
  return jsonb_build_object('ok', true);
end $$;
create or replace function rs_pay_status(p_track text) returns jsonb language sql stable security definer set search_path=public as $$
  select jsonb_build_object('payment_status', payment_status, 'payment_method', payment_method) from rest_orders where track_token = p_track $$;
-- المطعم: يأكد أو يرفض الإيصال
create or replace function rs_verify_payment(p_order uuid, p_ok boolean) returns void language plpgsql security definer set search_path=public as $$
declare o rest_orders;
begin
  select * into o from rest_orders where id = p_order and tenant_id = cx_my_tenant(); if not found then raise exception 'not_found'; end if;
  if cx_my_role() not in ('cfo','branch_manager','cashier') then raise exception 'forbidden'; end if;
  if o.payment_method <> 'manual_transfer' or o.payment_status <> 'pending_verification' then raise exception 'bad_state'; end if;
  update rest_orders set payment_status = case when p_ok then 'paid' else 'failed' end, updated_at = now() where id = o.id;
end $$;
revoke all on function rs_set_payment(text,text,text), rs_pay_status(text), rs_verify_payment(uuid,boolean), get_store_public_payment_methods(uuid) from public;
grant execute on function rs_set_payment(text,text,text), rs_pay_status(text), get_store_public_payment_methods(uuid) to anon, authenticated;
grant execute on function rs_verify_payment(uuid,boolean) to authenticated;

-- مخزن صور الإيصالات: رفع فقط (صور، حد 5MB). أسماء الملفات عشوائية مش مخمّنة.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('receipts', 'receipts', true, 5242880, array['image/jpeg','image/png','image/webp']) on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists receipts_insert on storage.objects;
create policy receipts_insert on storage.objects for insert to anon, authenticated with check (bucket_id = 'receipts');

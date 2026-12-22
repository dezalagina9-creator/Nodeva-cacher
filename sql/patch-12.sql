-- patch-12: أي حد يدخل بجوجل لأول مرة (ومعاه مفيش دعوة) بياخد شركة جديدة تجربة 15 يوم، ويختار نشاطه. بعد التجربة بيتوقف لحد ما السوبر أدمن يفعّله.
create or replace function nv_claim_profile() returns jsonb language plpgsql security definer set search_path=public as $$
declare uid uuid := auth.uid(); em text := lower(coalesce(auth.jwt()->>'email','')); inv invites; p profiles; t tenants; b uuid; v_code text;
begin
  if uid is null or em = '' then raise exception 'no_session'; end if;
  select * into p from profiles where user_id = uid;
  if found then update profiles set email = em where user_id = uid and email is distinct from em; return jsonb_build_object('status','ok'); end if;
  select * into p from profiles where lower(email) = em and user_id <> uid;
  if found then update profiles set user_id = uid where user_id = p.user_id; return jsonb_build_object('status','ok'); end if;
  select * into inv from invites where email = em and claimed_at is null;
  if found then
    insert into profiles (user_id, tenant_id, full_name, role, branch_ids, username, screens, email)
      values (uid, inv.tenant_id, coalesce(nullif(inv.full_name,''), split_part(em,'@',1)), inv.role, inv.branch_ids, regexp_replace(split_part(em,'@',1),'[^a-z0-9._-]','','g') || '-' || substr(uid::text,1,4), inv.screens, em);
    update invites set claimed_at = now() where email = em;
    return jsonb_build_object('status','ok');
  end if;
  v_code := 'u' || substr(md5(uid::text), 1, 9);
  insert into tenants (name, code, business_type, has_branches, activities, planned_branches, sub_status, trial_ends_at, owner_email)
    values (split_part(em,'@',1), v_code, 'retail', false, '{}', 1, 'trial', now() + interval '15 days', em) returning * into t;
  insert into branches (tenant_id, name) values (t.id, 'الفرع') returning id into b;
  insert into warehouses (tenant_id, branch_id, name, kind) values (t.id, b, 'مخزن الفرع', 'branch'), (t.id, b, 'هالك الفرع', 'damaged');
  insert into profiles (user_id, tenant_id, full_name, role, branch_ids, username, email)
    values (uid, t.id, split_part(em,'@',1), 'cfo', '{}', regexp_replace(split_part(em,'@',1),'[^a-z0-9._-]','','g') || '-' || substr(uid::text,1,4), em);
  return jsonb_build_object('status','ok','new',true);
end $$;

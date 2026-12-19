-- Nodeva Cashier — تحديث 1: إدارة المستخدمين من السوبر أدمن + ترحيل البيع في خطوة واحدة + تقارير
-- شغّله بعد schema.sql. آمن للتكرار.

drop policy if exists p_prof_w on profiles;
create policy p_prof_w on profiles for all to authenticated using (cx_is_super()) with check (cx_is_super());

create or replace function cx_post_sale(p jsonb) returns text
language plpgsql security invoker set search_path = public as $$
declare v_id uuid := (p->>'id')::uuid; it jsonb; pay jsonb; mv jsonb; v_tenant uuid := cx_my_tenant();
begin
  if exists (select 1 from invoices where id = v_id) then return 'duplicate'; end if;
  insert into invoices(id,tenant_id,branch_id,shift_id,invoice_no,is_return,ref_invoice_id,subtotal,discount,tax,total,change_given,created_by,created_at)
  values (v_id, v_tenant, (p->>'branch_id')::uuid, nullif(p->>'shift_id','')::uuid, p->>'invoice_no', coalesce((p->>'is_return')::boolean,false),
          nullif(p->>'ref_invoice_id','')::uuid, (p->>'subtotal')::bigint, (p->>'discount')::bigint, (p->>'tax')::bigint, (p->>'total')::bigint,
          coalesce((p->>'change_given')::bigint,0), auth.uid(), coalesce((p->>'created_at')::timestamptz, now()));
  for it in select * from jsonb_array_elements(p->'items') loop
    insert into invoice_items(id,tenant_id,invoice_id,product_id,batch_id,name,qty,unit_price,discount,tax,cost)
    values ((it->>'id')::uuid, v_tenant, v_id, (it->>'product_id')::uuid, nullif(it->>'batch_id','')::uuid, it->>'name', (it->>'qty')::numeric,
            (it->>'unit_price')::bigint, (it->>'discount')::bigint, (it->>'tax')::bigint, nullif(it->>'cost','')::bigint);
  end loop;
  for pay in select * from jsonb_array_elements(p->'payments') loop
    insert into payments(id,tenant_id,invoice_id,method,amount,ref) values ((pay->>'id')::uuid, v_tenant, v_id, pay->>'method', (pay->>'amount')::bigint, nullif(pay->>'ref',''));
  end loop;
  for mv in select * from jsonb_array_elements(p->'movements') loop
    insert into stock_movements(id,tenant_id,warehouse_id,product_id,batch_id,qty,kind,ref_id,created_by)
    values ((mv->>'id')::uuid, v_tenant, (mv->>'warehouse_id')::uuid, (mv->>'product_id')::uuid, nullif(mv->>'batch_id','')::uuid, (mv->>'qty')::numeric, mv->>'kind', v_id, auth.uid());
  end loop;
  return 'ok';
end $$;

create or replace function cx_stock_report() returns table(warehouse_id uuid, warehouse_name text, product_id uuid, product_name text, qty numeric)
language sql stable security invoker set search_path = public as $$
  select w.id, w.name, p.id, p.name, s.qty from warehouse_stock s join warehouses w on w.id = s.warehouse_id join products p on p.id = s.product_id order by w.name, p.name $$;
create or replace function cx_returns_report(p_from timestamptz, p_to timestamptz) returns table(branch_id uuid, branch_name text, returns_count bigint, returns_total bigint)
language sql stable security invoker set search_path = public as $$
  select b.id, b.name, count(i.id), coalesce(sum(i.total),0)::bigint from branches b left join invoices i on i.branch_id = b.id and i.is_return and i.created_at >= p_from and i.created_at < p_to group by 1,2 order by 2 $$;
create or replace function cx_shifts_report(p_from timestamptz, p_to timestamptz) returns table(branch_name text, cashier_id uuid, opened_at timestamptz, closed_at timestamptz, expected_cash bigint, counted_cash bigint, variance bigint)
language sql stable security invoker set search_path = public as $$
  select b.name, s.cashier_id, s.opened_at, s.closed_at, s.expected_cash, s.counted_cash, s.variance from shifts s join branches b on b.id = s.branch_id where s.opened_at >= p_from and s.opened_at < p_to order by s.opened_at desc $$;
grant execute on function cx_post_sale(jsonb), cx_stock_report(), cx_returns_report(timestamptz,timestamptz), cx_shifts_report(timestamptz,timestamptz), cx_sales_report(timestamptz,timestamptz), cx_damage_report(timestamptz,timestamptz) to authenticated;

-- أول سوبر أدمن: بعد ما تعمل حساب (من Supabase → Authentication → Add user)، شغّل ده بإيميلك:
-- insert into profiles(user_id, role, full_name) select id, 'super_admin', 'المالك' from auth.users where email = 'ضع-إيميلك-هنا' on conflict (user_id) do update set role = 'super_admin', tenant_id = null;

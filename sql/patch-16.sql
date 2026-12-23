-- patch-16: البيع الآجل من الكاشير بيتسجّل تلقائي في دفتر الديون + حد ائتمان للعميل
alter table customers add column if not exists credit_limit bigint not null default 0 check (credit_limit >= 0);

create or replace function cx_post_sale(p jsonb) returns text
language plpgsql security invoker set search_path = public as $$
declare v_id uuid := (p->>'id')::uuid; it jsonb; pay jsonb; mv jsonb; v_tenant uuid := cx_my_tenant();
begin
  if not cx_has_screen('pos') then raise exception 'لا توجد صلاحية شاشة الكاشير'; end if;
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
  -- البيع الآجل: كل دفعة method=credit لازم ref = رقم العميل، وبتتسجّل في دفتر الديون (المرتجع بيقلّل الدين)
  for pay in select * from jsonb_array_elements(p->'payments') loop
    if pay->>'method' = 'credit' then
      if nullif(pay->>'ref','') is null or not exists (select 1 from customers c where c.id = (pay->>'ref')::uuid and c.tenant_id = v_tenant) then raise exception 'البيع الآجل لازم يتحدد له عميل'; end if;
      insert into party_ledger(tenant_id, party_kind, party_id, kind, delta, note)
      values (v_tenant, 'customer', (pay->>'ref')::uuid, case when coalesce((p->>'is_return')::boolean,false) then 'payment' else 'credit' end,
              case when coalesce((p->>'is_return')::boolean,false) then -(pay->>'amount')::bigint else (pay->>'amount')::bigint end, 'فاتورة ' || (p->>'invoice_no'));
    end if;
  end loop;
  for mv in select * from jsonb_array_elements(p->'movements') loop
    insert into stock_movements(id,tenant_id,warehouse_id,product_id,batch_id,qty,kind,ref_id,created_by)
    values ((mv->>'id')::uuid, v_tenant, (mv->>'warehouse_id')::uuid, (mv->>'product_id')::uuid, nullif(mv->>'batch_id','')::uuid, (mv->>'qty')::numeric, mv->>'kind', v_id, auth.uid());
  end loop;
  return 'ok';
end $$;
grant execute on function cx_post_sale(jsonb) to authenticated;

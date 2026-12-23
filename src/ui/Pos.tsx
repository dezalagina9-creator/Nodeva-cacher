import { useEffect, useMemo, useRef, useState } from 'react';
import { addProduct, totals, checkCredit, withCustomer, creditOf, applyPromos, settle, fmt, toMinor, isValid, initScan, acceptScan, setQty, buildSale, shiftReport, type Cart, type Product, type Payment, type Method } from '../core';
import { addOutbox, deviceId, nextSeq, getShift, setShift, localProducts, refreshProducts, localCustomers, saveLocalCustomers, refreshCustomers, type LocalCust, syncNow, pendingCount } from './store';
import { put, all } from './db';
import { useWedge } from './useWedge';
import CameraScanner from './CameraScanner';
import { printReceipt, type ReceiptData } from './receipt';
import { loadHw } from './hw';
import type { Ctx } from './session';

const METHODS: [Method, string][] = [['cash', 'نقدي'], ['card', 'كارت'], ['wallet', 'محفظة'], ['credit', 'آجل']];
export default function Pos({ ctx }: { ctx: Ctx }) {
  const branchId = ctx.profile.branch_ids?.[0] || ctx.branches[0]?.id || '';
  const [products, setProducts] = useState<Product[]>([]); const [cart, setCart] = useState<Cart>({ lines: [] });
  const [code, setCode] = useState(''); const [msg, setMsg] = useState(''); const [pending, setPending] = useState(0);
  const [pays, setPays] = useState<Payment[]>([]); const [method, setMethod] = useState<Method>('cash'); const [amt, setAmt] = useState('');
  const [isReturn, setIsReturn] = useState(false); const [shift, setShiftState] = useState<{ id: string; seq: number; opening: number; branchId: string } | null>(null);
  const [opening, setOpening] = useState(''); const [counted, setCounted] = useState(''); const [closing, setClosing] = useState(false);
  const scan = useRef(initScan()); const inp = useRef<HTMLInputElement>(null);
  const [held, setHeld] = useState<Cart[]>([]); const [cam, setCam] = useState(false);
  const [custs, setCusts] = useState<LocalCust[]>([]); const [custId, setCustId] = useState(''); const [custQ, setCustQ] = useState(''); const [newC, setNewC] = useState<{ name: string; phone: string } | null>(null);
  const cust = custs.find((c) => c.id === custId) || null; const canOverride = ['cfo', 'branch_manager'].includes(ctx.profile.role as string);
  const pend = (): Payment[] => (amt ? [{ method, amount: toMinor(amt) }] : []);
  const addCust = async () => {
    if (!newC || !newC.name.trim()) return; const c = { id: crypto.randomUUID(), tenant_id: ctx.profile.tenant_id, name: newC.name.trim(), phone: newC.phone.trim() || null };
    await addOutbox({ id: 'cust-' + c.id, table: 'customer', op: 'upsert', createdAt: Date.now(), payload: c });
    const l = [...custs, { id: c.id, name: c.name, phone: c.phone, limit: 0, balance: 0 }]; await saveLocalCustomers(l); setCusts(l); setCustId(c.id); setNewC(null); setCustQ(''); setPending(await pendingCount());
  };

  const reload = async () => { setProducts(await localProducts()); setPending(await pendingCount()); setShiftState(await getShift()); };
  useEffect(() => { reload(); localCustomers().then(setCusts); if (navigator.onLine) refreshCustomers().then(() => localCustomers().then(setCusts)).catch(() => {}); if (navigator.onLine) refreshProducts().then(reload).catch(() => setMsg('تعذّر تحديث المنتجات، شغّال بآخر نسخة محفوظة')); }, []);
  const byCode = useMemo(() => { const m = new Map<string, Product>(); products.forEach((p) => p.barcodes.forEach((b) => m.set(b, p))); return m; }, [products]);
  const priced = useMemo(() => applyPromos(cart, []), [cart]);
  const t = totals(priced); const paid = pays.reduce((s, p) => s + p.amount, 0); const st = settle(t.total, [...pays, ...pend()]);

  const onScan = (raw: string) => {
    if (!shift) { setMsg('افتح الوردية الأول'); return; }
    const r = acceptScan(scan.current, raw, Date.now(), { debounceMs: 800, multiItemRapid: true }); if (!r.ok) return; scan.current = r.next;
    const p = byCode.get(raw.trim()); if (!p) { setMsg((isValid(raw) ? 'باركود غير مسجّل: ' : 'باركود غير صالح: ') + raw); return; }
    setMsg(''); setCart((c) => addProduct(c, p));
  };
  useWedge(onScan, !!shift && !closing);
  const openShift = async () => {
    if (!branchId) { setMsg('مفيش فرع متربط بحسابك'); return; }
    const id = crypto.randomUUID(); const seq = (await all<any>('kv')).filter((x) => String(x.k).startsWith('seq:')).length + 1;
    const o = toMinor(opening || 0); await setShift({ id, seq, opening: o, branchId });
    await addOutbox({ id: 'so-' + id, table: 'shift_open', op: 'upsert', createdAt: Date.now(), payload: { id, tenant_id: ctx.profile.tenant_id, branch_id: branchId, cashier_id: ctx.profile.user_id, device_id: await deviceId(), opening_cash: o } });
    setOpening(''); await reload();
  };
  const addPay = () => { const a = toMinor(amt || 0); if (a <= 0) return; if (method === 'credit' && !cust) { setMsg('اختار العميل الأول للبيع الآجل'); return; } setPays([...pays, method === 'credit' ? { method, amount: a, ref: custId } : { method, amount: a }]); setAmt(''); };
  const complete = async () => {
    try {
      if (!ctx.warehouseId) throw new Error('مفيش مخزن متربط بالفرع');
      const all2 = withCustomer([...pays, ...pend()], custId);
      const cc = checkCredit(all2, cust ? { id: cust.id, balance: cust.balance, limit: cust.limit } : null, { isReturn, canOverride }); if (!cc.ok) throw new Error(cc.error);
      const id = crypto.randomUUID(); const seq = await nextSeq(shift!.id);
      const sale = buildSale(priced, all2, { id, branchId, warehouseId: ctx.warehouseId, shiftId: shift!.id, device: await deviceId(), shiftSeq: shift!.seq, seq, uuid: () => crypto.randomUUID(), costs: Object.fromEntries(products.filter((p) => p.cost != null).map((p) => [p.id, p.cost!])) }, 0, { isReturn });
      await addOutbox({ id: 'sale-' + id, table: 'sale', op: 'insert', createdAt: Date.now(), payload: sale });
      await put('kv', { k: 'inv:' + id, v: { total: sale.total, payments: all2, change: sale.change_given, isReturn, shift: shift!.id } });
      const hw = loadHw(); const rc: ReceiptData = { store: hw.storeName, branch: ctx.branches.find((b) => b.id === branchId)?.name || '', invoiceNo: sale.invoice_no, at: new Date().toLocaleString('ar-EG'), cashier: ctx.profile.full_name || '', lines: priced.lines, totals: t, payments: all2, change: sale.change_given, isReturn, footer: hw.footer, currency: ctx.currency };
      await put('kv', { k: 'rcpt:' + id, v: { ...rc, shift: shift!.id } });
      if (hw.autoPrint) printReceipt(rc).catch((e) => setMsg('تعذّرت الطباعة: ' + e.message));
      const cr = creditOf(all2); if (cr && cust) { const l = custs.map((c) => (c.id === cust.id ? { ...c, balance: c.balance + (isReturn ? -cr : cr) } : c)); await saveLocalCustomers(l); setCusts(l); }
      setMsg(`تمت العملية ${sale.invoice_no}. الباقي ${fmt(sale.change_given)}${cr ? ` — آجل ${fmt(cr)} على ${cust?.name}` : ''}`); setCustId(''); setCustQ(''); setCart({ lines: [] }); setPays([]); setAmt(''); inp.current?.focus(); setPending(await pendingCount());
      if (navigator.onLine) syncNow().then(async () => setPending(await pendingCount()));
    } catch (e: any) { setMsg(e.message); }
  };
  const doSync = async () => { const r = await syncNow(); setPending(r.left); setMsg(r.error ? 'فشلت المزامنة: ' + r.error : 'تمت المزامنة'); };
  const closeShift = async () => {
    const invs = (await all<any>('kv')).filter((x) => String(x.k).startsWith('inv:') && x.v.shift === shift!.id).map((x) => ({ total: x.v.total, payments: x.v.payments, change: x.v.change, isReturn: x.v.isReturn }));
    const rep = shiftReport(shift!.opening, invs, 0, 0, toMinor(counted || 0));
    await addOutbox({ id: 'sc-' + shift!.id, table: 'shift_close', op: 'upsert', createdAt: Date.now() + 1, payload: { id: shift!.id, closed_at: new Date().toISOString(), counted_cash: rep.counted, expected_cash: rep.expectedCash, variance: rep.variance } });
    await setShift(null); setClosing(false); setCounted(''); setMsg(`اتقفلت الوردية. المبيعات ${fmt(rep.sales)} — المتوقع ${fmt(rep.expectedCash)} — الفرق ${fmt(rep.variance || 0)} (${rep.status === 'balanced' ? 'مظبوط' : rep.status === 'short' ? 'عجز' : 'زيادة'})`); await reload(); if (navigator.onLine) doSync();
  };

  if (!shift) return (<div className="card"><h3>فتح وردية</h3><p>العهدة الافتتاحية في الدرج:</p><input inputMode="decimal" value={opening} onChange={(e) => setOpening(e.target.value)} placeholder="0" /><button className="pay" onClick={openShift}>فتح الوردية</button>{msg && <div className="msg">{msg}</div>}</div>);
  return (<div className="pos">
    <div className="bar"><span>معلّق للمزامنة: {pending}</span><span>{ctx.offline || !navigator.onLine ? '⚫ أوفلاين' : '🟢 أونلاين'}</span><button onClick={doSync}>مزامنة</button><button onClick={() => setCam(!cam)}>كاميرا</button><button onClick={() => setClosing(true)}>قفل الوردية</button></div>
    {cam && <CameraScanner onCode={onScan} onClose={() => setCam(false)} />}
    {closing && <div className="card"><h3>قفل الوردية</h3><p>عدّ النقدي اللي في الدرج:</p><input inputMode="decimal" value={counted} onChange={(e) => setCounted(e.target.value)} /><button className="pay" onClick={closeShift}>تأكيد القفل</button><button onClick={() => setClosing(false)}>رجوع</button></div>}
    <input ref={inp} autoFocus className="scan" placeholder="امسح الباركود أو اكتبه واضغط Enter" value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { onScan(code); setCode(''); } }} />
    <div className="row"><label><input type="checkbox" checked={isReturn} onChange={(e) => setIsReturn(e.target.checked)} /> وضع المرتجع</label>
      <button onClick={() => { if (cart.lines.length) { setHeld([...held, cart]); setCart({ lines: [] }); } else if (held.length) { setCart(held[held.length - 1]); setHeld(held.slice(0, -1)); } }}>{cart.lines.length ? 'تعليق الفاتورة' : `استرجاع معلّقة (${held.length})`}</button></div>
    {msg && <div className="msg">{msg}</div>}
    <table><thead><tr><th>الصنف</th><th>الكمية</th><th>الإجمالي</th></tr></thead><tbody>{priced.lines.map((l, i) => (<tr key={i}><td>{l.name}</td><td><button onClick={() => setCart(setQty(cart, i, l.qty - 1))}>−</button> {l.qty} <button onClick={() => setCart(setQty(cart, i, l.qty + 1))}>+</button></td><td>{fmt(Math.round(l.unitPrice * l.qty) - l.discount, ctx.currency)}</td></tr>))}</tbody></table>
    <div className="card"><div className="total">{isReturn ? 'مرتجع ' : ''}{fmt(t.total, ctx.currency)}</div><small>شامل ضريبة {fmt(t.tax, ctx.currency)}</small>
      <div className="row">{METHODS.map(([m, n]) => <button key={m} className={method === m ? 'on' : ''} onClick={() => setMethod(m)}>{n}</button>)}<input inputMode="decimal" value={amt} onChange={(e) => setAmt(e.target.value)} placeholder="المبلغ" /><button onClick={addPay}>إضافة دفعة</button></div>
      {method === 'credit' && <div className="card" style={{ background: 'var(--soft)' }}>
        {cust ? <div className="row"><b>{cust.name}</b><small>الدين الحالي {fmt(cust.balance)}{cust.limit > 0 ? ` من ${fmt(cust.limit)}` : ' (من غير حد)'}</small><button type="button" onClick={() => setCustId('')}>تغيير</button></div> : <>
          <input placeholder="ابحث عن العميل بالاسم أو التليفون" value={custQ} onChange={(e) => setCustQ(e.target.value)} />
          {custs.filter((c) => !custQ.trim() || c.name.includes(custQ.trim()) || (c.phone || '').includes(custQ.trim())).slice(0, 6).map((c) => <button key={c.id} type="button" className="plc" onClick={() => setCustId(c.id)}><span className="tx"><b>{c.name}</b><small>{c.phone || ''}</small></span><span className="bd"><em>{fmt(c.balance)}</em></span></button>)}
          {newC ? <div className="row"><input placeholder="اسم العميل" value={newC.name} onChange={(e) => setNewC({ ...newC, name: e.target.value })} /><input inputMode="tel" placeholder="تليفون" value={newC.phone} onChange={(e) => setNewC({ ...newC, phone: e.target.value })} /><button type="button" className="pay" onClick={addCust}>حفظ العميل</button><button type="button" onClick={() => setNewC(null)}>إلغاء</button></div> : <button type="button" onClick={() => setNewC({ name: custQ, phone: '' })}>+ عميل جديد</button>}</>}
      </div>}
      {pays.map((p, i) => <div key={i}>{METHODS.find((m) => m[0] === p.method)![1]}: {fmt(p.amount)} <button onClick={() => setPays(pays.filter((_, j) => j !== i))}>×</button></div>)}
      <div>المدفوع: {fmt(paid + toMinor(amt || 0))} {st.change > 0 && <b>— الباقي {fmt(st.change)}</b>}</div>
      <button className="pay" disabled={!priced.lines.length} onClick={complete}>إتمام</button></div>
  </div>);
}

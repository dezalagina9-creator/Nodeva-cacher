import { StrictMode, useMemo, useState, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { addProduct, totals, applyPromos, settle, fmt, toMinor, isValid, initScan, acceptScan, setQty, enqueue, flush, type Cart, type Product, type Payment, type OutboxItem } from '../core';
import { put, all, del } from './db';
import './style.css';

const DEMO: Product[] = [
  { id: 'p1', sku: 'MILK1', name: 'لبن كامل الدسم 1ل', price: 4500, taxRate: 14, unit: 'قطعة', barcodes: ['6221031000014'], active: true },
  { id: 'p2', sku: 'BRD1', name: 'عيش توست', price: 3000, taxRate: 0, unit: 'قطعة', barcodes: ['6221031000021'], active: true },
  { id: 'p3', sku: 'PAN1', name: 'بنادول 500', price: 2250, taxRate: 14, unit: 'علبة', barcodes: ['6221031000038'], active: true },
];
const uuid = () => crypto.randomUUID();

function App() {
  const [products] = useState<Product[]>(DEMO);
  const [cart, setCart] = useState<Cart>({ lines: [] });
  const [code, setCode] = useState(''); const [msg, setMsg] = useState('');
  const [cash, setCash] = useState(''); const [pending, setPending] = useState(0);
  const scan = useRef(initScan()); const input = useRef<HTMLInputElement>(null);
  const byCode = useMemo(() => { const m = new Map<string, Product>(); products.forEach((p) => p.barcodes.forEach((b) => m.set(b, p))); return m; }, [products]);
  const priced = useMemo(() => applyPromos(cart, []), [cart]);
  const t = totals(priced);
  useEffect(() => { all<OutboxItem>('outbox').then((o) => setPending(o.length)); }, []);

  const onScan = (raw: string) => {
    const r = acceptScan(scan.current, raw, Date.now(), { debounceMs: 800, multiItemRapid: true });
    if (!r.ok) return; scan.current = r.next;
    const p = byCode.get(raw.trim());
    if (!p) { setMsg(isValid(raw) ? 'باركود غير مسجّل: ' + raw : 'باركود غير صالح'); return; }   // هنا السير يقف
    setMsg(''); setCart((c) => addProduct(c, p));
  };
  const pay = async () => {
    const pays: Payment[] = [{ method: 'cash', amount: toMinor(cash || 0) }];
    const r = settle(t.total, pays); if (!r.ok) { setMsg(r.error || 'خطأ'); return; }
    const id = uuid(); const item = { id, table: 'invoices', op: 'insert' as const, createdAt: Date.now(), payload: { id, ...t, lines: priced.lines, payments: pays, change: r.change } };
    await put('outbox', item); setPending((n) => n + 1); setCart({ lines: [] }); setCash(''); setMsg(`تم البيع. الباقي ${fmt(r.change)}`); input.current?.focus();
  };
  const sync = async () => { const q = await all<OutboxItem>('outbox'); const res = await flush(q, async () => { throw new Error('اربط مشروع Supabase أولاً'); }); setMsg(res.failed || 'تمت المزامنة'); setPending(res.rest.length); };

  return (<div className="pos">
    <header><b>نو ديفا كاشير</b><span>فواتير معلّقة للمزامنة: {pending}</span><button onClick={sync}>مزامنة</button></header>
    <input ref={input} autoFocus className="scan" placeholder="امسح الباركود أو اكتبه واضغط Enter" value={code}
      onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { onScan(code); setCode(''); } }} />
    {msg && <div className="msg">{msg}</div>}
    <table><thead><tr><th>الصنف</th><th>الكمية</th><th>السعر</th><th>الإجمالي</th></tr></thead><tbody>
      {priced.lines.map((l, i) => (<tr key={i}><td>{l.name}</td><td><button onClick={() => setCart(setQty(cart, i, l.qty - 1))}>−</button> {l.qty} <button onClick={() => setCart(setQty(cart, i, l.qty + 1))}>+</button></td><td>{fmt(l.unitPrice)}</td><td>{fmt(Math.round(l.unitPrice * l.qty) - l.discount)}</td></tr>))}
    </tbody></table>
    <footer><div>الضريبة: {fmt(t.tax)}</div><div className="total">الإجمالي: {fmt(t.total)}</div>
      <input inputMode="decimal" placeholder="المدفوع نقدي" value={cash} onChange={(e) => setCash(e.target.value)} /><button className="pay" disabled={!priced.lines.length} onClick={pay}>دفع</button></footer>
  </div>);
}
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);

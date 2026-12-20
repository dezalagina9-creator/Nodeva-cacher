import { useEffect, useState } from 'react';
import { db } from './cloud';
import { fmt, can } from '../core';
import type { Ctx } from './session';
type Row = Record<string, any>;
const day = (d: Date) => d.toISOString().slice(0, 10);
export default function Reports({ ctx, allowed }: { ctx: Ctx; allowed: string[] }) {
  const isAll = can(ctx.profile.role, 'reports_all') && ctx.hasBranches;
  const [from, setFrom] = useState(day(new Date(Date.now() - 6 * 864e5))); const [to, setTo] = useState(day(new Date()));
  const [tab, setTab] = useState<'sales' | 'damage' | 'destroy' | 'stock' | 'returns' | 'shifts'>('sales'); const [rows, setRows] = useState<Row[]>([]); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const range = { p_from: from + 'T00:00:00', p_to: day(new Date(new Date(to).getTime() + 864e5)) + 'T00:00:00' };
  const names: Record<string, [string, Record<string, any>?]> = { sales: ['cx_sales_report', range], damage: ['cx_damage_report', range], destroy: ['cx_destroy_report', range], stock: ['cx_stock_report'], returns: ['cx_returns_report', range], shifts: ['cx_shifts_report', range] };
  const load = async () => { setBusy(true); setErr(''); const [fn, args] = names[tab]; const { data, error } = await db().rpc(fn, args || {}); if (error) setErr(error.message); setRows(data || []); setBusy(false); };
  useEffect(() => { load(); }, [tab, from, to]);
  const money = (v: any) => fmt(Number(v || 0), ctx.currency);
  const sum = (k: string) => rows.reduce((s, r) => s + Number(r[k] || 0), 0);
  const csv = () => { if (!rows.length) return; const h = Object.keys(rows[0]); const body = [h.join(','), ...rows.map((r) => h.map((k) => JSON.stringify(r[k] ?? '')).join(','))].join('\n'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + body], { type: 'text/csv' })); a.download = `${tab}-${from}-${to}.csv`; a.click(); };
  return (<div className="pos"><h3>{isAll ? 'لوحة المدير المالي العام — كل الفروع' : 'تقارير الفرع'}</h3>
    <div className="row">{([['sales', 'المبيعات', 'rep_sales'], ['returns', 'المرتجعات', 'rep_returns'], ['damage', 'الهالك', 'rep_damage'], ['destroy', 'الإعدام', 'rep_damage'], ['stock', 'المخزون', 'rep_stock'], ['shifts', 'الورديات', 'rep_shifts']] as const).filter((t) => allowed.includes(t[2])).map(([k, n]) => [k, n] as const).map(([k, n]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{n}</button>)}</div>
    {tab !== 'stock' && <div className="row"><label>من <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label><label>إلى <input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label></div>}
    {err && <div className="msg">{err}</div>}{busy && <div>جاري التحميل…</div>}
    {tab === 'sales' && <><div className="card total">المبيعات {money(sum('sales'))} — المرتجعات {money(sum('returns'))}</div><table><thead><tr><th>الفرع</th><th>الفواتير</th><th>المبيعات</th><th>المرتجع</th><th>الخصم</th><th>الضريبة</th></tr></thead><tbody>{rows.map((r) => <tr key={r.branch_id}><td>{r.branch_name}</td><td>{r.invoices}</td><td>{money(r.sales)}</td><td>{money(r.returns)}</td><td>{money(r.discount)}</td><td>{money(r.tax)}</td></tr>)}</tbody></table></>}
    {tab === 'returns' && <table><thead><tr><th>الفرع</th><th>العدد</th><th>الإجمالي</th></tr></thead><tbody>{rows.map((r) => <tr key={r.branch_id}><td>{r.branch_name}</td><td>{r.returns_count}</td><td>{money(r.returns_total)}</td></tr>)}</tbody></table>}
    {tab === 'damage' && <table><thead><tr><th>المخزن</th><th>الصنف</th><th>الكمية</th></tr></thead><tbody>{rows.map((r, i) => <tr key={i}><td>{r.warehouse_name}</td><td>{r.product_name}</td><td>{r.qty}</td></tr>)}</tbody></table>}
    {tab === 'destroy' && <table><thead><tr><th>المخزن</th><th>الصنف</th><th>الكمية المعدومة</th></tr></thead><tbody>{rows.map((r, i) => <tr key={i}><td>{r.warehouse_name}</td><td>{r.product_name}</td><td>{r.qty}</td></tr>)}</tbody></table>}
    {tab === 'stock' && <table><thead><tr><th>المخزن</th><th>الصنف</th><th>الرصيد</th></tr></thead><tbody>{rows.map((r, i) => <tr key={i}><td>{r.warehouse_name}</td><td>{r.product_name}</td><td>{r.qty}</td></tr>)}</tbody></table>}
    {tab === 'shifts' && <table><thead><tr><th>الفرع</th><th>فتح</th><th>متوقع</th><th>معدود</th><th>الفرق</th></tr></thead><tbody>{rows.map((r, i) => <tr key={i}><td>{r.branch_name}</td><td>{new Date(r.opened_at).toLocaleString('ar-EG')}</td><td>{r.expected_cash == null ? '—' : money(r.expected_cash)}</td><td>{r.counted_cash == null ? '—' : money(r.counted_cash)}</td><td>{r.variance == null ? '—' : money(r.variance)}</td></tr>)}</tbody></table>}
    {!busy && !rows.length && !err && <div>مفيش بيانات في الفترة دي.</div>}
    <button onClick={csv}>تصدير Excel (CSV)</button></div>);
}

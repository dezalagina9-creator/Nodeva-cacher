import { useEffect, useMemo, useState } from 'react';
import { fmt } from '../core';
import { db } from './cloud';
import { useT } from './i18n';
import type { Ctx } from './session';

type Inv = { branch_id: string; total: number; is_return: boolean; created_at: string };
const DAYS: [number, string][] = [[1, 'النهارده'], [7, 'آخر 7 أيام'], [30, 'آخر 30 يوم']];
const startOf = (d: number) => { const x = new Date(); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - (d - 1)); return x; };

/** لوحة المؤشرات: مبيعات ومشتريات ونواقص، لفرع واحد أو كل الفروع */
export default function Dashboard({ ctx }: { ctx: Ctx }) {
  const t = useT(); const multi = ctx.branches.length > 1; const [days, setDays] = useState(7); const [br, setBr] = useState('');
  const [inv, setInv] = useState<Inv[]>([]); const [pur, setPur] = useState<{ total: number; warehouse_id: string }[]>([]); const [whBr, setWhBr] = useState<Record<string, string>>({}); const [low, setLow] = useState(0); const [busy, setBusy] = useState(true);
  useEffect(() => { (async () => { setBusy(true); const from = startOf(days).toISOString();
    const [a, b, w, l] = await Promise.all([db().from('invoices').select('branch_id,total,is_return,created_at').gte('created_at', from).limit(20000),
      db().from('purchase_orders').select('total,warehouse_id').eq('status', 'received').gte('received_at', from).limit(5000), db().from('warehouses').select('id,branch_id'), db().rpc('nv_low_stock')]);
    setInv((a.data as Inv[]) || []); setPur((b.data as any[]) || []); setWhBr(Object.fromEntries((w.data || []).map((x: any) => [x.id, x.branch_id || '']))); setLow(Array.isArray(l.data) ? l.data.length : 0); setBusy(false); })(); }, [days]);
  const f = useMemo(() => {
    const iv = inv.filter((x) => !br || x.branch_id === br); const sales = iv.filter((x) => !x.is_return).reduce((s, x) => s + Number(x.total), 0); const ret = iv.filter((x) => x.is_return).reduce((s, x) => s + Number(x.total), 0);
    const purch = pur.filter((x) => !br || whBr[x.warehouse_id] === br).reduce((s, x) => s + Number(x.total), 0);
    const byDay = new Map<string, number>(); iv.filter((x) => !x.is_return).forEach((x) => { const k = x.created_at.slice(0, 10); byDay.set(k, (byDay.get(k) || 0) + Number(x.total)); });
    const per = ctx.branches.map((b) => ({ name: b.name, sales: inv.filter((x) => x.branch_id === b.id && !x.is_return).reduce((s, x) => s + Number(x.total), 0), n: inv.filter((x) => x.branch_id === b.id && !x.is_return).length }));
    return { sales, ret, purch, count: iv.filter((x) => !x.is_return).length, byDay: [...byDay.entries()].sort(), per };
  }, [inv, pur, br, whBr]);
  const max = Math.max(1, ...f.byDay.map((d) => d[1]));
  const tile = (label: string, val: string, warn = false) => <div className="card" style={{ flex: '1 1 150px', minWidth: 0 }}><small>{label}</small><div style={{ fontSize: 22, fontWeight: 700, color: warn ? '#b3261e' : undefined }}>{val}</div></div>;
  return (<div className="pos"><h3>{t('لوحة المؤشرات')}</h3>
    <div className="row">{DAYS.map(([d, n]) => <button key={d} className={days === d ? 'on' : ''} onClick={() => setDays(d)}>{t(n)}</button>)}
      {multi && <select value={br} onChange={(e) => setBr(e.target.value)}><option value="">{t('كل الفروع')}</option>{ctx.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>}</div>
    {busy ? <div>{t('جاري التحميل…')}</div> : <>
      <div className="row" style={{ alignItems: 'stretch' }}>{tile(t('المبيعات'), fmt(f.sales, ctx.currency))}{tile(t('عدد الفواتير'), String(f.count))}{tile(t('المرتجعات'), fmt(f.ret, ctx.currency))}{tile(t('المشتريات'), fmt(f.purch, ctx.currency))}{tile(t('نواقص'), String(low), low > 0)}</div>
      <div className="card"><b>{t('المبيعات يوم بيوم')}</b>{f.byDay.length === 0 ? <div><small>{t('لا توجد مبيعات في الفترة.')}</small></div> : <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 120, marginTop: 8 }}>{f.byDay.map(([d, v]) => <div key={d} title={`${d}: ${fmt(v, ctx.currency)}`} style={{ flex: 1, minWidth: 6, height: `${Math.max(4, (v / max) * 100)}%`, background: 'var(--brand, #124f5f)', borderRadius: '4px 4px 0 0' }} />)}</div>}</div>
      {multi && !br && <div className="card"><b>{t('مقارنة الفروع')}</b><table><thead><tr><th>{t('الفرع')}</th><th>{t('الفواتير')}</th><th>{t('المبيعات')}</th></tr></thead><tbody>{[...f.per].sort((a, b) => b.sales - a.sales).map((r) => <tr key={r.name}><td>{r.name}</td><td>{r.n}</td><td>{fmt(r.sales, ctx.currency)}</td></tr>)}</tbody></table></div>}</>}
  </div>);
}

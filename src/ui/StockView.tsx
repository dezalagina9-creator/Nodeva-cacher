import { useEffect, useMemo, useState } from 'react';
import { db } from './cloud';
import { useT } from './i18n';
import { downloadCsv } from './report';
import type { Ctx } from './session';
interface Wh { id: string; name: string; kind: string; branch_id: string | null }
interface Pr { id: string; name: string; unit: string; sku: string; reorder_level: number }
interface Row { product_id: string; qty: number }
/** أرصدة المخزون لكل مخزن: بحث، النواقص، مكان الصنف (رف/خانة)، وإجراءات فورية: نقل لهالك أو إعدام (الرصيد بيتحدّث في نفس اللحظة). */
export default function StockView({ ctx }: { ctx: Ctx }) {
  const t = useT(); const canAct = ['cfo', 'branch_manager', 'storekeeper'].includes(ctx.profile.role as string);
  const [whs, setWhs] = useState<Wh[]>([]); const [wh, setWh] = useState(''); const [prods, setProds] = useState<Record<string, Pr>>({}); const [rows, setRows] = useState<Row[]>([]); const [locs, setLocs] = useState<Record<string, string>>({});
  const [q, setQ] = useState(''); const [low, setLow] = useState(false); const [err, setErr] = useState(''); const [act, setAct] = useState<{ id: string; kind: 'damage' | 'destroy' } | null>(null); const [aq, setAq] = useState(''); const [ar, setAr] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => { (async () => {
    const w = ((await db().from('warehouses').select('id,name,kind,branch_id').order('name')).data as Wh[]) || []; setWhs(w); const first = w.find((x) => x.id === ctx.warehouseId) || w.find((x) => x.kind !== 'damaged') || w[0]; if (first) setWh(first.id);
    const p = ((await db().from('products').select('id,name,unit,sku,reorder_level').limit(10000)).data as any[]) || []; setProds(Object.fromEntries(p.map((x) => [x.id, { ...x, reorder_level: Number(x.reorder_level || 0) }])));
  })(); }, []);
  const load = async () => { if (!wh) return; setErr(''); const a = await db().from('warehouse_stock').select('product_id,qty').eq('warehouse_id', wh).limit(5000); if (a.error) setErr(a.error.message); setRows(((a.data as any[]) || []).map((r) => ({ product_id: r.product_id, qty: Number(r.qty) })));
    const b = await db().from('product_locations').select('product_id,warehouse_locations(code)').eq('warehouse_id', wh).limit(5000); setLocs(Object.fromEntries(((b.data as any[]) || []).map((r) => [r.product_id, r.warehouse_locations?.code || '']))); };
  useEffect(() => { load(); }, [wh]);
  const list = useMemo(() => rows.map((r) => ({ ...r, p: prods[r.product_id] })).filter((r) => r.p && (!q || r.p.name.includes(q) || r.p.sku.includes(q) || (locs[r.product_id] || '').includes(q)) && (!low || (r.p.reorder_level > 0 && r.qty <= r.p.reorder_level))).sort((a, b) => a.p.name.localeCompare(b.p.name, 'ar')), [rows, prods, q, low, locs]);
  const cur = whs.find((w) => w.id === wh);
  const run = async () => {
    if (!act || !cur) return; const n = Number(aq); if (!(n > 0)) return setErr(t('اكتب كمية صحيحة')); const row = rows.find((r) => r.product_id === act.id); if (!row || n > row.qty) return setErr(t('الكمية أكبر من الرصيد'));
    const dmg = whs.find((w) => w.kind === 'damaged' && (w.branch_id === cur.branch_id || !cur.branch_id)) || whs.find((w) => w.kind === 'damaged'); if (act.kind === 'damage' && !dmg) return setErr(t('مفيش مخزن هالك. ضيف مخزن من نوع «هالك» من شاشة المخازن.'));
    setBusy(true); const base = { tenant_id: ctx.profile.tenant_id, product_id: act.id, kind: act.kind, created_by: ctx.profile.user_id, reason: ar.trim() || (act.kind === 'damage' ? 'نقل لهالك' : 'إعدام') };
    const mv = [{ ...base, id: crypto.randomUUID(), warehouse_id: wh, qty: -n }, ...(act.kind === 'damage' ? [{ ...base, id: crypto.randomUUID(), warehouse_id: dmg!.id, qty: n }] : [])];
    const { error } = await db().from('stock_movements').insert(mv); setBusy(false); if (error) return setErr(error.message); setAct(null); setAq(''); setAr(''); load();
  };
  const csv = () => downloadCsv('stock.csv', [[t('الصنف'), t('الكود'), t('الرصيد'), t('حد الطلب'), t('المكان')], ...list.map((r) => [r.p.name, r.p.sku, r.qty, r.p.reorder_level || '', locs[r.product_id] || ''])]);
  return (<div className="pos"><h3>{t('أرصدة المخزون')}</h3>{err && <div className="msg" onClick={() => setErr('')}>{err}</div>}
    <div className="row"><select value={wh} onChange={(e) => setWh(e.target.value)}>{whs.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select><input placeholder={t('بحث بالاسم أو الكود أو المكان')} value={q} onChange={(e) => setQ(e.target.value)} /><label><input type="checkbox" checked={low} onChange={(e) => setLow(e.target.checked)} /> {t('النواقص فقط')}</label><button type="button" onClick={csv}>{t('تصدير Excel')}</button></div>
    <table><thead><tr><th>{t('الصنف')}</th><th>{t('الرصيد')}</th><th>{t('المكان')}</th>{canAct && <th />}</tr></thead><tbody>{list.map((r) => { const short = r.p.reorder_level > 0 && r.qty <= r.p.reorder_level; return (<tr key={r.product_id} style={short ? { background: 'var(--warn)' } : undefined}><td>{r.p.name}<br /><small>{r.p.sku}</small></td><td><b>{r.qty}</b> <small>{r.p.unit}</small>{short && <em className="ok" style={{ color: 'var(--bad)' }}> {t('ناقص')}</em>}</td><td>{locs[r.product_id] || '—'}</td>
      {canAct && <td>{act?.id === r.product_id ? <span className="row"><input style={{ width: 70 }} inputMode="decimal" placeholder={t('الكمية')} value={aq} onChange={(e) => setAq(e.target.value)} /><input placeholder={t('السبب')} value={ar} onChange={(e) => setAr(e.target.value)} /><button className="pay" disabled={busy} onClick={run}>{act.kind === 'damage' ? t('نقل لهالك') : t('إعدام')}</button><button type="button" onClick={() => setAct(null)}>×</button></span> : <span className="row"><button type="button" disabled={r.qty <= 0} onClick={() => { setAct({ id: r.product_id, kind: 'damage' }); setAq(''); }}>{t('هالك')}</button><button type="button" disabled={r.qty <= 0} onClick={() => { setAct({ id: r.product_id, kind: 'destroy' }); setAq(''); }}>{t('إعدام')}</button></span>}</td>}</tr>); })}</tbody></table>
    {!list.length && <small>{t('مفيش أصناف تطابق البحث.')}</small>}</div>);
}

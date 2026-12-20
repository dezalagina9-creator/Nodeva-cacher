import { useEffect, useMemo, useRef, useState } from 'react';
import { addCount, setCountQty, computeVariance, buildStocktakeMoves, type CountLine, type CountMode, type Product } from '../core';
import { db } from './cloud';
import { localProducts, refreshProducts } from './store';
import { useWedge } from './useWedge';
import CameraScanner from './CameraScanner';
import type { Ctx } from './session';
const MODES: [CountMode, string][] = [['count', 'جرد (سليم)'], ['damage', 'هالك (ينتقل لمخزن الهالك)'], ['destroy', 'إعدام (يخرج نهائياً)']];
export default function Stocktake({ ctx }: { ctx: Ctx }) {
  const [products, setProducts] = useState<Product[]>([]); const [system, setSystem] = useState<Record<string, number> | null>(null); const [lines, setLines] = useState<CountLine[]>([]);
  const [mode, setMode] = useState<CountMode>('count'); const [qty, setQty] = useState('1'); const [full, setFull] = useState(true); const [code, setCode] = useState(''); const [msg, setMsg] = useState(''); const [unknown, setUnknown] = useState<string[]>([]);
  const [review, setReview] = useState(false); const [cam, setCam] = useState(false); const [dmWh, setDmWh] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const wh = ctx.warehouseId || '';
  useEffect(() => { (async () => { setProducts(await localProducts()); if (navigator.onLine) { await refreshProducts().catch(() => {}); setProducts(await localProducts()); }
    if (!wh) return; const { data, error } = await db().rpc('cx_warehouse_stock', { p_wh: wh }); if (error) setMsg('تعذّر تحميل أرصدة السيستم: ' + error.message); else setSystem(Object.fromEntries((data || []).map((r: any) => [r.product_id, Number(r.qty)])));
    const b = ctx.profile.branch_ids?.[0] || ctx.branches[0]?.id; const { data: w } = await db().from('warehouses').select('id').eq('branch_id', b).eq('kind', 'damaged').limit(1); setDmWh(w?.[0]?.id || null); })(); }, []);
  const byCode = useMemo(() => { const m = new Map<string, Product>(); products.forEach((p) => p.barcodes.forEach((b) => m.set(b, p))); return m; }, [products]);
  const name = (id: string) => products.find((p) => p.id === id)?.name || id.slice(0, 8);
  const scan = (raw: string) => { const p = byCode.get(raw.trim()); if (!p) { setUnknown((u) => (u.includes(raw) ? u : [...u, raw])); setMsg('باركود غير معروف: ' + raw); return; } const n = Math.max(1, Number(qty) || 1); setLines((l) => addCount(l, p.id, n, mode)); setMsg(`${p.name} +${n} (${MODES.find((m) => m[0] === mode)![1]})`); };
  useWedge(scan, !review);
  const v = useMemo(() => (system ? computeVariance(system, lines, full) : []), [system, lines, full]);
  const post = async () => {
    if (!system || !wh) return; if (!dmWh && lines.some((l) => l.mode === 'damage')) { setMsg('مفيش مخزن هالك للفرع. أضفه من السوبر أدمن.'); return; }
    setBusy(true); try {
      const moves = buildStocktakeMoves(v, wh, dmWh || wh, () => crypto.randomUUID()); const id = crypto.randomUUID();
      const payload = { id, warehouse_id: wh, full_count: full, note: unknown.length ? 'باركودات غير معروفة: ' + unknown.join(',') : '', lines: v.map((r) => ({ product_id: r.productId, system: r.system, counted: r.counted, damaged: r.damaged, destroyed: r.destroyed, diff: r.diff })), movements: moves.map((m) => ({ id: m.id, warehouse_id: m.warehouseId, product_id: m.productId, qty: m.qty, kind: m.kind, reason: m.reason })) };
      const { error } = await db().rpc('cx_post_stocktake', { p: payload }); if (error) throw error; setMsg('تم اعتماد الجرد وتسوية المخزون.'); setLines([]); setUnknown([]); setReview(false);
      const { data } = await db().rpc('cx_warehouse_stock', { p_wh: wh }); setSystem(Object.fromEntries((data || []).map((r: any) => [r.product_id, Number(r.qty)])));
    } catch (e: any) { setMsg('فشل الاعتماد: ' + (e.message || e)); } setBusy(false);
  };
  const short = v.filter((r) => r.status === 'short'), over = v.filter((r) => r.status === 'over');
  if (!wh) return <div className="card">مفيش مخزن متربط بحسابك. اربط المستخدم بفرع.</div>;
  return (<div className="pos"><h3>الجرد والهالك</h3>{msg && <div className="msg" onClick={() => setMsg('')}>{msg}</div>}{!system && <div>جاري تحميل أرصدة السيستم… (محتاج إنترنت)</div>}
    {!review ? <>
      <div className="card"><div className="row">{MODES.map(([k, n]) => <button key={k} className={mode === k ? 'on' : ''} onClick={() => setMode(k)}>{n}</button>)}</div>
        <div className="row"><label>العدد لكل مسحة <input inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} style={{ width: 80 }} /></label><label><input type="checkbox" checked={full} onChange={(e) => setFull(e.target.checked)} /> جرد كامل (اللي مش اتعدّ يتحسب ناقص)</label></div>
        <input className="scan" placeholder="امسح الباركود أو اكتبه واضغط Enter" value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { scan(code); setCode(''); } }} />
        <button onClick={() => setCam(!cam)}>{cam ? 'إغلاق الكاميرا' : 'مسح بالكاميرا'}</button>{cam && <CameraScanner onCode={scan} onClose={() => setCam(false)} />}</div>
      <table><thead><tr><th>الصنف</th><th>الاتجاه</th><th>العدد</th></tr></thead><tbody>{lines.map((l) => <tr key={l.productId + l.mode}><td>{name(l.productId)}</td><td>{MODES.find((m) => m[0] === l.mode)![1]}</td><td><input style={{ width: 70 }} inputMode="numeric" value={l.qty} onChange={(e) => setLines(setCountQty(lines, l.productId, l.mode, Number(e.target.value) || 0))} /></td></tr>)}</tbody></table>
      {unknown.length > 0 && <div className="card">باركودات غير معروفة: {unknown.join(' ، ')}</div>}
      <button className="pay" disabled={!system || !lines.length} onClick={() => setReview(true)}>مراجعة الفروقات</button></>
    : <>
      <div className="card"><b>العجز (ناقص عن السيستم): {short.length} صنف — الزيادة: {over.length} صنف</b></div>
      <table><thead><tr><th>الصنف</th><th>السيستم</th><th>سليم</th><th>هالك</th><th>إعدام</th><th>الفرق</th></tr></thead><tbody>{[...v].sort((a, b) => a.diff - b.diff).map((r) => <tr key={r.productId} style={{ color: r.status === 'short' ? '#ff6b6b' : r.status === 'over' ? '#ffd166' : undefined }}><td>{name(r.productId)}</td><td>{r.system}</td><td>{r.counted}</td><td>{r.damaged}</td><td>{r.destroyed}</td><td>{r.diff > 0 ? '+' : ''}{r.diff}</td></tr>)}</tbody></table>
      <div className="row"><button onClick={() => setReview(false)}>رجوع للعدّ</button><button className="pay" disabled={busy} onClick={post}>اعتماد الجرد وتسوية المخزون</button></div>
      <small>الاعتماد بيسوّي الفرق على رصيد الفرع، وينقل الهالك لمخزن الهالك، ويُخرج المعدوم. لا يمكن التراجع (بيتسجّل في سجل الحركات).</small></>}
  </div>);
}

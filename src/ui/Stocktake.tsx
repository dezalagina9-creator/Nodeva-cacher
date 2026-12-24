import { useEffect, useMemo, useState } from 'react';
import { addCount, setCountQty, computeVariance, buildStocktakeMoves, type CountLine, type CountMode, type Product } from '../core';
import { db } from './cloud';
import { localProducts, refreshProducts } from './store';
import { useWedge } from './useWedge';
import CameraScanner from './CameraScanner';
import { useT, useLang } from './i18n';
import { downloadCsv, printTable } from './report';
import type { Ctx } from './session';

const MODES: [CountMode, string][] = [['count', 'جرد (سليم)'], ['damage', 'هالك (ينتقل لمخزن الهالك)'], ['destroy', 'إعدام (يخرج نهائياً)']];
type Wh = { id: string; name: string; kind: string; branch_id: string | null };
const dkey = (wh: string) => 'nv_count_' + wh;

export default function Stocktake({ ctx }: { ctx: Ctx }) {
  const t = useT(); const lang = useLang();
  const [products, setProducts] = useState<Product[]>([]); const [system, setSystem] = useState<Record<string, number> | null>(null);
  const [whs, setWhs] = useState<Wh[]>([]); const [wh, setWh] = useState(ctx.warehouseId || '');
  const [lines, setLines] = useState<CountLine[]>([]); const [mode, setMode] = useState<CountMode>('count'); const [qty, setQty] = useState('1');
  const [full, setFull] = useState(true); const [code, setCode] = useState(''); const [msg, setMsg] = useState(''); const [unknown, setUnknown] = useState<string[]>([]);
  const [review, setReview] = useState(false); const [cam, setCam] = useState(false); const [dmWh, setDmWh] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const [locs, setLocs] = useState<Record<string, string>>({}); const [hist, setHist] = useState<any[]>([]); const [showHist, setShowHist] = useState(false);

  useEffect(() => { (async () => { setProducts(await localProducts()); if (navigator.onLine) { await refreshProducts().catch(() => {}); setProducts(await localProducts()); }
    const { data } = await db().from('warehouses').select('id,name,kind,branch_id').order('name'); const list = ((data || []) as Wh[]).filter((w) => w.kind !== 'damaged' && w.kind !== 'transit'); setWhs(list);
    if (!wh && list[0]) setWh(list[0].id); })(); }, []);

  // تحميل رصيد السيستم + المسودة + أماكن الأرفف عند تغيير المخزن
  const loadSystem = async (w: string) => { const { data, error } = await db().rpc('cx_warehouse_stock', { p_wh: w }); if (error) { setMsg(t('تعذّر تحميل أرصدة السيستم: ') + error.message); return; } setSystem(Object.fromEntries((data || []).map((r: any) => [r.product_id, Number(r.qty)]))); };
  useEffect(() => { if (!wh) return; setSystem(null); setReview(false);
    try { const d = JSON.parse(localStorage.getItem(dkey(wh)) || 'null'); setLines(d?.lines || []); setUnknown(d?.unknown || []); setFull(d?.full ?? true); } catch { setLines([]); setUnknown([]); }
    loadSystem(wh);
    (async () => { const { data } = await db().from('product_locations').select('product_id,warehouse_locations(code)').eq('warehouse_id', wh); setLocs(Object.fromEntries((data || []).map((r: any) => [r.product_id, r.warehouse_locations?.code || '']))); })();
    const b = whs.find((x) => x.id === wh)?.branch_id; if (b) db().from('warehouses').select('id').eq('branch_id', b).eq('kind', 'damaged').limit(1).then(({ data }) => setDmWh(data?.[0]?.id || null)); else setDmWh(null);
  }, [wh, whs.length]);
  useEffect(() => { if (!wh) return; try { if (lines.length || unknown.length) localStorage.setItem(dkey(wh), JSON.stringify({ lines, unknown, full })); else localStorage.removeItem(dkey(wh)); } catch { /* ignore */ } }, [lines, unknown, full, wh]);

  const byCode = useMemo(() => { const m = new Map<string, Product>(); products.forEach((p) => p.barcodes.forEach((b) => m.set(b, p))); return m; }, [products]);
  const name = (id: string) => products.find((p) => p.id === id)?.name || id.slice(0, 8);
  const modeName = (m: CountMode) => t(MODES.find((x) => x[0] === m)![1]);
  const scan = (raw: string) => { const p = byCode.get(raw.trim()); if (!p) { setUnknown((u) => (u.includes(raw) ? u : [...u, raw])); setMsg(t('باركود غير معروف: ') + raw); return; } const n = Math.max(1, Number(qty) || 1); setLines((l) => addCount(l, p.id, n, mode)); setMsg(`${p.name} +${n} (${modeName(mode)})`); };
  useWedge(scan, !review);
  const v = useMemo(() => (system ? computeVariance(system, lines, full) : []), [system, lines, full]);
  const diffs = useMemo(() => v.filter((r) => r.status !== 'ok').sort((a, b) => a.diff - b.diff), [v]);
  const short = diffs.filter((r) => r.status === 'short'), over = diffs.filter((r) => r.status === 'over');
  const whName = whs.find((w) => w.id === wh)?.name || '';

  const rowsOut = () => diffs.map((r) => [name(r.productId), locs[r.productId] || '', r.system, r.physical, r.diff > 0 ? '+' + r.diff : r.diff, r.diff < 0 ? t('ناقص') : t('زيادة')] as (string | number)[]);
  const head = () => [t('الصنف'), t('المكان'), t('السيستم'), t('الفعلي'), t('الفرق'), t('الحالة')];

  const post = async () => {
    if (!system || !wh) return; if (!dmWh && lines.some((l) => l.mode === 'damage')) { setMsg(t('مفيش مخزن هالك للفرع. أضفه من السوبر أدمن.')); return; }
    setBusy(true); try {
      const moves = buildStocktakeMoves(v, wh, dmWh || wh, () => crypto.randomUUID()); const id = crypto.randomUUID();
      const payload = { id, warehouse_id: wh, full_count: full, note: unknown.length ? 'باركودات غير معروفة: ' + unknown.join(',') : '', lines: v.map((r) => ({ product_id: r.productId, system: r.system, counted: r.counted, damaged: r.damaged, destroyed: r.destroyed, diff: r.diff })), movements: moves.map((m) => ({ id: m.id, warehouse_id: m.warehouseId, product_id: m.productId, qty: m.qty, kind: m.kind, reason: m.reason })) };
      const { error } = await db().rpc('cx_post_stocktake', { p: payload }); if (error) throw error; setMsg(t('تم اعتماد الجرد وتسوية المخزون.')); setLines([]); setUnknown([]); setReview(false); await loadSystem(wh);
    } catch (e: any) { setMsg(t('فشل الاعتماد: ') + (e.message || e)); } setBusy(false);
  };
  const loadHist = async () => { setShowHist(!showHist); if (showHist) return; const { data } = await db().from('stocktakes').select('id,created_at,full_count,stocktake_lines(diff)').eq('warehouse_id', wh).order('created_at', { ascending: false }).limit(15); setHist(data || []); };
  const reset = () => { if (!lines.length || window.confirm(t('مسح العدّ الحالي والبدء من جديد؟'))) { setLines([]); setUnknown([]); } };

  if (!wh && !whs.length) return <div className="card">{t('مفيش مخزن متربط بحسابك. اربط المستخدم بفرع.')}</div>;
  return (<div className="pos"><h3>{t('الجرد والهالك')}</h3>{msg && <div className="msg" onClick={() => setMsg('')}>{msg}</div>}
    <div className="card row"><label>{t('المخزن')} <select value={wh} onChange={(e) => setWh(e.target.value)}>{whs.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></label>
      <button onClick={loadHist}>{t('سجل الجرد السابق')}</button></div>
    {showHist && <div className="card">{hist.length === 0 ? t('لا يوجد جرد سابق.') : <table><thead><tr><th>{t('التاريخ')}</th><th>{t('النوع')}</th><th>{t('أصناف بها فرق')}</th></tr></thead><tbody>{hist.map((h) => <tr key={h.id}><td>{new Date(h.created_at).toLocaleString(lang === 'en' ? 'en-GB' : 'ar-EG')}</td><td>{h.full_count ? t('كامل') : t('جزئي')}</td><td>{(h.stocktake_lines || []).filter((l: any) => Number(l.diff) !== 0).length}</td></tr>)}</tbody></table>}</div>}
    {!system && <div>{t('جاري تحميل أرصدة السيستم… (محتاج إنترنت)')}</div>}
    {!review ? <>
      <div className="card"><div className="row">{MODES.map(([k]) => <button key={k} className={mode === k ? 'on' : ''} onClick={() => setMode(k)}>{modeName(k)}</button>)}</div>
        <div className="row"><label>{t('العدد لكل مسحة')} <input inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} style={{ width: 80 }} /></label><label><input type="checkbox" checked={full} onChange={(e) => setFull(e.target.checked)} /> {t('جرد كامل (اللي مش اتعدّ يتحسب ناقص)')}</label></div>
        <input className="scan" placeholder={t('امسح الباركود أو اكتبه واضغط Enter')} value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { scan(code); setCode(''); } }} />
        <button onClick={() => setCam(!cam)}>{cam ? t('إغلاق الكاميرا') : t('مسح بالكاميرا')}</button>{cam && <CameraScanner onCode={scan} onClose={() => setCam(false)} />}</div>
      <table><thead><tr><th>{t('الصنف')}</th><th>{t('المكان')}</th><th>{t('الاتجاه')}</th><th>{t('العدد')}</th></tr></thead><tbody>{lines.map((l) => <tr key={l.productId + l.mode}><td>{name(l.productId)}</td><td>{locs[l.productId] || ''}</td><td>{modeName(l.mode)}</td><td><input style={{ width: 70 }} inputMode="numeric" value={l.qty} onChange={(e) => setLines(setCountQty(lines, l.productId, l.mode, Number(e.target.value) || 0))} /></td></tr>)}</tbody></table>
      {unknown.length > 0 && <div className="card">{t('باركودات غير معروفة: ')}{unknown.join(' ، ')}</div>}
      <div className="row"><button className="pay" disabled={!system || !lines.length} onClick={() => setReview(true)}>{t('مقارنة مع السيستم')}</button><button disabled={!lines.length} onClick={reset}>{t('مسح العدّ')}</button></div>
      {lines.length > 0 && <small>{t('العدّ محفوظ على الجهاز لحد ما تعتمده.')}</small>}</>
    : <>
      <div className="card"><b>{t('العجز (ناقص عن السيستم)')}: {short.length} — {t('الزيادة')}: {over.length} — {t('مطابق')}: {v.length - diffs.length}</b></div>
      {diffs.length === 0 ? <div className="card">{t('مفيش أي فروقات. الجرد مطابق للسيستم.')}</div>
        : <table><thead><tr>{head().slice(0, 5).map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>{diffs.map((r) => <tr key={r.productId} style={{ color: r.status === 'short' ? '#b3261e' : '#8a5a00' }}><td>{name(r.productId)}</td><td>{locs[r.productId] || ''}</td><td>{r.system}</td><td>{r.physical}</td><td>{r.diff > 0 ? '+' : ''}{r.diff}</td></tr>)}</tbody></table>}
      <small>{t('«الفعلي» = السليم + الهالك + المعدوم. الهالك والمعدوم اللي اتسجّلوا قبل كده خرجوا من الرصيد فعلاً فمش بيظهروا كعجز.')}</small>
      <div className="row"><button onClick={() => printTable(`${t('تقرير فروقات الجرد')} - ${whName}`, head(), rowsOut(), lang === 'en' ? 'ltr' : 'rtl')}>{t('طباعة')}</button><button onClick={() => downloadCsv('stocktake-diff.csv', [head(), ...rowsOut()])}>CSV</button></div>
      <div className="row"><button onClick={() => setReview(false)}>{t('رجوع للعدّ')}</button><button className="pay" disabled={busy} onClick={post}>{t('اعتماد الجرد وتسوية المخزون')}</button></div>
      <small>{t('الاعتماد بيسوّي الفرق على رصيد المخزن، وينقل الهالك لمخزن الهالك، ويُخرج المعدوم. لا يمكن التراجع (بيتسجّل في سجل الحركات).')}</small></>}
  </div>);
}

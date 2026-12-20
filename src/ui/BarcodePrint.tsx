import { useEffect, useMemo, useState } from 'react';
import { zpl, tspl, toMinor, fmt, isValid } from '../core';
import { db } from './cloud';
import { loadHw, dev, printHtml, downloadBytes } from './hw';
import BarcodeSvg from './BarcodeSvg';
import type { Ctx } from './session';
interface Item { id?: string; sku: string; name: string; price: number; barcode: string }
export default function BarcodePrint({ ctx }: { ctx: Ctx }) {
  const hw = loadHw(); const [q, setQ] = useState(''); const [found, setFound] = useState<Item[]>([]); const [sel, setSel] = useState<Item | null>(null); const [copies, setCopies] = useState('1'); const [msg, setMsg] = useState('');
  const [mode, setMode] = useState<'existing' | 'new'>('existing'); const [nn, setNn] = useState(''); const [np, setNp] = useState(''); const [saveIt, setSaveIt] = useState(true);
  useEffect(() => {
    const t = setTimeout(async () => { if (q.trim().length < 1) return setFound([]);
      const s = q.trim().replace(/[%,()]/g, ''); const { data } = await db().from('products').select('id,sku,name,price,product_barcodes(barcode)').or(`sku.ilike.%${s}%,name.ilike.%${s}%`).limit(20);
      setFound((data || []).map((p: any) => ({ id: p.id, sku: p.sku, name: p.name, price: Number(p.price), barcode: p.product_barcodes?.[0]?.barcode || p.sku }))); }, 250); return () => clearTimeout(t);
  }, [q]);
  const n = Math.max(1, Math.min(500, Number(copies) || 1));
  const newCode = async () => { const { data, error } = await db().rpc('cx_next_barcode'); if (error) { setMsg(error.message); return; } const price = toMinor(np || 0); if (!nn.trim()) { setMsg('اكتب اسم الصنف'); return; }
    let item: Item = { sku: data, name: nn.trim(), price, barcode: data };
    if (saveIt) { const tenant = ctx.profile.tenant_id; const { data: p, error: e2 } = await db().from('products').insert({ tenant_id: tenant, sku: data, name: item.name, price }).select().single(); if (e2) { setMsg(e2.message); return; } await db().from('product_barcodes').insert({ tenant_id: tenant, product_id: p.id, barcode: data }); item = { ...item, id: p.id }; }
    setSel(item); setMsg(saveIt ? 'اتسجّل الصنف بكود جديد' : 'كود جديد (مش متسجّل كصنف)'); };
  const spec = { widthMm: hw.labelW, heightMm: hw.labelH };
  const raw = () => { if (!sel) return ''; const one = hw.labelLang === 'ZPL' ? zpl(spec, { name: sel.name, price: sel.price, barcode: sel.barcode }, n) : tspl(spec, { name: sel.name, price: sel.price, barcode: sel.barcode }, n); return one; };
  const printDirect = async () => { try { if (!sel) return; if (!dev.label) return setMsg('وصّل طابعة الملصقات من شاشة الأجهزة، أو استخدم «طباعة من المتصفح»'); await dev.label.send(new TextEncoder().encode(raw())); setMsg(`اتبعت ${n} ملصق للطابعة`); } catch (e: any) { setMsg(e.message); } };
  const printBrowser = () => { if (!sel) return; const el = document.getElementById('lbl')!.innerHTML; const page = Array.from({ length: n }, () => `<div style="width:${hw.labelW}mm;height:${hw.labelH}mm;overflow:hidden;page-break-after:always;text-align:center;font-size:10px">${el}</div>`).join(''); printHtml(page, `size:${hw.labelW}mm ${hw.labelH}mm;margin:0`); };
  const valid = useMemo(() => (sel ? isValid(sel.barcode) : true), [sel]);
  return (<div className="pos"><h3>طباعة الباركود</h3>{msg && <div className="msg" onClick={() => setMsg('')}>{msg}</div>}
    <div className="row"><button className={mode === 'existing' ? 'on' : ''} onClick={() => setMode('existing')}>صنف موجود</button><button className={mode === 'new' ? 'on' : ''} onClick={() => setMode('new')}>منتج جديد</button></div>
    {mode === 'existing' ? <div className="card"><input placeholder="اكتب كود الصنف أو الاسم" value={q} onChange={(e) => setQ(e.target.value)} />{found.map((f) => <button key={f.sku} onClick={() => { setSel(f); setFound([]); }}>{f.sku} — {f.name} — {fmt(f.price, ctx.currency)}</button>)}</div>
      : <div className="card"><input placeholder="اسم الصنف" value={nn} onChange={(e) => setNn(e.target.value)} /><input inputMode="decimal" placeholder="السعر" value={np} onChange={(e) => setNp(e.target.value)} /><label><input type="checkbox" checked={saveIt} onChange={(e) => setSaveIt(e.target.checked)} /> سجّله كصنف في النظام</label><button className="pay" onClick={newCode}>توليد كود جديد</button></div>}
    {sel && <div className="card"><b>{sel.name}</b><div>{fmt(sel.price, ctx.currency)}</div><div id="lbl"><div style={{ fontWeight: 700 }}>{sel.name}</div><div>{fmt(sel.price, ctx.currency)}</div><BarcodeSvg value={sel.barcode} height={Math.max(20, hw.labelH * 1.2)} width={1.6} /></div>
      {!valid && <div className="msg">الباركود ده رقم التدقيق فيه غلط، هيتطبع بس القارئ ممكن يرفضه.</div>}
      <label>عدد الملصقات <input inputMode="numeric" value={copies} onChange={(e) => setCopies(e.target.value)} /></label>
      <div className="row"><button className="pay" onClick={printDirect}>طباعة على الطابعة الحرارية</button><button onClick={printBrowser}>طباعة من المتصفح</button><button onClick={() => downloadBytes(`labels-${sel.sku}.${hw.labelLang === 'ZPL' ? 'zpl' : 'prn'}`, raw(), 'text/plain')}>تنزيل ملف الطابعة</button></div>
      <small>المقاس {hw.labelW}×{hw.labelH} مم ولغة {hw.labelLang} (من شاشة الأجهزة).</small></div>}</div>);
}

import { useEffect, useState } from 'react';
import { db } from './cloud';
import { isValid, toMinor, fmt } from '../core';
import { refreshProducts } from './store';
import type { Ctx } from './session';
import { ImportButton } from './import/ExcelImportModal'; import { saveProducts, productsLoadExisting } from './import/savers'; import { PRODUCTS_SCHEMA } from '../core';
export default function Products({ ctx }: { ctx: Ctx }) {
  const [rows, setRows] = useState<any[]>([]); const [msg, setMsg] = useState('');
  const [f, setF] = useState({ name: '', sku: '', barcode: '', price: '', cost: '', tax: '14', qty: '' });
  const load = async () => { const { data } = await db().from('products').select('id,name,sku,price,cost').order('name').limit(500); setRows(data || []); };
  useEffect(() => { load(); }, []);
  const add = async () => {
    if (!f.name || !f.price) return setMsg('الاسم والسعر مطلوبين'); const code = f.barcode.trim() || f.sku.trim(); if (!code) return setMsg('اكتب باركود أو كود صنف');
    if (/^\d{8}$|^\d{12,13}$/.test(code) && !isValid(code)) return setMsg('رقم التدقيق في الباركود غلط، راجعه');
    const tenant = ctx.profile.tenant_id; const { data: p, error } = await db().from('products').insert({ tenant_id: tenant, sku: f.sku.trim() || code, name: f.name.trim(), price: toMinor(f.price), cost: f.cost ? toMinor(f.cost) : null, tax_rate: Number(f.tax || 0) }).select().single();
    if (error) return setMsg(error.message);
    await db().from('product_barcodes').insert({ tenant_id: tenant, product_id: p.id, barcode: code });
    if (f.qty && ctx.warehouseId) await db().from('stock_movements').insert({ id: crypto.randomUUID(), tenant_id: tenant, warehouse_id: ctx.warehouseId, product_id: p.id, qty: Number(f.qty), kind: 'opening', created_by: ctx.profile.user_id });
    setF({ name: '', sku: '', barcode: '', price: '', cost: '', tax: '14', qty: '' }); setMsg('اتضاف الصنف'); load(); refreshProducts().catch(() => {});
  };
  const [impBr, setImpBr] = useState(''); const importBtn = <>{ctx.branches.length > 1 && !ctx.warehouseId && <select value={impBr} onChange={(e) => setImpBr(e.target.value)} title="فرع الكمية الافتتاحية"><option value="">— الفرع —</option>{ctx.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>}<ImportButton key={impBr} schema={PRODUCTS_SCHEMA} loadExisting={productsLoadExisting} onImport={async (r) => { const o = await saveProducts(ctx, impBr || undefined)(r); load(); refreshProducts().catch(() => {}); return o; }} /></>;
  const k = (key: keyof typeof f, ph: string, m = false) => <input placeholder={ph} inputMode={m ? 'decimal' : undefined} value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} />;
  return (<div className="pos"><div className="row"><h3>الأصناف</h3><span style={{flex:1}} />{importBtn}</div>{msg && <div className="msg" onClick={() => setMsg('')}>{msg}</div>}
    <div className="card">{k('name', 'اسم الصنف')}{k('barcode', 'الباركود')}{k('sku', 'كود الصنف (اختياري)')}{k('price', 'سعر البيع', true)}{k('cost', 'التكلفة', true)}{k('tax', 'الضريبة %', true)}{k('qty', 'رصيد أول المدة', true)}<button className="pay" onClick={add}>إضافة صنف</button></div>
    <table><thead><tr><th>الصنف</th><th>الكود</th><th>السعر</th></tr></thead><tbody>{rows.map((r) => <tr key={r.id}><td>{r.name}</td><td>{r.sku}</td><td>{fmt(Number(r.price), ctx.currency)}</td></tr>)}</tbody></table></div>);
}

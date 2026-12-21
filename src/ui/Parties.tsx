import { useEffect, useState } from 'react';
import { fmt, CUSTOMERS_SCHEMA, SUPPLIERS_SCHEMA, OPENING_BALANCES_SCHEMA, toMinor } from '../core';
import { db } from './cloud';
import type { Ctx } from './session';
import { ImportButton } from './import/ExcelImportModal';
import { saveParties, partiesLoadExisting, saveOpeningBalances } from './import/savers';
/** العملاء والموردين + استيراد إكسل + أرصدة افتتاحية */
export default function Parties({ ctx }: { ctx: Ctx }) {
  const [kind, setKind] = useState<'customers' | 'suppliers'>('customers'); const [rows, setRows] = useState<any[]>([]); const [q, setQ] = useState(''); const [msg, setMsg] = useState(''); const [f, setF] = useState({ name: '', phone: '', address: '', bal: '' });
  const load = async () => setRows((await db().from(kind).select('id,name,phone,address,opening_balance').order('name').limit(1000)).data || []);
  useEffect(() => { load(); }, [kind]);
  const add = async () => { if (!f.name.trim()) return setMsg('اكتب الاسم'); const { error } = await db().from(kind).insert({ tenant_id: ctx.profile.tenant_id, name: f.name.trim(), phone: f.phone.trim() || null, address: f.address.trim() || null, opening_balance: toMinor(f.bal || 0) }); if (error) return setMsg(error.message.includes('phone_uq') ? 'رقم التليفون موجود قبل كده' : error.message); setF({ name: '', phone: '', address: '', bal: '' }); setMsg('اتضاف'); load(); };
  const shown = rows.filter((r) => !q || r.name.toLowerCase().includes(q.toLowerCase()) || (r.phone || '').includes(q));
  return (<div className="pos"><div className="row"><button className={kind === 'customers' ? 'on' : ''} onClick={() => setKind('customers')}>العملاء</button><button className={kind === 'suppliers' ? 'on' : ''} onClick={() => setKind('suppliers')}>الموردين</button><span style={{ flex: 1 }} />
    <ImportButton key={kind} schema={kind === 'customers' ? CUSTOMERS_SCHEMA : SUPPLIERS_SCHEMA} loadExisting={partiesLoadExisting(kind)} onImport={async (r) => { const o = await saveParties(ctx, kind)(r); load(); return o; }} />
    <ImportButton schema={OPENING_BALANCES_SCHEMA} onImport={async (r) => { const o = await saveOpeningBalances(ctx)(r); load(); return o; }} /></div>
    <div className="card"><div className="row"><input placeholder="الاسم" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /><input dir="ltr" placeholder="التليفون" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /><input placeholder="العنوان" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /><input inputMode="decimal" style={{ width: 120 }} placeholder="الرصيد الافتتاحي" value={f.bal} onChange={(e) => setF({ ...f, bal: e.target.value })} /><button className="pay" onClick={add}>إضافة</button></div>{msg && <div className="msg">{msg}</div>}</div>
    <input placeholder="بحث بالاسم أو التليفون" value={q} onChange={(e) => setQ(e.target.value)} />
    <table><thead><tr><th>الاسم</th><th>التليفون</th><th>العنوان</th><th>الرصيد الافتتاحي</th></tr></thead><tbody>{shown.map((r) => <tr key={r.id}><td>{r.name}</td><td dir="ltr">{r.phone}</td><td>{r.address}</td><td>{fmt(r.opening_balance || 0, ctx.currency)}</td></tr>)}</tbody></table></div>);
}

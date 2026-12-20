import { useEffect, useState } from 'react';
import { db } from './cloud';
import type { Ctx } from './session';
export default function StockView({ ctx: _ctx }: { ctx: Ctx }) {
  const [rows, setRows] = useState<any[]>([]); const [q, setQ] = useState(''); const [err, setErr] = useState('');
  useEffect(() => { db().rpc('cx_stock_report').then(({ data, error }) => { if (error) setErr(error.message); setRows(data || []); }); }, []);
  const f = rows.filter((r) => !q || String(r.product_name).includes(q) || String(r.warehouse_name).includes(q));
  return (<div className="pos"><h3>أرصدة المخزون</h3>{err && <div className="msg">{err}</div>}<input placeholder="بحث" value={q} onChange={(e) => setQ(e.target.value)} />
    <table><thead><tr><th>المخزن</th><th>الصنف</th><th>الرصيد</th></tr></thead><tbody>{f.map((r, i) => <tr key={i}><td>{r.warehouse_name}</td><td>{r.product_name}</td><td>{r.qty}</td></tr>)}</tbody></table></div>);
}

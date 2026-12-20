import { useEffect, useState } from 'react';
import { all } from './db';
import { getShift } from './store';
import { printReceipt, type ReceiptData } from './receipt';
import { fmt } from '../core';
export default function Invoices() {
  const [rows, setRows] = useState<(ReceiptData & { shift: string })[]>([]); const [msg, setMsg] = useState('');
  useEffect(() => { (async () => { const sh = await getShift(); const k = (await all<any>('kv')).filter((x) => String(x.k).startsWith('rcpt:')).map((x) => x.v); setRows(k.filter((r: any) => !sh || r.shift === sh.id).reverse()); })(); }, []);
  return (<div className="pos"><h3>فواتير الوردية الحالية</h3>{msg && <div className="msg">{msg}</div>}
    <table><thead><tr><th>الفاتورة</th><th>الوقت</th><th>الإجمالي</th><th></th></tr></thead><tbody>{rows.map((r) => <tr key={r.invoiceNo}><td>{r.isReturn ? 'مرتجع ' : ''}{r.invoiceNo}</td><td>{r.at}</td><td>{fmt(r.totals.total, r.currency)}</td><td><button onClick={() => printReceipt(r, false).then(setMsg).catch((e) => setMsg(e.message))}>إعادة طباعة</button></td></tr>)}</tbody></table>{!rows.length && <div>مفيش فواتير.</div>}</div>);
}

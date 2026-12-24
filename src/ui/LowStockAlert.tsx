import { useEffect, useState } from 'react';
import { db } from './cloud';
import { useT } from './i18n';

const key = (tid: string) => 'nv_lowstock_day_' + tid;
const today = () => new Date().toISOString().slice(0, 10);
/** تنبيه النواقص: مرة واحدة في اليوم على الشاشة (مش كل فتح وقفل) */
export default function LowStockAlert({ tid, onOpen }: { tid: string; onOpen: () => void }) {
  const t = useT(); const [rows, setRows] = useState<{ name: string; qty: number; reorder_level: number }[]>([]);
  useEffect(() => { let off = false; (async () => {
    try { if (localStorage.getItem(key(tid)) === today() || !navigator.onLine) return; } catch { /* ignore */ }
    const { data } = await db().rpc('nv_low_stock'); if (off || !Array.isArray(data) || !data.length) return; setRows(data);
  })(); return () => { off = true; }; }, [tid]);
  const close = () => { try { localStorage.setItem(key(tid), today()); } catch { /* ignore */ } setRows([]); };
  if (!rows.length) return null;
  return (<div className="modal-bg"><div className="modal" role="dialog" aria-modal="true" style={{ maxWidth: 440 }}>
    <h3>⚠ {t('تنبيه النواقص')} ({rows.length})</h3><small>{t('الأصناف دي وصلت لحد التنبيه أو أقل. التنبيه ده بيظهر مرة واحدة في اليوم.')}</small>
    <table><thead><tr><th>{t('الصنف')}</th><th>{t('الرصيد')}</th></tr></thead><tbody>{rows.slice(0, 30).map((r, i) => <tr key={i}><td>{r.name}</td><td style={{ color: Number(r.qty) <= 0 ? '#b3261e' : '#8a5a00' }}>{Number(r.qty)}</td></tr>)}</tbody></table>
    {rows.length > 30 && <small>+{rows.length - 30}</small>}
    <div className="row"><button className="pay" onClick={() => { close(); onOpen(); }}>{t('افتح المشتريات')}</button><button onClick={close}>{t('تمام، فهمت')}</button></div></div></div>);
}

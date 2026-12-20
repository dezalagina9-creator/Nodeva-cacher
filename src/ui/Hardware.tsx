import { useState } from 'react';
import { EscPos, zpl, tspl } from '../core';
import { loadHw, saveHw, support, connect, dev, connectSerialScanner, printHtml, type HwSettings, type Kind } from './hw';
import { receiptEscPos, receiptHtml, type ReceiptData } from './receipt';
import CameraScanner from './CameraScanner';
const sample: ReceiptData = { store: 'اختبار الطباعة', branch: 'الفرع', invoiceNo: 'TEST-0001', at: new Date().toLocaleString('ar-EG'), cashier: 'اختبار', lines: [{ productId: 'x', name: 'صنف تجريبي', qty: 2, unitPrice: 1250, taxRate: 14, discount: 0 }], totals: { subtotal: 2500, discount: 0, tax: 307, total: 2500 }, payments: [{ method: 'cash', amount: 3000 }], change: 500, isReturn: false, footer: 'شكراً لزيارتكم', currency: 'ج.م' };
export default function Hardware({ onScanTest }: { onScanTest?: () => void }) {
  const [s, setS] = useState<HwSettings>(loadHw()); const [msg, setMsg] = useState(''); const [cam, setCam] = useState(false); const [, bump] = useState(0); const [last, setLast] = useState('');
  const upd = (p: Partial<HwSettings>) => { const n = { ...s, ...p }; setS(n); saveHw(n); };
  const link = async (role: 'receipt' | 'label', k: Kind) => { try { dev[role] = await connect(k, s.baud); setMsg('اتوصّل: ' + dev[role]!.name); bump((x) => x + 1); } catch (e: any) { setMsg(e?.message || 'تعذّر الاتصال'); } };
  const testReceipt = async () => { try { if (dev.receipt) await dev.receipt.send(receiptEscPos(sample, s.receiptWidth, false)); else printHtml(receiptHtml(sample), `size:${s.receiptWidth}mm auto;margin:0`); } catch (e: any) { setMsg(e.message); } };
  const testLabel = async () => { try { const spec = { widthMm: s.labelW, heightMm: s.labelH }; const d = { name: 'صنف تجريبي', price: 2500, barcode: '6221031000014' }; const txt = s.labelLang === 'ZPL' ? zpl(spec, d) : tspl(spec, d); if (!dev.label) return setMsg('وصّل طابعة الملصقات الأول'); await dev.label.send(new TextEncoder().encode(txt)); } catch (e: any) { setMsg(e.message); } };
  const drawer = async () => { try { if (!dev.receipt) return setMsg('وصّل طابعة الفواتير الأول'); await dev.receipt.send(new EscPos().init().drawer().bytes()); } catch (e: any) { setMsg(e.message); } };
  const btns = (role: 'receipt' | 'label') => (<div className="row">{support.serial && <button onClick={() => link(role, 'serial')}>COM / Serial</button>}{support.usb && <button onClick={() => link(role, 'usb')}>USB</button>}{support.bluetooth && <button onClick={() => link(role, 'bluetooth')}>بلوتوث</button>}{!support.serial && !support.usb && !support.bluetooth && <small>الجهاز ده مش بيدعم التوصيل المباشر. استخدم نسخة الويندوز أو متصفح كروم على الكمبيوتر. الطباعة بنافذة الطباعة متاحة.</small>}</div>);
  return (<div className="pos"><h3>الأجهزة والطابعات</h3>{msg && <div className="msg" onClick={() => setMsg('')}>{msg}</div>}
    <div className="card"><h4>قارئ الباركود</h4><p>قارئات USB وبلوتوث (اللي بتشتغل كلوحة مفاتيح) بتتعرّف تلقائي: امسح في أي شاشة الكاشير وهتتسجل من غير ما تضغط على أي خانة.</p>
      <div className="row">{support.serial && <button onClick={async () => { try { await connectSerialScanner(s.baud, (c) => setLast(c)); setMsg('اتوصّل قارئ Serial'); } catch (e: any) { setMsg(e.message); } }}>قارئ على منفذ COM</button>}<button onClick={() => setCam(true)}>اختبار الكاميرا</button>{last && <b>آخر قراءة: {last}</b>}</div>
      <label>سرعة المنفذ (Baud) <input inputMode="numeric" value={s.baud} onChange={(e) => upd({ baud: Number(e.target.value) || 9600 })} /></label>{cam && <CameraScanner onCode={(c) => setLast(c)} onClose={() => setCam(false)} />}</div>
    <div className="card"><h4>طابعة الفواتير</h4>{dev.receipt && <div>متصلة: {dev.receipt.name}</div>}{btns('receipt')}
      <label>عرض الورق <select value={s.receiptWidth} onChange={(e) => upd({ receiptWidth: Number(e.target.value) as 58 | 80 })}><option value={80}>80 مم</option><option value={58}>58 مم</option></select></label>
      <label><input type="checkbox" checked={s.autoPrint} onChange={(e) => upd({ autoPrint: e.target.checked })} /> طباعة الفاتورة تلقائي بعد كل بيع (وفتح الدرج)</label>
      <input placeholder="اسم المتجر على الفاتورة" value={s.storeName} onChange={(e) => upd({ storeName: e.target.value })} /><input placeholder="سطر ختام الفاتورة" value={s.footer} onChange={(e) => upd({ footer: e.target.value })} />
      <div className="row"><button onClick={testReceipt}>طباعة تجريبية</button><button onClick={drawer}>فتح الدرج</button></div></div>
    <div className="card"><h4>طابعة الملصقات (الباركود)</h4>{dev.label && <div>متصلة: {dev.label.name}</div>}{btns('label')}
      <label>اللغة <select value={s.labelLang} onChange={(e) => upd({ labelLang: e.target.value as 'TSPL' | 'ZPL' })}><option value="TSPL">TSPL (Xprinter / TSC / Gprinter)</option><option value="ZPL">ZPL (Zebra / Godex)</option></select></label>
      <div className="row"><label>عرض الملصق مم <input inputMode="numeric" value={s.labelW} onChange={(e) => upd({ labelW: Number(e.target.value) || 40 })} /></label><label>ارتفاعه <input inputMode="numeric" value={s.labelH} onChange={(e) => upd({ labelH: Number(e.target.value) || 30 })} /></label></div>
      <button onClick={testLabel}>طباعة ملصق تجريبي</button></div></div>);
}

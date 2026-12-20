import { EscPos, rgbaToBits, fmt, type Totals, type CartLine, type Payment } from '../core';
export interface ReceiptData { store: string; branch: string; invoiceNo: string; at: string; cashier: string; lines: CartLine[]; totals: Totals; payments: Payment[]; change: number; isReturn: boolean; footer: string; currency: string }
const METHOD: Record<string, string> = { cash: 'نقدي', card: 'كارت', wallet: 'محفظة', loyalty: 'نقاط', credit: 'آجل' };
/** ورقة الفاتورة كسطور نص (تُرسم عربي كصورة للطابعة الحرارية: الطابعات مش بتدعم عربي بشكل موحد) */
export const receiptLines = (r: ReceiptData): { t: string; b?: boolean; c?: boolean; big?: boolean }[] => {
  const m = (v: number) => fmt(v, r.currency); const o: { t: string; b?: boolean; c?: boolean; big?: boolean }[] = [];
  o.push({ t: r.store || 'نو ديفا كاشير', b: true, c: true, big: true }); if (r.branch) o.push({ t: r.branch, c: true });
  o.push({ t: (r.isReturn ? 'مرتجع ' : 'فاتورة ') + r.invoiceNo, c: true }); o.push({ t: r.at + '  |  ' + r.cashier, c: true }); o.push({ t: '--------------------------------', c: true });
  r.lines.forEach((l) => { o.push({ t: l.name }); o.push({ t: `${l.qty} × ${m(l.unitPrice)} = ${m(Math.round(l.unitPrice * l.qty) - l.discount)}` }); });
  o.push({ t: '--------------------------------', c: true });
  if (r.totals.discount) o.push({ t: 'الخصم: ' + m(r.totals.discount) }); o.push({ t: 'الضريبة (مشمولة): ' + m(r.totals.tax) });
  o.push({ t: 'الإجمالي: ' + m(r.totals.total), b: true, big: true });
  r.payments.forEach((p) => o.push({ t: `${METHOD[p.method] || p.method}: ${m(p.amount)}` })); if (r.change) o.push({ t: 'الباقي: ' + m(r.change) });
  o.push({ t: '--------------------------------', c: true }); if (r.footer) o.push({ t: r.footer, c: true }); return o;
};
/** رسم الفاتورة على canvas ثم تحويلها لأوامر ESC/POS صورة + قص + فتح الدرج */
export const receiptEscPos = (r: ReceiptData, widthMm: 58 | 80, drawer: boolean): Uint8Array => {
  const W = widthMm === 80 ? 576 : 384; const rows = receiptLines(r); const cv = document.createElement('canvas'); const ctx = cv.getContext('2d')!;
  const H = rows.reduce((h, x) => h + (x.big ? 44 : 32), 40); cv.width = W; cv.height = H; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = '#000'; ctx.direction = 'rtl'; ctx.textBaseline = 'top';
  let y = 8; rows.forEach((x) => { ctx.font = `${x.b ? 'bold ' : ''}${x.big ? 28 : 22}px Tahoma, Arial, sans-serif`; ctx.textAlign = x.c ? 'center' : 'right'; ctx.fillText(x.t, x.c ? W / 2 : W - 6, y, W - 12); y += x.big ? 44 : 32; });
  const img = ctx.getImageData(0, 0, W, H); const bits = rgbaToBits(img.data, W, H);
  const e = new EscPos().init().align('c').raster(bits, W, H).feed(3); if (drawer) e.drawer(); return e.cut().bytes();
};
export const receiptHtml = (r: ReceiptData): string => `<div style="width:72mm;padding:2mm;font-size:12px;line-height:1.5">${receiptLines(r).map((x) => `<div style="text-align:${x.c ? 'center' : 'right'};${x.b ? 'font-weight:700;' : ''}${x.big ? 'font-size:16px;' : ''}">${x.t.replace(/</g, '&lt;')}</div>`).join('')}</div>`;
import { dev, loadHw, printHtml } from './hw';
/** طباعة فاتورة: على الطابعة الحرارية المتصلة (مع فتح الدرج)، وإلا نافذة الطباعة بمقاس الورق */
export const printReceipt = async (r: ReceiptData, openDrawer = true): Promise<string> => {
  const hw = loadHw();
  if (dev.receipt) { await dev.receipt.send(receiptEscPos(r, hw.receiptWidth, openDrawer && !r.isReturn)); return 'اتطبعت على الطابعة'; }
  printHtml(receiptHtml(r), `size:${hw.receiptWidth}mm auto;margin:0`); return 'فُتحت نافذة الطباعة';
};

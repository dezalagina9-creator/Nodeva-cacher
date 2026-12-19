import type { Minor } from './money';
export interface LabelSpec { widthMm: number; heightMm: number; dpi?: number }
export interface LabelData { name: string; price: Minor; barcode: string; sku?: string; currency?: string }
const dots = (mm: number, dpi: number) => Math.round((mm / 25.4) * dpi);
const price = (m: Minor, c = 'EGP') => `${(m / 100).toFixed(2)} ${c}`;
const clean = (s: string) => s.replace(/[\^~\\]/g, ' ');
/** ZPL (Zebra) — الباركود EAN-13 أو Code128 حسب الطول */
export const zpl = (s: LabelSpec, d: LabelData, copies = 1): string => {
  const dpi = s.dpi || 203; const w = dots(s.widthMm, dpi), h = dots(s.heightMm, dpi);
  const bc = d.barcode.length === 13 && /^\d+$/.test(d.barcode) ? `^BEN,${Math.round(h * 0.35)},Y,N^FD${d.barcode.slice(0, 12)}^FS` : `^BCN,${Math.round(h * 0.35)},Y,N,N^FD${clean(d.barcode)}^FS`;
  return `^XA^PW${w}^LL${h}^CI28^FO10,8^A0N,${Math.round(h * 0.16)},${Math.round(h * 0.16)}^FB${w - 20},2,0,L^FD${clean(d.name)}^FS^FO10,${Math.round(h * 0.3)}^A0N,${Math.round(h * 0.2)},${Math.round(h * 0.2)}^FD${price(d.price, d.currency)}^FS^FO10,${Math.round(h * 0.52)}${bc}^PQ${copies}^XZ`;
};
/** TSPL (TSC / Xprinter) */
export const tspl = (s: LabelSpec, d: LabelData, copies = 1): string => {
  const type = d.barcode.length === 13 && /^\d+$/.test(d.barcode) ? 'EAN13' : '128';
  return [`SIZE ${s.widthMm} mm,${s.heightMm} mm`, 'GAP 2 mm,0', 'DIRECTION 1', 'CLS',
    `TEXT 10,8,"3",0,1,1,"${clean(d.name).replace(/"/g, "'")}"`, `TEXT 10,40,"4",0,1,1,"${price(d.price, d.currency)}"`,
    `BARCODE 10,80,"${type}",${Math.round(s.heightMm * 3.5)},1,0,2,2,"${d.barcode}"`, `PRINT ${copies}`].join('\r\n') + '\r\n';
};
export const LABEL_SIZES: LabelSpec[] = [{ widthMm: 38, heightMm: 25 }, { widthMm: 40, heightMm: 30 }, { widthMm: 50, heightMm: 30 }, { widthMm: 50, heightMm: 40 }, { widthMm: 40, heightMm: 20 }];

import { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';
export const barcodeFormat = (c: string): string => (/^\d{13}$/.test(c) ? 'EAN13' : /^\d{8}$/.test(c) ? 'EAN8' : /^\d{12}$/.test(c) ? 'UPC' : 'CODE128');
export default function BarcodeSvg({ value, height = 50, width = 2 }: { value: string; height?: number; width?: number }) {
  const r = useRef<SVGSVGElement>(null);
  useEffect(() => { try { if (r.current) JsBarcode(r.current, value, { format: barcodeFormat(value), height, width, displayValue: true, fontSize: 14, margin: 4 }); } catch { /* قيمة غير صالحة */ } }, [value, height, width]);
  return <svg ref={r} />;
}

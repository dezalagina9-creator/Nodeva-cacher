import { pct, type Minor } from './money';
import type { Cart, CartLine, Product, Totals } from './types';
/** بيضيف صنف: لو موجود بنفس السعر والوحدة بنجمّع الكمية (1 تلقائي ثم يزيد)، غير كده سطر جديد */
export const addProduct = (cart: Cart, p: Product, qty = 1, unitName?: string): Cart => {
  const unit = (p.units || []).find((u) => u.name === unitName); const factor = unit?.factor ?? 1;
  const i = cart.lines.findIndex((l) => l.productId === p.id && (l.unitName || '') === (unitName || '') && !l.manualDiscount);
  if (i >= 0) { const lines = cart.lines.slice(); lines[i] = { ...lines[i], qty: lines[i].qty + qty }; return { ...cart, lines }; }
  const line: CartLine = { productId: p.id, name: p.name, qty, unitPrice: p.price * factor, taxRate: p.taxRate, discount: 0, unitName, factor };
  return { ...cart, lines: [...cart.lines, line] };
};
export const setQty = (cart: Cart, idx: number, qty: number): Cart =>
  qty <= 0 ? { ...cart, lines: cart.lines.filter((_, i) => i !== idx) } : { ...cart, lines: cart.lines.map((l, i) => (i === idx ? { ...l, qty } : l)) };
/** الأسعار شاملة الضريبة (زي المتاجر): الضريبة بتتطلع من جوه السعر */
export const lineTotal = (l: CartLine): Minor => Math.round(l.unitPrice * l.qty) - l.discount;
export const lineTax = (l: CartLine): Minor => { const t = lineTotal(l); return t - Math.round(t / (1 + l.taxRate / 100)); };
export const totals = (cart: Cart, invoiceDiscount: Minor = 0): Totals => {
  const gross = cart.lines.reduce((s, l) => s + Math.round(l.unitPrice * l.qty), 0);
  const lineDisc = cart.lines.reduce((s, l) => s + l.discount, 0);
  const afterLines = gross - lineDisc;
  const disc = Math.min(invoiceDiscount, afterLines);
  const total = afterLines - disc;
  // نوزّع خصم الفاتورة على السطور نسبياً عشان الضريبة تتحسب صح
  let tax = 0;
  cart.lines.forEach((l) => { const lt = lineTotal(l); const share = afterLines ? Math.round((lt * disc) / afterLines) : 0; const net = lt - share; tax += net - Math.round(net / (1 + l.taxRate / 100)); });
  return { subtotal: gross, discount: lineDisc + disc, tax, total };
};
export const applyPercentDiscount = (cart: Cart, idx: number, rate: number): Cart =>
  ({ ...cart, lines: cart.lines.map((l, i) => (i === idx ? { ...l, discount: pct(Math.round(l.unitPrice * l.qty), rate), manualDiscount: true } : l)) });

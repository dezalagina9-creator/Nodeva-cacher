import type { Cart } from './types';
import type { Minor } from './money';
export type Promo =
  | { id: string; kind: 'percent'; productId: string; rate: number; from?: string; to?: string; hours?: [number, number] }
  | { id: string; kind: 'fixed'; productId: string; amount: Minor; hours?: [number, number] }
  | { id: string; kind: 'bogo'; productId: string; buy: number; get: number }                 // اشترِ 2 واحصل على 1
  | { id: string; kind: 'wholesale'; productId: string; minQty: number; unitPrice: Minor };  // سعر الجملة عند كمية معيّنة
const inWindow = (p: Promo, now: Date): boolean => {
  const h = (p as any).hours as [number, number] | undefined;
  if (h) { const x = now.getHours(); if (!(x >= h[0] && x < h[1])) return false; }
  const f = (p as any).from, t = (p as any).to; const d = now.toISOString().slice(0, 10);
  if (f && d < f) return false; if (t && d > t) return false; return true;
};
/** بيطبّق العروض على الكارت (من غير ما يلمس الخصومات اليدوية). بيرجّع كارت جديد */
export const applyPromos = (cart: Cart, promos: Promo[], now = new Date()): Cart => ({
  ...cart,
  lines: cart.lines.map((l) => {
    if (l.manualDiscount) return l;
    let best = 0; const gross = Math.round(l.unitPrice * l.qty);
    for (const p of promos) {
      if (p.productId !== l.productId || !inWindow(p, now)) continue;
      let d = 0;
      if (p.kind === 'percent') d = Math.round((gross * p.rate) / 100);
      else if (p.kind === 'fixed') d = Math.min(gross, p.amount * Math.floor(l.qty));
      else if (p.kind === 'bogo') { const group = p.buy + p.get; d = Math.floor(l.qty / group) * p.get * l.unitPrice; }
      else if (p.kind === 'wholesale' && l.qty >= p.minQty && p.unitPrice < l.unitPrice) d = Math.round((l.unitPrice - p.unitPrice) * l.qty);
      if (d > best) best = d;            // أفضل عرض واحد للصنف (مفيش تكديس)
    }
    return { ...l, discount: best };
  }),
});

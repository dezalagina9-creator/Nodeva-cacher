import type { Move } from './inventory';
export type CountMode = 'count' | 'damage' | 'destroy';
export interface CountLine { productId: string; qty: number; mode: CountMode }
/** إضافة كمية لصنف في اتجاه معيّن (جرد / هالك / إعدام). نفس الصنف والاتجاه بيتجمّعوا. كمية صفر أو سالبة تمسح */
export const addCount = (lines: CountLine[], productId: string, qty: number, mode: CountMode): CountLine[] => {
  const i = lines.findIndex((l) => l.productId === productId && l.mode === mode); const out = lines.slice();
  if (i < 0) return qty > 0 ? [...out, { productId, qty, mode }] : out;
  const q = out[i].qty + qty; if (q <= 0) out.splice(i, 1); else out[i] = { ...out[i], qty: q }; return out;
};
export const setCountQty = (lines: CountLine[], productId: string, mode: CountMode, qty: number): CountLine[] =>
  qty <= 0 ? lines.filter((l) => !(l.productId === productId && l.mode === mode)) : lines.some((l) => l.productId === productId && l.mode === mode) ? lines.map((l) => (l.productId === productId && l.mode === mode ? { ...l, qty } : l)) : [...lines, { productId, qty, mode }];
export interface Variance { productId: string; system: number; physical: number; counted: number; damaged: number; destroyed: number; diff: number; status: 'ok' | 'short' | 'over' }
/** الفرق = الموجود فعلاً (سليم + هالك + إعدام) − رصيد السيستم. جرد كامل: الأصناف اللي ما اتعدّتش تعتبر صفر. جرد جزئي: الأصناف المعدودة فقط */
export const computeVariance = (system: Record<string, number>, lines: CountLine[], full: boolean): Variance[] => {
  const ids = new Set<string>(lines.map((l) => l.productId)); if (full) Object.keys(system).forEach((k) => ids.add(k));
  const q = (id: string, m: CountMode) => lines.filter((l) => l.productId === id && l.mode === m).reduce((s, l) => s + l.qty, 0);
  return [...ids].map((id) => { const counted = q(id, 'count'), damaged = q(id, 'damage'), destroyed = q(id, 'destroy'); const physical = counted + damaged + destroyed; const sys = system[id] || 0; const diff = physical - sys;
    return { productId: id, system: sys, physical, counted, damaged, destroyed, diff, status: diff === 0 ? 'ok' : diff < 0 ? 'short' : 'over' } as Variance; });
};
export interface StocktakeMove extends Move { id: string; kind: 'count' | 'damage' | 'destroy'; reason: string }
/** الحركات الناتجة: تسوية الفرق على مخزن الفرع، نقل الهالك لمخزن الهالك، وإعدام (خروج نهائي) */
export const buildStocktakeMoves = (v: Variance[], branchWh: string, damagedWh: string, uuid: () => string): StocktakeMove[] => {
  const out: StocktakeMove[] = [];
  for (const r of v) {
    if (r.diff !== 0) out.push({ id: uuid(), productId: r.productId, warehouseId: branchWh, qty: r.diff, kind: 'count', reason: r.diff < 0 ? 'عجز جرد' : 'زيادة جرد' });
    if (r.damaged > 0) { out.push({ id: uuid(), productId: r.productId, warehouseId: branchWh, qty: -r.damaged, kind: 'damage', reason: 'هالك: خروج من مخزن الفرع' }); out.push({ id: uuid(), productId: r.productId, warehouseId: damagedWh, qty: r.damaged, kind: 'damage', reason: 'هالك: دخول مخزن الهالك' }); }
    if (r.destroyed > 0) out.push({ id: uuid(), productId: r.productId, warehouseId: branchWh, qty: -r.destroyed, kind: 'destroy', reason: 'إعدام' });
  }
  return out;
};

export interface Batch { id: string; productId: string; warehouseId: string; qty: number; expiry?: string }
export interface Alloc { batchId: string; qty: number }
/** صرف بنظام FEFO: اللي ينتهي أولاً يتصرف أولاً. الدفعات من غير تاريخ في الآخر. بيرفض لو الكمية مش كفاية */
export const allocateFEFO = (batches: Batch[], productId: string, warehouseId: string, qty: number, today?: string): { ok: boolean; allocs: Alloc[]; short: number; expiredSkipped: number } => {
  const live = batches.filter((b) => b.productId === productId && b.warehouseId === warehouseId && b.qty > 0);
  const valid = live.filter((b) => !today || !b.expiry || b.expiry >= today);
  const expiredSkipped = live.length - valid.length;
  valid.sort((a, b) => (a.expiry ?? '9999-99-99').localeCompare(b.expiry ?? '9999-99-99'));
  let need = qty; const allocs: Alloc[] = [];
  for (const b of valid) { if (need <= 0) break; const t = Math.min(b.qty, need); allocs.push({ batchId: b.id, qty: t }); need -= t; }
  return { ok: need <= 0, allocs, short: Math.max(0, need), expiredSkipped };
};
/** تنبيه الصلاحية القريبة: الدفعات اللي هتنتهي خلال days يوم */
export const expiringSoon = (batches: Batch[], today: string, days: number): Batch[] => {
  const lim = new Date(today); lim.setDate(lim.getDate() + days); const l = lim.toISOString().slice(0, 10);
  return batches.filter((b) => b.qty > 0 && b.expiry && b.expiry <= l);
};
/** رصيد الصنف = مجموع الحركات (مفيش رقم بيتعدّل مباشرة → مفيش تضارب بين الأجهزة) */
export interface Move { productId: string; warehouseId: string; qty: number }   // موجب = دخول، سالب = خروج
export const stockOf = (moves: Move[], productId: string, warehouseId: string): number =>
  moves.filter((m) => m.productId === productId && m.warehouseId === warehouseId).reduce((s, m) => s + m.qty, 0);

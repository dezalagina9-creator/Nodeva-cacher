import type { Minor } from './money';
import type { Payment } from './payments';
export interface ShiftInvoice { total: Minor; payments: Payment[]; change: Minor; isReturn?: boolean }
export interface ShiftReport { sales: Minor; returns: Minor; byMethod: Record<string, Minor>; expectedCash: Minor; counted?: Minor; variance?: Minor; status?: 'balanced' | 'short' | 'over' }
/** تقرير الوردية (X قبل الإغلاق، Z بعده). النقدي المتوقع = عهدة الافتتاح + مبيعات نقدي − باقي − مرتجعات نقدي + إيداعات − مصروفات */
export const shiftReport = (openingCash: Minor, invs: ShiftInvoice[], cashIn: Minor, cashOut: Minor, counted?: Minor): ShiftReport => {
  const byMethod: Record<string, Minor> = {}; let sales = 0, returns = 0, cashNet = 0;
  for (const i of invs) {
    if (i.isReturn) { returns += i.total; i.payments.forEach((p) => { if (p.method === 'cash') cashNet -= p.amount; }); continue; }
    sales += i.total;
    i.payments.forEach((p) => { byMethod[p.method] = (byMethod[p.method] || 0) + p.amount; if (p.method === 'cash') cashNet += p.amount; });
    cashNet -= i.change; byMethod.cash = (byMethod.cash || 0) - i.change;
  }
  const expectedCash = openingCash + cashNet + cashIn - cashOut;
  const r: ShiftReport = { sales, returns, byMethod, expectedCash };
  if (counted !== undefined) { r.counted = counted; r.variance = counted - expectedCash; r.status = r.variance === 0 ? 'balanced' : r.variance < 0 ? 'short' : 'over'; }
  return r;
};

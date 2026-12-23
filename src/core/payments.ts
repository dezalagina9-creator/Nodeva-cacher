import type { Minor } from './money';
export type Method = 'cash' | 'card' | 'wallet' | 'loyalty' | 'credit';
export interface Payment { method: Method; amount: Minor; ref?: string }
export interface PayResult { ok: boolean; error?: string; paid: Minor; change: Minor; remaining: Minor }
/** دفع مقسّم: النقدي بس هو اللي يعدّي الإجمالي ويطلع منه الباقي. باقي الوسائل لازم متزيدش عن المطلوب */
export const settle = (total: Minor, pays: Payment[]): PayResult => {
  if (pays.some((p) => p.amount <= 0)) return { ok: false, error: 'مبلغ دفع غير صالح', paid: 0, change: 0, remaining: total };
  const nonCash = pays.filter((p) => p.method !== 'cash').reduce((s, p) => s + p.amount, 0);
  const cash = pays.filter((p) => p.method === 'cash').reduce((s, p) => s + p.amount, 0);
  if (nonCash > total) return { ok: false, error: 'الدفع غير النقدي أكبر من الإجمالي', paid: nonCash + cash, change: 0, remaining: 0 };
  const paid = nonCash + cash; const remaining = Math.max(0, total - paid); const change = Math.max(0, paid - total);
  if (change > cash) return { ok: false, error: 'الباقي أكبر من النقدي المدفوع', paid, change, remaining };
  return { ok: remaining === 0, error: remaining ? 'المبلغ ناقص' : undefined, paid, change, remaining };
};

/** إجمالي الجزء الآجل في الدفع */
export const creditOf = (pays: Payment[]): Minor => pays.filter((p) => p.method === 'credit').reduce((s, p) => s + p.amount, 0);
export interface CreditCust { id: string; balance: Minor; limit: Minor }
/** يربط كل دفعة آجل برقم العميل (السيرفر بيسجّلها في دفتر الديون بالرقم ده) */
export const withCustomer = (pays: Payment[], customerId: string | null | undefined): Payment[] => pays.map((p) => (p.method === 'credit' ? { ...p, ref: customerId || undefined } : p));
/** فحص البيع الآجل: لازم عميل، وحد الائتمان (0 = من غير حد) إلا لو الكاشير معاه صلاحية التجاوز. المرتجع بيقلّل الدين ومفيهوش حد. */
export const checkCredit = (pays: Payment[], cust: CreditCust | null | undefined, opts: { isReturn?: boolean; canOverride?: boolean } = {}): { ok: boolean; error?: string; after?: Minor } => {
  const c = creditOf(pays); if (c <= 0) return { ok: true };
  if (!cust) return { ok: false, error: 'اختار العميل الأول للبيع الآجل' };
  if (opts.isReturn) return { ok: true, after: cust.balance - c };
  const after = cust.balance + c;
  if (cust.limit > 0 && after > cust.limit && !opts.canOverride) return { ok: false, error: 'الدين هيتخطى حد الائتمان بتاع العميل', after };
  return { ok: true, after };
};

import type { Minor } from './money';
export type OrderKind = 'dine_in' | 'delivery' | 'pickup';
export type OrderStatus = 'new' | 'preparing' | 'ready' | 'out' | 'delivered' | 'cancelled';
export interface MenuLine { itemId: string; name: string; price: Minor; qty: number; note?: string }
export interface Money3 { subtotal: Minor; deliveryFee: Minor; total: Minor }
/** الإجمالي: مجموع الأصناف + رسوم التوصيل (للتوصيل فقط). كله بالقروش (أعداد صحيحة). */
export const orderTotals = (lines: MenuLine[], kind: OrderKind, deliveryFee: Minor): Money3 => {
  const subtotal = lines.reduce((s, l) => s + Math.round(l.price) * Math.max(0, Math.floor(l.qty)), 0);
  const fee = kind === 'delivery' ? Math.max(0, Math.round(deliveryFee)) : 0;
  return { subtotal, deliveryFee: fee, total: subtotal + fee };
};
const FLOW: Record<OrderKind, OrderStatus[]> = {
  dine_in: ['new', 'preparing', 'ready', 'delivered'],
  pickup: ['new', 'preparing', 'ready', 'delivered'],
  delivery: ['new', 'preparing', 'ready', 'out', 'delivered'],
};
export const statusFlow = (k: OrderKind): OrderStatus[] => FLOW[k].slice();
/** الحالة التالية للطلب، أو null لو خلص/اتلغى */
export const nextStatus = (k: OrderKind, s: OrderStatus): OrderStatus | null => { const f = FLOW[k]; const i = f.indexOf(s); return i < 0 || i === f.length - 1 ? null : f[i + 1]; };
export const canCancel = (s: OrderStatus): boolean => s === 'new' || s === 'preparing';
/** نسبة التقدم 0..100 لشريط تتبّع الطلب عند العميل */
export const progressPct = (k: OrderKind, s: OrderStatus): number => { if (s === 'cancelled') return 0; const f = FLOW[k]; const i = f.indexOf(s); return i < 0 ? 0 : Math.round((i / (f.length - 1)) * 100); };
export interface LatLng { lat: number; lng: number }
/** المسافة بالمتر بين نقطتين (haversine) */
export const distanceM = (a: LatLng, b: LatLng): number => {
  const R = 6371000, r = (x: number) => (x * Math.PI) / 180; const dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2; return Math.round(2 * R * Math.asin(Math.sqrt(h)));
};
/** زمن الوصول التقريبي بالدقايق لموتوسيكل بمتوسط 25 كم/س (أقل حاجة دقيقة) */
export const etaMinutes = (distM: number, kmh = 25): number => Math.max(1, Math.round(distM / 1000 / kmh * 60));
export const validLatLng = (p: Partial<LatLng> | null | undefined): p is LatLng => !!p && typeof p.lat === 'number' && typeof p.lng === 'number' && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180 && !(p.lat === 0 && p.lng === 0);
/** رقم الموبايل: نشيل المسافات والرموز ونقبل 8–15 رقم (مع + اختيارية) */
export const normPhone = (s: string): string | null => { const d = s.replace(/[^\d+]/g, '').replace(/(?!^)\+/g, ''); const n = d.replace(/\D/g, ''); return n.length >= 8 && n.length <= 15 ? (d.startsWith('+') ? '+' + n : n) : null; };
/** رابط منيو الطاولة اللي بيتحط في QR: base = رابط صفحة الطلب، tenant = كود الشركة، table = توكن الطاولة */
export const menuUrl = (base: string, tenantCode: string, tableToken?: string): string => {
  const b = base.replace(/[#?].*$/, ''); const q = new URLSearchParams({ c: tenantCode }); if (tableToken) q.set('t', tableToken); return b + '?' + q.toString();
};
export const parseMenuUrl = (search: string): { code: string | null; table: string | null } => { const q = new URLSearchParams(search); return { code: q.get('c'), table: q.get('t') }; };
/** دعوة زائر: نص الـ QR المطبوع على الطاولة (بيقراه برنامج نوديفا ون من شاشة الدخول، مش رابط) */
export const GUEST_TTL_MIN = 30;
export const guestCode = (tenantCode: string, tableToken: string): string => `NVO1|${tenantCode}|${tableToken}`;
export const parseGuestCode = (s: string): { code: string; table: string } | null => { const m = /^NVO1\|([a-z0-9-]{2,20})\|([a-f0-9]{16,64})$/.exec(s.trim()); return m ? { code: m[1], table: m[2] } : null; };
/** الدقايق المتبقية من جلسة الزائر (0 = انتهت) */
export const guestMinutesLeft = (startedMs: number, nowMs: number, ttl = GUEST_TTL_MIN): number => Math.max(0, Math.ceil((startedMs + ttl * 60000 - nowMs) / 60000));

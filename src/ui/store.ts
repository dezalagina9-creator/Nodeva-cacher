// تخزين محلي للمنتجات + طابور الإرسال + عدّادات الجهاز
import { put, all, del } from './db';
import { db } from './cloud';
import { enqueue, flush, backoffMs, type OutboxItem, type Product } from '../core';
const kvGet = async <T,>(k: string): Promise<T | null> => (await all<{ k: string; v: T }>('kv')).find((x) => x.k === k)?.v ?? null;
const kvSet = (k: string, v: unknown) => put('kv', { k, v });
export const deviceId = async (): Promise<string> => { let d = await kvGet<string>('device'); if (!d) { d = 'D' + crypto.randomUUID().slice(0, 4).toUpperCase(); await kvSet('device', d); } return d; };
export const nextSeq = async (shiftId: string): Promise<number> => { const k = 'seq:' + shiftId; const n = ((await kvGet<number>(k)) || 0) + 1; await kvSet(k, n); return n; };
export const getShift = () => kvGet<{ id: string; seq: number; opening: number; branchId: string }>('shift');
export const setShift = (s: unknown) => kvSet('shift', s);
export const pendingCount = async () => (await all('outbox')).length;
export const addOutbox = async (it: Omit<OutboxItem, 'tries'>) => { const q = enqueue(await all<OutboxItem>('outbox'), it); const row = q.find((x) => x.id === it.id)!; await put('outbox', row); };
/** تحميل المنتجات من السحابة للكاش المحلي (بدون إنترنت بنشتغل منه) */
export const refreshProducts = async (): Promise<number> => {
  const s = db(); const { data: ps, error } = await s.from('products').select('id,sku,name,price,cost,tax_rate,unit,track_batches,is_active').eq('is_active', true).limit(20000);
  if (error) throw error; const { data: bs } = await s.from('product_barcodes').select('product_id,barcode,unit_name,unit_factor').limit(50000);
  const by = new Map<string, Product['barcodes']>(); const units = new Map<string, { name: string; factor: number }[]>();
  (bs || []).forEach((b: any) => { by.set(b.product_id, [...(by.get(b.product_id) || []), b.barcode]); if (b.unit_name && Number(b.unit_factor) !== 1) units.set(b.product_id, [...(units.get(b.product_id) || []), { name: b.unit_name, factor: Number(b.unit_factor) }]); });
  for (const p of ps || []) await put('products', { id: p.id, sku: p.sku, name: p.name, price: Number(p.price), cost: p.cost == null ? undefined : Number(p.cost), taxRate: Number(p.tax_rate), unit: p.unit, barcodes: by.get(p.id) || [p.sku], units: units.get(p.id), trackBatches: p.track_batches, active: true } as Product);
  return (ps || []).length;
};
export const localProducts = () => all<Product>('products');
/** عملاء الكاشير: كاش محلي (الاسم + حد الائتمان + الرصيد) عشان البيع الآجل يشتغل أوفلاين */
export interface LocalCust { id: string; name: string; phone: string | null; limit: number; balance: number }
export const localCustomers = async (): Promise<LocalCust[]> => (await kvGet<LocalCust[]>('customers')) || [];
export const saveLocalCustomers = (l: LocalCust[]) => kvSet('customers', l);
export const refreshCustomers = async (): Promise<number> => {
  const s = db(); const { data: cs, error } = await s.from('customers').select('id,name,phone,credit_limit').order('name').limit(5000); if (error) throw error;
  const { data: bs } = await s.rpc('nv_party_balances', { p_kind: 'customer', p_q: null, p_limit: 100, p_offset: 0 });
  const bal = new Map<string, number>(((bs as any[]) || []).map((b) => [b.id, Number(b.balance)]));
  const old = new Map((await localCustomers()).map((c) => [c.id, c]));
  const list: LocalCust[] = (cs || []).map((c: any) => ({ id: c.id, name: c.name, phone: c.phone, limit: Number(c.credit_limit || 0), balance: bal.get(c.id) ?? old.get(c.id)?.balance ?? 0 }));
  /* عملاء اتضافوا أوفلاين ولسه ماطلعوش للسحابة */
  const pend = (await all<OutboxItem>('outbox')).filter((x) => x.table === 'customer').map((x) => x.payload as any);
  pend.forEach((c) => { if (!list.some((l) => l.id === c.id)) list.push({ id: c.id, name: c.name, phone: c.phone || null, limit: 0, balance: 0 }); });
  await saveLocalCustomers(list); return list.length;
};
const send = async (it: OutboxItem) => {
  const s = db();
  if (it.table === 'sale') { const { error } = await s.rpc('cx_post_sale', { p: it.payload }); if (error) throw new Error(error.message); }
  else if (it.table === 'customer') { const { error } = await s.from('customers').upsert(it.payload, { onConflict: 'id', ignoreDuplicates: true }); if (error) throw new Error(error.message); }
  else if (it.table === 'shift_open') { const { error } = await s.from('shifts').upsert(it.payload, { onConflict: 'id', ignoreDuplicates: true }); if (error) throw new Error(error.message); }
  else if (it.table === 'shift_close') { const { id, ...rest } = it.payload; const { error } = await s.from('shifts').update(rest).eq('id', id); if (error) throw new Error(error.message); }
};
export const syncNow = async (): Promise<{ sent: number; left: number; error?: string }> => {
  const q = (await all<OutboxItem>('outbox')).sort((a, b) => a.createdAt - b.createdAt);
  const r = await flush(q, send); for (const it of q.slice(0, r.sent)) await del('outbox', it.id);
  if (r.failed && r.rest[0]) await put('outbox', r.rest[0]);
  return { sent: r.sent, left: r.rest.length, error: r.failed };
};
export { backoffMs };

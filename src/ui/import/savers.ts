import { chunk, toMinor, type Value } from '../../core';
import { db } from '../cloud';
import type { Ctx } from '../session';
import type { ImportOutcome } from './ExcelImportModal';
type Row = Record<string, Value>;
const str = (v: Value | undefined) => (v === null || v === undefined ? '' : String(v));
/** يجيب كل قيم عمود (بصفحات 1000) لمنع التكرار قبل الحفظ */
export const fetchColumn = async (table: string, col: string): Promise<Set<string>> => {
  const out = new Set<string>(); for (let from = 0; ; from += 1000) { const { data, error } = await db().from(table).select(col).range(from, from + 999); if (error) throw error; (data || []).forEach((r: any) => r[col] && out.add(String(r[col]))); if (!data || data.length < 1000) break; }
  return out;
};
const warehouseFor = async (ctx: Ctx, branchId?: string): Promise<string | null> => { if (!branchId && ctx.warehouseId) return ctx.warehouseId; const b = branchId || ctx.branches[0]?.id; if (!b) return null; const { data } = await db().from('warehouses').select('id').eq('branch_id', b).eq('kind', 'branch').limit(1); return data?.[0]?.id || null; };
const run = async (rows: Row[], size: number, fn: (c: Row[]) => Promise<void>): Promise<ImportOutcome> => {
  let done = 0; try { for (const c of chunk(rows, size)) { await fn(c); done += c.length; } return { inserted: done }; } catch (e: any) { return { inserted: done, error: `${e?.message || e} — اتحفظ ${done} من ${rows.length} قبل الخطأ` }; }
};
export const productsLoadExisting = async () => ({ barcode: await fetchColumn('product_barcodes', 'barcode'), sku: await fetchColumn('products', 'sku') });
export const saveProducts = (ctx: Ctx, branchId?: string) => async (rows: Row[]): Promise<ImportOutcome> => {
  const tenant = ctx.profile.tenant_id; const wh = await warehouseFor(ctx, branchId); const needStock = rows.some((r) => Number(r.qty) > 0);
  if (needStock && !wh) return { inserted: 0, error: 'مفيش مخزن فرع متاح لتسجيل الكمية الافتتاحية. ضيف فرع الأول أو شيل عمود الكمية.' };
  return run(rows, 200, async (c) => {
    const items = c.map((r) => ({ id: crypto.randomUUID(), r }));
    const p = await db().from('products').insert(items.map(({ id, r }) => ({ id, tenant_id: tenant, sku: str(r.sku) || str(r.barcode), name: str(r.name), price: toMinor(Number(r.price)), cost: r.cost === null ? null : toMinor(Number(r.cost)), tax_rate: r.tax === null ? 14 : Number(r.tax), unit: str(r.unit) || 'قطعة' }))); if (p.error) throw p.error;
    const b = await db().from('product_barcodes').insert(items.map(({ id, r }) => ({ tenant_id: tenant, product_id: id, barcode: str(r.barcode) }))); if (b.error) throw b.error;
    const m = items.filter(({ r }) => Number(r.qty) > 0).map(({ id, r }) => ({ id: crypto.randomUUID(), tenant_id: tenant, warehouse_id: wh, product_id: id, qty: Number(r.qty), kind: 'opening', created_by: ctx.profile.user_id }));
    if (m.length) { const s = await db().from('stock_movements').insert(m); if (s.error) throw s.error; }
  });
};
export const employeesLoadExisting = async () => ({ fingerprint_pin: await fetchColumn('employees', 'fingerprint_pin'), code: await fetchColumn('employees', 'code') });
export const saveEmployees = (ctx: Ctx) => async (rows: Row[]): Promise<ImportOutcome> => {
  const branch = ctx.profile.branch_ids?.[0] || ctx.branches[0]?.id || null;
  return run(rows, 200, async (c) => { const { error } = await db().from('employees').insert(c.map((r) => ({ tenant_id: ctx.profile.tenant_id, branch_id: branch, name: str(r.name), code: str(r.code) || null, job_title: str(r.job_title) || null, phone: str(r.phone) || null, salary: toMinor(Number(r.salary)), fingerprint_pin: str(r.fingerprint_pin) || null, hire_date: str(r.hire_date) || null }))); if (error) throw error; });
};
export const partiesLoadExisting = (table: 'customers' | 'suppliers') => async () => ({ phone: await fetchColumn(table, 'phone') });
export const saveParties = (ctx: Ctx, table: 'customers' | 'suppliers') => async (rows: Row[]): Promise<ImportOutcome> =>
  run(rows, 300, async (c) => { const { error } = await db().from(table).insert(c.map((r) => ({ tenant_id: ctx.profile.tenant_id, name: str(r.name), phone: str(r.phone) || null, address: str(r.address) || null, notes: str(r.notes) || null, opening_balance: toMinor(Number(r.opening_balance ?? 0)) }))); if (error) throw error; });
/** أرصدة افتتاحية: بتحدّث عميل/مورد موجود (مطابقة بالتليفون، وإلا بالاسم) */
export const saveOpeningBalances = (ctx: Ctx) => async (rows: Row[]): Promise<ImportOutcome> => {
  const load = async (t: 'customers' | 'suppliers') => { const { data, error } = await db().from(t).select('id,name,phone').limit(20000); if (error) throw error; return data || []; };
  const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase(); const lists = { customer: await load('customers'), supplier: await load('suppliers') }; let ok = 0; const missing: string[] = [];
  for (const r of rows) {
    const kind = r.kind as 'customer' | 'supplier'; const list = lists[kind]; const hit = (str(r.phone) && list.find((x: any) => x.phone === str(r.phone))) || (str(r.name) && list.find((x: any) => norm(x.name) === norm(str(r.name))));
    if (!hit) { missing.push(str(r.name) || str(r.phone)); continue; }
    const { error } = await db().from(kind === 'customer' ? 'customers' : 'suppliers').update({ opening_balance: toMinor(Number(r.balance)) }).eq('id', (hit as any).id); if (error) return { inserted: ok, error: error.message }; ok++;
  }
  void ctx; return { inserted: ok, note: missing.length ? `ما لقيناش ${missing.length} (ضيفهم الأول): ${missing.slice(0, 8).join('، ')}${missing.length > 8 ? '…' : ''}` : undefined };
};

import { totals, lineTax } from './cart';
import type { Cart } from './types';
import { settle, type Payment } from './payments';
import { invoiceNo } from './sync';
export interface SaleCtx { id: string; branchId: string; warehouseId: string; shiftId?: string; device: string; shiftSeq: number; seq: number; uuid: () => string; now?: string; costs?: Record<string, number> }
/** يحوّل سلة + دفعات إلى الحمولة اللي بتتبعت للسيرفر (cx_post_sale). البيع بيخرج من المخزن، المرتجع بيدخله */
export const buildSale = (cart: Cart, pays: Payment[], ctx: SaleCtx, invoiceDiscount = 0, opts: { isReturn?: boolean; refInvoiceId?: string } = {}) => {
  if (!cart.lines.length) throw new Error('السلة فاضية');
  const t = totals(cart, invoiceDiscount); const r = settle(t.total, pays);
  if (!r.ok) throw new Error(r.error || 'الدفع غير مكتمل');
  const sign = opts.isReturn ? -1 : 1;
  return {
    id: ctx.id, branch_id: ctx.branchId, shift_id: ctx.shiftId || '', invoice_no: (opts.isReturn ? 'R-' : '') + invoiceNo(ctx.device, ctx.shiftSeq, ctx.seq),
    is_return: !!opts.isReturn, ref_invoice_id: opts.refInvoiceId || '', subtotal: t.subtotal, discount: t.discount, tax: t.tax, total: t.total, change_given: r.change,
    created_at: ctx.now || new Date().toISOString(),
    items: cart.lines.map((l) => ({ id: ctx.uuid(), product_id: l.productId, name: l.name, qty: l.qty * (l.factor || 1), unit_price: l.unitPrice, discount: l.discount, tax: lineTax(l), cost: ctx.costs?.[l.productId] ?? '' })),
    payments: pays.map((p) => ({ id: ctx.uuid(), method: p.method, amount: p.amount, ref: p.ref || '' })),
    movements: cart.lines.map((l) => ({ id: ctx.uuid(), warehouse_id: ctx.warehouseId, product_id: l.productId, qty: -sign * l.qty * (l.factor || 1), kind: opts.isReturn ? 'return' : 'sale' })),
  };
};

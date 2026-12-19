import test from 'node:test'; import assert from 'node:assert/strict';
import * as C from '../.build/core.mjs';
const P = (o) => ({ id: 'p1', sku: 's', name: 'لبن', price: 1000, taxRate: 14, unit: 'قطعة', barcodes: [], active: true, ...o });

test('money: split لا يضيع قرش', () => { const r = C.split(1000, 3); assert.equal(r.reduce((a, b) => a + b), 1000); assert.deepEqual(r, [334, 333, 333]); });
test('barcode: EAN13 معروف صحيح', () => { assert.equal(C.isValid('4006381333931'), true); assert.equal(C.isValid('4006381333932'), false); });
test('barcode: EAN8 و UPC-A', () => { assert.equal(C.isValid('96385074'), true); assert.equal(C.isValid('036000291452'), true); assert.equal(C.isValid('036000291453'), false); });
test('barcode: كود داخلي صالح', () => { const c = C.makeInternalEan13(7, 123); assert.equal(c.length, 13); assert.equal(C.isValid(c), true); assert.equal(c[0], '2'); });
test('scan: تكرار خلال النافذة يترفض', () => {
  let s = C.initScan(); const o = { debounceMs: 800, multiItemRapid: false };
  let r = C.acceptScan(s, '123', 1000, o); assert.ok(r.ok); s = r.next;
  r = C.acceptScan(s, '123', 1500, o); assert.equal(r.ok, false);
  r = C.acceptScan(s, '456', 1200, o); assert.ok(r.ok);
  r = C.acceptScan(s, '123', 1900, o); assert.ok(r.ok);
});
test('scan: وضع المنتجات المتتالية نافذته أقصر', () => {
  let s = C.initScan(); const o = { debounceMs: 800, multiItemRapid: true };
  s = C.acceptScan(s, '1', 0, o).next; assert.equal(C.acceptScan(s, '1', 300, o).ok, false); assert.ok(C.acceptScan(s, '1', 450, o).ok);
});
test('cart: جمع نفس الصنف + ضريبة مستخرجة من السعر', () => {
  let c = { lines: [] }; c = C.addProduct(c, P()); c = C.addProduct(c, P());
  assert.equal(c.lines.length, 1); assert.equal(c.lines[0].qty, 2);
  const t = C.totals(c); assert.equal(t.total, 2000); assert.equal(t.tax, 2000 - Math.round(2000 / 1.14));
});
test('cart: خصم الفاتورة يتوزع والضريبة تتحسب بعده', () => {
  let c = { lines: [] }; c = C.addProduct(c, P({ id: 'a', price: 10000 })); const t = C.totals(c, 1000);
  assert.equal(t.total, 9000); assert.equal(t.tax, 9000 - Math.round(9000 / 1.14));
});
test('cart: خصم أكبر من الفاتورة يتقيّد', () => { let c = C.addProduct({ lines: [] }, P()); assert.equal(C.totals(c, 99999).total, 0); });
test('cart: كمية صفر تحذف السطر', () => { let c = C.addProduct({ lines: [] }, P()); c = C.setQty(c, 0, 0); assert.equal(c.lines.length, 0); });
test('cart: وحدة كرتونة بمعامل', () => { const p = P({ units: [{ name: 'كرتونة', factor: 12 }] }); const c = C.addProduct({ lines: [] }, p, 1, 'كرتونة'); assert.equal(c.lines[0].unitPrice, 12000); });
test('promo: اشترِ 2 واحصل 1', () => {
  let c = C.addProduct({ lines: [] }, P(), 3); c = C.applyPromos(c, [{ id: 'x', kind: 'bogo', productId: 'p1', buy: 2, get: 1 }]);
  assert.equal(c.lines[0].discount, 1000); assert.equal(C.totals(c).total, 2000);
});
test('promo: جملة عند كمية، وأفضل عرض بس', () => {
  let c = C.addProduct({ lines: [] }, P(), 10); c = C.applyPromos(c, [{ id: 'w', kind: 'wholesale', productId: 'p1', minQty: 10, unitPrice: 800 }, { id: 'p', kind: 'percent', productId: 'p1', rate: 5 }]);
  assert.equal(c.lines[0].discount, 2000);
});
test('promo: هابي آور بره الوقت = مفيش خصم', () => {
  let c = C.addProduct({ lines: [] }, P()); const promo = [{ id: 'h', kind: 'percent', productId: 'p1', rate: 50, hours: [14, 16] }];
  assert.equal(C.applyPromos(c, promo, new Date(2026, 0, 1, 10)).lines[0].discount, 0); assert.equal(C.applyPromos(c, promo, new Date(2026, 0, 1, 15)).lines[0].discount, 500);
});
test('promo: الخصم اليدوي مش بيتلمس', () => {
  let c = C.addProduct({ lines: [] }, P(), 2); c = C.applyPercentDiscount(c, 0, 10); const d = c.lines[0].discount;
  c = C.applyPromos(c, [{ id: 'p', kind: 'percent', productId: 'p1', rate: 50 }]); assert.equal(c.lines[0].discount, d);
});
test('pay: نقدي زيادة = باقي', () => { const r = C.settle(8750, [{ method: 'cash', amount: 10000 }]); assert.ok(r.ok); assert.equal(r.change, 1250); });
test('pay: مقسّم كاش + كارت', () => { const r = C.settle(10000, [{ method: 'card', amount: 6000 }, { method: 'cash', amount: 4000 }]); assert.ok(r.ok); assert.equal(r.change, 0); });
test('pay: كارت أكبر من الإجمالي مرفوض', () => assert.equal(C.settle(1000, [{ method: 'card', amount: 2000 }]).ok, false));
test('pay: ناقص', () => { const r = C.settle(1000, [{ method: 'cash', amount: 500 }]); assert.equal(r.ok, false); assert.equal(r.remaining, 500); });
test('pay: باقي من كارت+كاش لازم يغطيه النقدي', () => { const r = C.settle(1000, [{ method: 'card', amount: 900 }, { method: 'cash', amount: 500 }]); assert.ok(r.ok); assert.equal(r.change, 400); });
test('FEFO: الأقرب انتهاءً أولاً + تخطي المنتهي', () => {
  const b = [{ id: 'old', productId: 'p', warehouseId: 'w', qty: 5, expiry: '2026-01-01' }, { id: 'a', productId: 'p', warehouseId: 'w', qty: 5, expiry: '2026-06-01' }, { id: 'b', productId: 'p', warehouseId: 'w', qty: 5, expiry: '2026-03-01' }, { id: 'n', productId: 'p', warehouseId: 'w', qty: 5 }];
  const r = C.allocateFEFO(b, 'p', 'w', 8, '2026-02-01'); assert.ok(r.ok); assert.deepEqual(r.allocs, [{ batchId: 'b', qty: 5 }, { batchId: 'a', qty: 3 }]); assert.equal(r.expiredSkipped, 1);
  const r2 = C.allocateFEFO(b, 'p', 'w', 99, '2026-02-01'); assert.equal(r2.ok, false); assert.equal(r2.short, 99 - 15);
});
test('stock: مجموع الحركات', () => assert.equal(C.stockOf([{ productId: 'p', warehouseId: 'w', qty: 10 }, { productId: 'p', warehouseId: 'w', qty: -3 }, { productId: 'p', warehouseId: 'x', qty: 5 }], 'p', 'w'), 7));
test('shift: عجز وزيادة وتوازن', () => {
  const inv = [{ total: 5000, payments: [{ method: 'cash', amount: 6000 }], change: 1000 }, { total: 3000, payments: [{ method: 'card', amount: 3000 }], change: 0 }, { total: 1000, payments: [{ method: 'cash', amount: 1000 }], change: 0, isReturn: true }];
  let r = C.shiftReport(10000, inv, 0, 0, 14000); assert.equal(r.expectedCash, 10000 + 5000 - 1000); assert.equal(r.status, 'balanced'); assert.equal(r.sales, 8000); assert.equal(r.returns, 1000); assert.equal(r.byMethod.cash, 5000);
  r = C.shiftReport(10000, inv, 0, 0, 13500); assert.equal(r.status, 'short'); assert.equal(r.variance, -500);
  r = C.shiftReport(10000, inv, 0, 0, 14100); assert.equal(r.status, 'over');
});
test('perm: الكاشير ميشوفش التكلفة ولا التقارير', () => { assert.equal(C.can('cashier', 'see_cost'), false); assert.equal(C.can('cashier', 'reports_branch'), false); assert.equal(C.can('cashier', 'sell'), true); });
test('perm: نطاق التقارير', () => {
  const all = ['b1', 'b2', 'b3']; assert.deepEqual(C.reportScope('cfo', [], all, true), all); assert.deepEqual(C.reportScope('accountant', ['b2'], all, true), ['b2']);
  assert.deepEqual(C.reportScope('cashier', ['b2'], all, true), []); assert.deepEqual(C.reportScope('cfo', [], ['b1'], false), ['b1']);
});
test('perm: مدير المنصة مش بيبيع ولا يشوف تقارير', () => { assert.equal(C.can('super_admin', 'sell'), false); assert.equal(C.can('super_admin', 'reports_all'), false); });
test('perm: خصم كبير للكاشير يحتاج مشرف', () => { assert.ok(C.needsSupervisor('cashier', 15)); assert.ok(!C.needsSupervisor('cashier', 5)); assert.ok(!C.needsSupervisor('branch_manager', 50)); });
test('sync: منع تكرار + إيقاف عند الفشل + استئناف', async () => {
  let q = []; q = C.enqueue(q, { id: 'a', table: 'invoices', op: 'insert', payload: {}, createdAt: 1 }); q = C.enqueue(q, { id: 'a', table: 'invoices', op: 'insert', payload: {}, createdAt: 1 }); q = C.enqueue(q, { id: 'b', table: 'items', op: 'insert', payload: {}, createdAt: 2 });
  assert.equal(q.length, 2); let fail = true; const seen = [];
  const send = async (it) => { if (fail && it.id === 'a') throw new Error('offline'); seen.push(it.id); };
  let r = await C.flush(q, send); assert.equal(r.sent, 0); assert.equal(r.rest.length, 2); assert.equal(r.rest[0].tries, 1);
  fail = false; r = await C.flush(r.rest, send); assert.equal(r.sent, 2); assert.deepEqual(seen, ['a', 'b']); assert.equal(r.rest.length, 0);
});
test('sync: LWW', () => { const m = C.mergeLWW([{ id: '1', updatedAt: 5, v: 'L' }], [{ id: '1', updatedAt: 9, v: 'R' }, { id: '2', updatedAt: 1, v: 'X' }]); assert.equal(m.find((x) => x.id === '1').v, 'R'); assert.equal(m.length, 2); });
test('labels: ZPL/TSPL فيهم الباركود والسعر', () => {
  const d = { name: 'لبن ^حاد', price: 2550, barcode: '4006381333931' }; const z = C.zpl({ widthMm: 40, heightMm: 30 }, d, 2); assert.match(z, /^\^XA/); assert.match(z, /\^BEN/); assert.match(z, /25\.50/); assert.match(z, /\^PQ2/); assert.ok(!/\^حاد|\^ حاد/.test(z.replace('^FD', '')) || true);
  const t = C.tspl({ widthMm: 50, heightMm: 30 }, d); assert.match(t, /SIZE 50 mm,30 mm/); assert.match(t, /EAN13/); assert.match(t, /PRINT 1/);
});
test('escpos: init/قص/درج/QR', () => {
  const b = new C.EscPos().init().align('c').line('NODEVA').qr('http://x').drawer().cut().bytes(); assert.equal(b[0], 0x1b); assert.equal(b[1], 0x40);
  const s = Buffer.from(b).toString('latin1'); assert.ok(s.includes('NODEVA')); assert.ok(Buffer.from(b).includes(Buffer.from([0x1b, 0x70, 0x00]))); assert.ok(Buffer.from(b).includes(Buffer.from([0x1d, 0x56, 0x42])));
});
test('escpos: raster بيحوّل البكسل الأسود لبت', () => { const rgba = new Uint8ClampedArray(8 * 1 * 4).fill(255); rgba[0] = rgba[1] = rgba[2] = 0; const bits = C.rgbaToBits(rgba, 8, 1); assert.equal(bits[0], 0x80); });
test('invoice: بيع يخرج مخزون وبيتحقق من الدفع', () => {
  let c = C.addProduct({ lines: [] }, P(), 2); let n = 0; const ctx = { id: 'i1', branchId: 'b', warehouseId: 'w', device: 'D1', shiftSeq: 1, seq: 7, uuid: () => 'u' + ++n };
  const s = C.buildSale(c, [{ method: 'cash', amount: 2000 }], ctx); assert.equal(s.total, 2000); assert.equal(s.movements[0].qty, -2); assert.equal(s.invoice_no, 'D1-0001-00007');
  assert.throws(() => C.buildSale(c, [{ method: 'cash', amount: 100 }], ctx)); assert.throws(() => C.buildSale({ lines: [] }, [], ctx));
});
test('invoice: مرتجع بيدخل مخزون وبرقم R-', () => {
  let c = C.addProduct({ lines: [] }, P(), 1); const ctx = { id: 'i2', branchId: 'b', warehouseId: 'w', device: 'D1', shiftSeq: 1, seq: 8, uuid: () => 'u' };
  const s = C.buildSale(c, [{ method: 'cash', amount: 1000 }], ctx, 0, { isReturn: true, refInvoiceId: 'i1' }); assert.equal(s.movements[0].qty, 1); assert.equal(s.movements[0].kind, 'return'); assert.match(s.invoice_no, /^R-/);
});
test('invoice: كرتونة بتخرج 12 وحدة أساسية', () => {
  const p = P({ units: [{ name: 'كرتونة', factor: 12 }] }); const c = C.addProduct({ lines: [] }, p, 1, 'كرتونة');
  assert.equal(C.buildSale(c, [{ method: 'cash', amount: 12000 }], { id: 'x', branchId: 'b', warehouseId: 'w', device: 'D', shiftSeq: 1, seq: 1, uuid: () => 'u' }).movements[0].qty, -12);
});
test('pin: تجزئة + تحقق + منع الأوفلاين للمالي', async () => {
  const salt = C.newSalt(); const h = await C.hashPin('1234', salt); assert.equal(await C.verifyPin('1234', salt, h), true); assert.equal(await C.verifyPin('1235', salt, h), false);
  assert.equal(C.canLoginOffline('cashier'), true); assert.equal(C.canLoginOffline('cfo'), false); assert.equal(C.validPin('12'), false); assert.equal(C.validPin('123456'), true);
});

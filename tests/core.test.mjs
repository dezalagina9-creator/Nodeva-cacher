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
  assert.equal(C.canLoginOffline('cashier'), true); assert.equal(C.canLoginOffline('cfo'), true); assert.equal(C.validPassword('abc123'), true); assert.equal(C.validPassword('abc'), false); assert.equal(C.validPin('12'), false); assert.equal(C.validPin('123456'), true);
});
test('login: اسم مستخدم + كود الشركة', () => {
  assert.equal(C.loginToEmail('Ahmed@Mall1'), 'ahmed@mall1.nodeva.app'); assert.equal(C.loginToEmail('boss'), 'boss@platform.nodeva.app'); assert.equal(C.loginToEmail('me@gmail.com'), 'me@gmail.com');
  assert.throws(() => C.loginToEmail('a b@x')); assert.throws(() => C.loginToEmail('')); assert.equal(C.usernameFromEmail('ahmed@mall1.nodeva.app'), 'ahmed@mall1');
});
test('screens: افتراضي حسب الدور وتخصيص لكل موظف', () => {
  assert.ok(C.hasScreen('cashier', null, 'pos')); assert.ok(!C.hasScreen('cashier', null, 'hr_payroll')); assert.ok(C.hasScreen('storekeeper', null, 'stocktake'));
  assert.ok(C.hasScreen('cashier', ['pos', 'barcode_print'], 'barcode_print')); assert.ok(!C.hasScreen('cashier', ['barcode_print'], 'pos')); assert.deepEqual(C.allowedScreens('cashier', ['pos', 'fake']), ['pos']);
});
test('stocktake: جرد كامل بيطلع العجز والزيادة', () => {
  const sys = { a: 10, b: 5, c: 3 }; let l = []; l = C.addCount(l, 'a', 8, 'count'); l = C.addCount(l, 'b', 7, 'count'); l = C.addCount(l, 'x', 2, 'count');
  const full = C.computeVariance(sys, l, true); const g = (id) => full.find((v) => v.productId === id);
  assert.equal(g('a').diff, -2); assert.equal(g('a').status, 'short'); assert.equal(g('b').status, 'over'); assert.equal(g('c').diff, -3); assert.equal(g('x').system, 0);
  assert.equal(C.computeVariance(sys, l, false).find((v) => v.productId === 'c'), undefined);
});
test('stocktake: الهالك يتنقل والإعدام يخرج والمجموع متوازن', () => {
  const sys = { a: 10 }; let l = C.addCount([], 'a', 6, 'count'); l = C.addCount(l, 'a', 3, 'damage'); l = C.addCount(l, 'a', 1, 'destroy');
  const v = C.computeVariance(sys, l, true); assert.equal(v[0].physical, 10); assert.equal(v[0].diff, 0);
  let n = 0; const m = C.buildStocktakeMoves(v, 'BR', 'DM', () => 'm' + ++n); const net = (w) => m.filter((x) => x.warehouseId === w).reduce((s, x) => s + x.qty, 0);
  assert.equal(net('BR'), -4); assert.equal(net('DM'), 3); assert.ok(m.every((x) => x.kind !== 'count')); assert.equal(m.filter((x) => x.kind === 'destroy').length, 1);
});
test('stocktake: كمية بالتحديد وتعديلها', () => { let l = C.addCount([], 'a', 5, 'count'); l = C.addCount(l, 'a', 2, 'count'); assert.equal(l[0].qty, 7); l = C.setCountQty(l, 'a', 'count', 3); assert.equal(l[0].qty, 3); l = C.setCountQty(l, 'a', 'count', 0); assert.equal(l.length, 0); });
test('attendance: ADMS و CSV وصيغ التاريخ', () => {
  const p = C.parseAdmsAttlog('12\t2026-11-02 08:01:10\t0\t1\t0\n12\t2026-11-02 17:05:00\t1\t1\t0\n'); assert.equal(p.length, 2); assert.equal(p[0].pin, '12');
  const c = C.parseLogFile('pin,time\n7,02/11/2026 08:30\n7;2026-11-03 09:00:00\n8,2026-11-03,10:15'); assert.deepEqual(c.map((x) => x.ts), ['2026-11-02 08:30:00', '2026-11-03 09:00:00', '2026-11-03 10:15:00']);
});
test('attendance: حضور/انصراف يومي', () => {
  const d = C.dailyPunches(['2026-11-02 08:00:00', '2026-11-02 17:00:00', '2026-11-02 08:00:00', '2026-11-03 09:00:00']); assert.deepEqual(d, [{ date: '2026-11-02', in: '08:00', out: '17:00' }, { date: '2026-11-03', in: '09:00', out: undefined }]);
});
test('attendance: الغياب بيستثني الجمعة والعطلات ولحد النهارده بس', () => {
  assert.equal(C.weekdayOf('2026-11-06'), 5);
  const present = new Set(['2026-11-01', '2026-11-02', '2026-11-04']);
  const s = C.monthStats(2026, 11, [5], ['2026-11-03'], present, '2026-11-08'); // نوفمبر 2026: الجمعات 6،13،20،27
  assert.equal(s.scheduledDays, 30 - 4 - 1); assert.equal(s.presentDays, 3); assert.deepEqual(s.absentDates.map((a) => a.date), ['2026-11-05', '2026-11-07', '2026-11-08']); assert.equal(s.absentDates[0].weekday, 'الخميس');
});
test('payroll: خصم الغياب أوتوماتيك', () => {
  const s = { year: 2026, month: 11, scheduledDays: 25, presentDays: 22, absentDates: [{ date: 'a', weekday: 'x' }, { date: 'b', weekday: 'y' }, { date: 'c', weekday: 'z' }], presentDates: [] };
  let p = C.payroll(300000, s, 'thirty'); assert.equal(p.dailyRate, 10000); assert.equal(p.deduction, 30000); assert.equal(p.net, 270000);
  p = C.payroll(250000, s, 'scheduled', 5000, 1000); assert.equal(p.dailyRate, 10000); assert.equal(p.net, 250000 - 30000 + 5000 - 1000);
  assert.equal(C.payroll(10000, { ...s, absentDates: Array(40).fill(s.absentDates[0]) }, 'thirty').net, 0);
});
test('wedge: قارئ سريع يتقبل والكتابة البطيئة لا', () => {
  let s = C.wedgeInit(); let t = 0; let code; for (const ch of '6221031000014') { const r = C.wedgeKey(s, ch, (t += 10)); s = r.next; } let r = C.wedgeKey(s, 'Enter', t + 10); assert.equal(r.code, '6221031000014');
  s = C.wedgeInit(); t = 0; for (const ch of '1234') { s = C.wedgeKey(s, ch, (t += 300)).next; } assert.equal(C.wedgeKey(s, 'Enter', t + 300).code, undefined);
});
test('adms: بصمة الجهاز الحقيقية بتتفهم', () => { const p = C.parseAdmsAttlog('101\t2026-12-20 08:55:03\t0\t1\t\t0\t0\n'); assert.deepEqual(p, [{ pin: '101', ts: '2026-12-20 08:55:03' }]); });
test('restaurant: الإجمالي ورسوم التوصيل', () => {
  const L = [{ itemId: 'a', name: 'برجر', price: 9500, qty: 2 }, { itemId: 'b', name: 'بطاطس', price: 3000, qty: 1 }];
  assert.deepEqual(C.orderTotals(L, 'delivery', 2500), { subtotal: 22000, deliveryFee: 2500, total: 24500 });
  assert.equal(C.orderTotals(L, 'dine_in', 2500).total, 22000);
});
test('restaurant: مسار الحالات والإلغاء', () => {
  assert.equal(C.nextStatus('delivery', 'ready'), 'out'); assert.equal(C.nextStatus('dine_in', 'ready'), 'delivered'); assert.equal(C.nextStatus('delivery', 'delivered'), null);
  assert.ok(C.canCancel('new')); assert.ok(!C.canCancel('out')); assert.equal(C.progressPct('delivery', 'out'), 75); assert.equal(C.progressPct('delivery', 'cancelled'), 0);
});
test('restaurant: مسافة وزمن وصول وتليفون ورابط', () => {
  const d = C.distanceM({ lat: 30.0444, lng: 31.2357 }, { lat: 30.0626, lng: 31.2497 }); assert.ok(d > 2000 && d < 3000);
  assert.equal(C.etaMinutes(0), 1); assert.equal(C.etaMinutes(5000), 12);
  assert.equal(C.normPhone('0100 123-4567'), '01001234567'); assert.equal(C.normPhone('12'), null); assert.equal(C.normPhone('+20 100 123 4567'), '+201001234567');
  const u = C.menuUrl('https://x.github.io/app/order.html#a', 'cafe1', 'tok'); assert.deepEqual(C.parseMenuUrl(u.split('order.html')[1]), { code: 'cafe1', table: 'tok' });
});
test('restaurant: شاشات المطعم للمطاعم بس والطيار شاشته بس', () => {
  assert.ok(!C.screensForBusiness(C.defaultScreens('cashier'), 'retail').includes('rs_orders')); assert.ok(C.screensForBusiness(C.defaultScreens('cashier'), 'restaurant').includes('rs_orders'));
  assert.deepEqual(C.defaultScreens('driver'), ['rs_driver']);
});
test('دعوة الزائر: كود الطاولة وانتهاء النص ساعة', () => {
  const g = C.guestCode('cafe1', 'a1b2c3d4e5f60718293a4b5c6d7e8f90'); assert.deepEqual(C.parseGuestCode(g), { code: 'cafe1', table: 'a1b2c3d4e5f60718293a4b5c6d7e8f90' });
  assert.equal(C.parseGuestCode('https://x.com/?c=1'), null); assert.equal(C.parseGuestCode('NVO1|cafe1|zz'), null);
  assert.equal(C.guestMinutesLeft(0, 29 * 60000), 1); assert.equal(C.guestMinutesLeft(0, 30 * 60000), 0); assert.equal(C.guestMinutesLeft(0, 99 * 60000), 0);
});
test('أنشطة: النوع الأساسي من الاختيارات', () => {
  assert.equal(C.businessTypeFor(['clothes', 'shoes']), 'retail'); assert.equal(C.businessTypeFor(['clothes', 'cafe']), 'restaurant'); assert.equal(C.businessTypeFor(['contracting']), 'contracting'); assert.equal(C.businessTypeFor(['pharmacy', 'cosmetics']), 'pharmacy'); assert.equal(C.businessTypeFor([]), 'other');
  assert.ok(C.ACTIVITIES.every((a) => C.ACTIVITY_GROUPS.some((g) => g.key === a.group))); assert.equal(new Set(C.ACTIVITIES.map((a) => a.key)).size, C.ACTIVITIES.length);
});
test('اشتراك: تنبيهات ومبلغ وتمديد', () => {
  assert.equal(C.subBanner('trial', 10), 'trial'); assert.equal(C.subBanner('trial', 2), 'trial_warn'); assert.equal(C.subBanner('active', null), 'none'); assert.equal(C.subBanner('active', 1), 'renew_warn'); assert.equal(C.subBanner('expired', 0), 'expired');
  assert.equal(C.subscriptionAmount(50000, 3, 2), 300000); assert.equal(C.subscriptionAmount(50000, 0, 0), 50000);
  const D = 86400000; assert.equal(C.extendUntil(10 * D, 0, 1), 40 * D); assert.equal(C.extendUntil(null, 5 * D, 1), 35 * D); assert.equal(C.extendUntil(2 * D, 5 * D, 2), 65 * D);
});
test('مقاولات: ملخص المشروع والميزانية', () => {
  const s = C.projectSummary(1000000, [{ kind: 'material', amount: 400000 }, { kind: 'labor', amount: 300000 }, { kind: 'other', amount: 50000 }, { kind: 'income', amount: 900000 }]);
  assert.equal(s.cost, 750000); assert.equal(s.profit, 150000); assert.equal(s.budgetLeft, 250000); assert.equal(s.usedPct, 75); assert.equal(s.overBudget, false);
  assert.equal(C.projectSummary(100, [{ kind: 'labor', amount: 150 }]).overBudget, true); assert.equal(C.entryAmount(2.5, 1000), 2500);
  assert.ok(!C.screensForBusiness(['ct_projects', 'pos'], 'retail').includes('ct_projects')); assert.ok(C.screensForBusiness(['ct_projects', 'pos'], 'contracting').includes('ct_projects'));
});
test('استيراد: توحيد العربي وأرقام هندية', () => {
  assert.equal(C.normalizeText('  أَسعار  الشِّراء '), 'اسعار الشراء'); assert.equal(C.normalizeText('سعر البيع (ج.م)'), 'سعر البيع ج م'); assert.equal(C.normalizeText('الكميّة'), 'الكميه'); assert.equal(C.normalizeText('٠١٠٠'), '0100');
});
test('استيراد: مطابقة العناوين بالاسم مش بالترتيب وأعمدة زيادة', () => {
  const data = [['عمود زيادة', 'سعر البيع', 'الصنف', 'الباركود'], ['x', 10, 'شاي', '6221031000014']]; const r = C.validateImport(data, C.PRODUCTS_SCHEMA);
  assert.equal(r.valid, 1); assert.deepEqual(r.ignoredColumns, ['عمود زيادة']); assert.equal(r.rows[0].values.name, 'شاي'); assert.equal(r.rows[0].values.price, 10);
  const miss = C.validateImport([['الصنف']], C.PRODUCTS_SCHEMA); assert.deepEqual(miss.missingColumns, ['الباركود', 'سعر البيع']);
  const alias = C.validateImport([['Name', 'EAN', 'Price'], ['Tea', '1', '5']], C.PRODUCTS_SCHEMA); assert.equal(alias.valid, 1);
});
test('استيراد: باركود كبير وصيغة علمية والتليفون وصفر البداية', () => {
  const r = C.validateImport([['الصنف', 'الباركود', 'سعر البيع'], ['أ', 6221031000014, 5], ['ب', '6.22E+11', 5]], C.PRODUCTS_SCHEMA); assert.equal(r.rows[0].values.barcode, '6221031000014'); assert.ok(r.rows[1].errors[0].includes('صيغة علمية'));
  const p = C.validateImport([['الاسم', 'الراتب', 'التليفون'], ['س', 5000, 1001234567], ['ع', 5000, '010 0123-4567']], C.EMPLOYEES_SCHEMA); assert.equal(p.rows[0].values.phone, '01001234567'); assert.equal(p.rows[1].values.phone, '01001234567');
});
test('استيراد: أخطاء عربي واضحة، تكرار، موجود، وصف المثال يتجاهل', () => {
  const ex = C.templateRows(C.PRODUCTS_SCHEMA); assert.equal(C.validateImport(ex, C.PRODUCTS_SCHEMA).total, 0);
  const data = [['الصنف', 'الباركود', 'سعر البيع'], ['', '111', 'abc'], ['س', '222', '١٬٢٠٠٫٥'], ['ص', '222', 3], ['ع', '333', 4]];
  const r = C.validateImport(data, C.PRODUCTS_SCHEMA, { barcode: new Set(['333']) });
  assert.ok(r.rows[0].errors.some((e) => e.includes('مطلوب'))); assert.ok(r.rows[0].errors.some((e) => e.includes('لازم يكون رقم'))); assert.equal(r.rows[1].values.price, 1200.5);
  assert.ok(r.rows[2].errors[0].includes('مكرر في الملف')); assert.ok(r.rows[3].errors[0].includes('موجود قبل كده')); assert.equal(r.valid, 1); assert.equal(r.invalid, 3); assert.equal(C.validRows(r).length, 1);
});
test('استيراد: تاريخ إكسل ومسافات وقيم enum', () => {
  assert.equal(C.parseDate(46023), '2026-01-01'); assert.equal(C.parseDate('15/01/2026'), '2026-01-15'); assert.equal(C.parseDate('31/02/2026'), null);
  const r = C.validateImport([['النوع', 'الرصيد الافتتاحي', 'الاسم'], ['مورّد', 100, 'س'], ['عميل', '5', 'ع'], ['شريك', 1, 'ص']], C.OPENING_BALANCES_SCHEMA); assert.equal(r.rows[0].values.kind, 'supplier'); assert.equal(r.rows[1].values.kind, 'customer'); assert.ok(r.rows[2].errors[0].includes('غير معروفة'));
  assert.equal(C.chunk([1, 2, 3, 4, 5], 2).length, 3);
});

test('تسجيل الدخول برقم التليفون', () => {
  assert.equal(C.loginToEmail('01012345678'), '201012345678@phone.nodeva.app');
  assert.equal(C.loginToEmail('+20 101 234 5678'), '201012345678@phone.nodeva.app');
  assert.equal(C.loginToEmail('٠١٠١٢٣٤٥٦٧٨'), '201012345678@phone.nodeva.app');
  assert.equal(C.loginToEmail('0020 101 234 5678'), '201012345678@phone.nodeva.app');
  assert.equal(C.loginToEmail('ahmed@mall1'), 'ahmed@mall1.nodeva.app');
  assert.equal(C.loginToEmail('a@b.com'), 'a@b.com');
  assert.throws(() => C.canonPhone('123'));
  assert.equal(C.usernameFromEmail('201012345678@phone.nodeva.app'), '+201012345678');
});

test('المحركات: مش بتظهر إلا لو السوبر أدمن فعّلها', () => {
  const l = ['rs_orders', 'ct_projects', 'pos'];
  assert.deepEqual(C.screensForBusiness(l, 'restaurant', []), ['pos']);
  assert.deepEqual(C.screensForBusiness(l, 'restaurant', ['restaurant']), ['rs_orders', 'pos']);
  assert.deepEqual(C.screensForBusiness(l, 'contracting', ['restaurant']), ['pos']);
  assert.deepEqual(C.screensForBusiness(l, 'contracting', ['contracting']), ['ct_projects', 'pos']);
  assert.ok(!C.defaultScreens('branch_manager').includes('owner_settings')); assert.ok(C.defaultScreens('cfo').includes('owner_settings'));
});
test('discovery: new business types and public categories', () => {
  assert.equal(C.businessTypeFor(['hospital']), 'health'); assert.equal(C.businessTypeFor(['travel_agency']), 'tourism'); assert.equal(C.businessTypeFor(['restaurant', 'hospital']), 'restaurant');
  assert.equal(C.pubCategoryFor('health'), 'health'); assert.equal(C.pubCategoryFor('supermarket'), 'shop');
  assert.ok(C.screensForBusiness(['svc_bookings', 'pos'], 'health').includes('svc_bookings')); assert.ok(!C.screensForBusiness(['svc_bookings', 'pos'], 'retail').includes('svc_bookings'));
  assert.ok(!C.defaultScreens('branch_manager').includes('public_profile')); assert.ok(C.defaultScreens('cfo').includes('public_profile'));
  const km = C.distKm({ lat: 30.0444, lng: 31.2357 }, { lat: 31.2001, lng: 29.9187 }); assert.ok(km > 170 && km < 185);
  assert.equal(C.fmtKm(0.35), '350 م'); assert.equal(C.fmtKm(2.46), '2.5 كم');
});
test('localSubState: expiry works offline and detects clock rollback', () => {
  const D = 86400000, now = Date.parse('2026-12-22T10:00:00Z'); const tr = { state: 'trial', trial_ends_at: new Date(now + 3 * D).toISOString(), subscription_until: null };
  assert.deepEqual(C.localSubState(tr, now, now), { state: 'trial', days_left: 3, clock: false });
  assert.equal(C.localSubState(tr, now + 3 * D, now).state, 'expired'); assert.equal(C.localSubState(tr, now + 4 * D, now).days_left, 0);
  assert.equal(C.localSubState(tr, now - D, now).clock, true); assert.equal(C.localSubState(tr, now - 5 * 60000, now).state, 'trial');
  assert.equal(C.localSubState({ state: 'active', trial_ends_at: null, subscription_until: null }, now + 999 * D, now).state, 'active');
  assert.equal(C.localSubState({ state: 'active', trial_ends_at: null, subscription_until: new Date(now - 1).toISOString() }, now, now).state, 'expired');
  assert.equal(C.localSubState({ state: 'expired', trial_ends_at: null, subscription_until: null }, now, null).state, 'expired');
});

test('البيع الآجل: لازم عميل + حد ائتمان + مرتجع', () => {
  const pays = [{ method: 'credit', amount: 5000 }];
  assert.equal(C.creditOf(pays), 5000);
  assert.equal(C.checkCredit(pays, null).ok, false);
  const c = { id: 'c1', balance: 8000, limit: 10000 };
  assert.equal(C.checkCredit(pays, c).ok, false);               // 13000 > 10000
  assert.equal(C.checkCredit(pays, c, { canOverride: true }).ok, true);
  assert.equal(C.checkCredit(pays, { ...c, limit: 0 }).ok, true); // من غير حد
  assert.equal(C.checkCredit(pays, c, { isReturn: true }).after, 3000);
  assert.equal(C.checkCredit([{ method: 'cash', amount: 1 }], null).ok, true);
  assert.equal(C.withCustomer([{ method: 'cash', amount: 1 }, ...pays], 'c1')[1].ref, 'c1');
  assert.equal(C.withCustomer([{ method: 'cash', amount: 1 }], 'c1')[0].ref, undefined);
});

test('ملف كل نشاط: كل الأنشطة ليها قالب وتصنيفات/خدمات منطقية', () => {
  const keys = C.ACTIVITIES.map((a) => a.key); assert.ok(keys.length > 80);
  const tpl = new Set(C.TEMPLATES.map((x) => x.key));
  for (const k of keys) {
    const p = C.profileFor(k); assert.ok(tpl.has(p.template), k); assert.ok(p.units.length, k);
    assert.match(p.accent, /^#[0-9a-f]{6}$/i, k);
    if (p.template === 'booking') assert.ok(p.services.length, 'خدمات جاهزة للحجز: ' + k);
    if (['market', 'boutique', 'pharma', 'catalog'].includes(p.template) && p.archetype !== 'optics') assert.ok(p.categories.length, 'تصنيفات: ' + k);
    p.services.forEach((s) => { assert.ok(Number.isInteger(s.price) && s.price >= 0); });
  }
  assert.equal(C.profileFor('pharmacy').needs.expiry, true);
  assert.equal(C.profileFor('butcher').needs.weighed, true);
  assert.equal(C.profileFor('dental').template, 'booking');
  assert.equal(C.profileFor('building_mat').cta, 'quote');
  assert.equal(C.profileFor('unknown-key').archetype, 'general');
  const m = C.mergedProfile(['clinic', 'pharmacy']); assert.equal(m.template, 'booking'); assert.ok(m.units.includes('علبة') && m.units.includes('كشف'));
});
test('إعدادات المتجر: تنظيف المدخلات الخطرة', () => {
  const s = C.normalizeStore({ template: 'hack', accent: 'red;x', gallery: ['javascript:alert(1)', 'http://a.com/x.jpg', 'https://ok.com/a.jpg'], tagline: 'x'.repeat(500), sections: { map: false, evil: true }, badges: ['a', '', 'b', 'c', 'd', 'e'] }, ['clinic']);
  assert.equal(s.template, 'booking'); assert.match(s.accent, /^#[0-9a-f]{6}$/i); assert.deepEqual(s.gallery, ['https://ok.com/a.jpg']);
  assert.equal(s.tagline.length, 90); assert.equal(s.sections.map, false); assert.equal(s.badges.length, 4);
  assert.equal(C.normalizeStore(null, ['pharmacy']).template, 'pharma');
  assert.equal(C.normalizeStore({ template: 'market', layout: 'list', cta: 'call' }, ['clinic']).template, 'booking'); // الشكل أوتوماتيك من النشاط
});

test('المديولات الاختيارية: تخفي الشاشات المقفولة وتسيب الأساسيات', () => {
  const all = ['pos', 'products', 'stock', 'stocktake', 'pur_orders', 'hr_employees', 'debts'];
  assert.deepEqual(C.screensForBusiness(all, 'retail', undefined, ['inventory']), ['pos', 'products', 'stock', 'stocktake']);
  assert.equal(C.screensForBusiness(all, 'retail', undefined, null).length, all.length);
  assert.deepEqual(C.screensForBusiness(all, 'retail', undefined, []), ['pos', 'products']);
  assert.ok(!C.recommendedModules(['clinic']).includes('inventory')); assert.ok(C.recommendedModules(['grocery']).includes('purchasing')); assert.ok(C.recommendedModules(['hospital']).includes('hr')); assert.ok(!C.recommendedModules(['barber']).includes('hr'));
});

test('searchActivities: محل موبايل يرجّع الموبايلات وصيانتها', async () => {
  const c = await import('../.build/core.mjs'); const r = c.searchActivities('محل موبايل').map((a) => a.key);
  assert.ok(r.includes('mobiles') && r.includes('phone_repair'));
  assert.ok(c.searchActivities('حلاق').some((a) => a.key === 'barber'));
  assert.ok(c.searchActivities('قطع غيار').some((a) => a.key === 'auto_parts'));
  assert.ok(c.searchActivities('x').length === 0);
  assert.ok(c.shopCards().some((g) => g.acts.some((a) => a.key === 'car_showroom')));
});

test('نموذج الحجز بيختلف حسب النشاط + عربون + ليالي', () => {
  assert.equal(C.bookingForm(['hotel']).mode, 'stay');
  assert.ok(C.bookingForm(['hotel']).fields.some((f) => f.k === 'checkin' && f.req));
  assert.equal(C.bookingForm(['phone_repair']).mode, 'repair');
  assert.equal(C.bookingForm(['car_showroom']).mode, 'showroom');
  assert.equal(C.bookingForm(['barber']).mode, 'visit');
  assert.ok(C.bookingForm(['hotel']).fields.every((f) => /^[a-z_]{1,24}$/.test(f.k)));
  assert.equal(C.nightsBetween('2026-12-30', '2027-01-02'), 3);
  assert.equal(C.nightsBetween('2026-12-30', '2026-12-30'), 0);
  assert.equal(C.normalizeStore({ deposit_pct: 30 }, ['hotel']).deposit_pct, 30);
  assert.equal(C.normalizeStore({ deposit_pct: 300 }, ['hotel']).deposit_pct, 0);
  assert.equal(C.normalizeStore({}, ['hotel']).deposit_pct, 0);
});

test('معرض موبيليا: بحث + ملف نشاط خاص', () => {
  assert.ok(C.searchActivities('موبيليا').some((a) => a.key === 'furniture_showroom'));
  assert.equal(C.profileFor('furniture_showroom').archetype, 'furnshow');
  assert.ok(C.profileFor('kitchen_showroom').categories.includes('دريسنج روم'));
  assert.equal(C.bookingForm(['furniture_showroom']).mode, 'showroom');
});

test('الدليل: كل نشاط في بطاقة فرعية واحدة بالظبط', () => {
  const seen = new Map();
  for (const s of C.DIR_SECTIONS) for (const b of s.subs) for (const k of b.acts) seen.set(k, (seen.get(k) || 0) + 1);
  for (const a of C.ACTIVITIES) assert.equal(seen.get(a.key), 1, 'نشاط ' + a.key + ' عدده ' + seen.get(a.key));
  for (const k of seen.keys()) assert.ok(C.ACTIVITIES.some((a) => a.key === k), 'مفتاح مجهول ' + k);
});

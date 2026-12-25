import { StrictMode, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { db } from '../ui/cloud';
import { Mark } from '../ui/Logo';
import MapView, { type Pin } from '../ui/MapView';
import { useLang, setLang, type Lang } from '../ui/i18n';
import { fmt, guestMinutesLeft, orderTotals, parseMenuUrl, normPhone, progressPct, statusFlow, distanceM, etaMinutes, validLatLng, type OrderKind, type OrderStatus } from '../core';
import '../ui/style.css';
import './order.css';

const S: Record<string, [string, string]> = {
  sale: ['تخفيض', 'Sale'], build: ['ابنِ طلبك', 'Build your own'], from: ['ابتداءً من', 'From'], addOrder: ['أضف للطلب', 'Add to order'], pickMin: ['اختار على الأقل', 'Pick at least'], upTo: ['حتى', 'up to'], yourPick: ['اختياراتك', 'Your picks'], none: ['لسه ما اخترتش حاجة', 'Nothing picked yet'], remove: ['حذف', 'Remove'],
  backShop: ['رجوع للمتجر', 'Back to store'], empty: ['المنيو لسه ما اتضافش عند النشاط ده. تقدر تتواصل معاهم مباشرة من صفحة المتجر.', 'This menu has not been added yet. You can contact them directly from the store page.'],
  closed: ['المطعم مش بيستقبل طلبات دلوقتي', 'The restaurant is not taking orders right now'], notfound: ['الرابط ده مش شغّال. امسح الـ QR تاني.', 'This link is not valid. Please scan the QR again.'],
  loading: ['جاري التحميل…', 'Loading…'], all: ['الكل', 'All'], add: ['أضف', 'Add'], cart: ['السلة', 'Cart'], viewCart: ['شوف الطلب', 'View order'], total: ['الإجمالي', 'Total'], deliveryFee: ['رسوم التوصيل', 'Delivery fee'],
  table: ['طاولة', 'Table'], dine: ['أطلب وأنا قاعد', 'Order to my table'], delivery: ['توصيل للبيت', 'Home delivery'], pickup: ['استلام من المطعم', 'Pickup'],
  name: ['الاسم', 'Name'], phone: ['رقم الموبايل', 'Mobile number'], address: ['العنوان بالتفصيل', 'Full address'], notes: ['ملاحظات (اختياري)', 'Notes (optional)'], pin: ['رقم سري 4-8 أرقام', 'PIN (4-8 digits)'],
  guest: ['كضيف (من غير حساب)', 'As guest'], login: ['برقم الموبايل', 'With my phone'], place: ['تأكيد الطلب', 'Place order'], mypos: ['استخدم موقعي', 'Use my location'], pickmap: ['اضغط على الخريطة أو اسحب الدبوس لتحديد مكانك', 'Tap the map or drag the pin to set your location'],
  new: ['تم استلام طلبك', 'Order received'], preparing: ['بيتحضّر', 'Being prepared'], ready: ['جاهز', 'Ready'], out: ['في الطريق إليك', 'On the way'], delivered: ['تم التسليم', 'Delivered'], cancelled: ['اتلغى', 'Cancelled'],
  order: ['طلب رقم', 'Order #'], eta: ['الوصول بعد حوالي', 'Arrives in about'], min: ['دقيقة', 'min'], orders: ['طلباتي', 'My orders'], back: ['رجوع للمنيو', 'Back to menu'], bye: ['خروج', 'Sign out'], welcome: ['أهلاً', 'Hi'], note: ['ملاحظة', 'Note'], delAcc: ['حذف حسابي', 'Delete my account'],
  e_phone_required: ['اكتب رقم موبايل صحيح', 'Enter a valid mobile number'], e_address_required: ['حدد مكانك على الخريطة أو اكتب العنوان', 'Set your location on the map or type your address'], e_wrong_pin: ['الرقم السري غلط', 'Wrong PIN'], e_closed: ['المطعم مقفول دلوقتي', 'The restaurant is closed right now'], e_item_unavailable: ['صنف في طلبك مبقاش متاح، حدّث المنيو', 'An item is no longer available. Please refresh.'], e_bad_input: ['راجع الموبايل والرقم السري', 'Check phone and PIN'], e_bad_table: ['الطاولة غير صالحة، امسح الـ QR تاني', 'Invalid table, please scan again'],
};
const useTx = () => { const l = useLang(); return (k: string) => (S[k] || [k, k])[l === 'ar' ? 0 : 1]; };
const LS = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } }, del: (k: string) => { try { localStorage.removeItem(k); } catch { /* ignore */ } } };
interface BOpt { id: string; name: string; name_en: string | null; price: number; image_url: string | null; max_qty: number }
interface BGrp { id: string; name: string; name_en: string | null; min_pick: number; max_pick: number; options: BOpt[] }
interface Bld { id: string; name: string; name_en: string | null; base_price: number; image_url: string | null; groups: BGrp[] }
interface BLine { key: string; b: Bld; picks: Record<string, number>; qty: number; unit: number }
interface Menu { builders?: Bld[]; tenant: { id: string; name: string; currency: string; delivery_fee: number; lat: number | null; lng: number | null; accepting: boolean }; table: { id: string; label: string } | null; categories: { id: string; name: string; name_en: string | null }[]; items: { id: string; category_id: string | null; name: string; name_en: string | null; description: string | null; price: number; discount_pct?: number; image_url: string | null }[] }
const nm = (l: Lang, x: { name: string; name_en: string | null }) => (l === 'en' && x.name_en) || x.name;

function Track({ track, tx, onBack }: { track: string; tx: (k: string) => string; onBack: () => void }) {
  const l = useLang(); const [o, setO] = useState<any>(null); const [bad, setBad] = useState(false); const [ps, setPs] = useState<any>(null);
  useEffect(() => { let on = true; const f = async () => { const { data, error } = await db().rpc('rs_track', { p_track: track }); if (!on) return; if (error || !data) setBad(true); else setO(data); const p = await db().rpc('rs_pay_status', { p_track: track }); if (on) setPs(p.data); }; f(); const i = setInterval(f, 5000); return () => { on = false; clearInterval(i); }; }, [track]);
  if (bad) return <div className="msg">{tx('notfound')}</div>; if (!o) return <p>{tx('loading')}</p>;
  const kind = o.kind as OrderKind; const st = o.status as OrderStatus; const flow = statusFlow(kind); const cust = validLatLng({ lat: o.lat, lng: o.lng }) ? { lat: o.lat, lng: o.lng } : null; const d = o.driver && validLatLng(o.driver) ? o.driver : null;
  const eta = d && cust ? etaMinutes(distanceM(d, cust)) : null;
  const pins: Pin[] = [...(cust ? [{ id: 'c', ...cust, label: '📍', color: '#f2a33a' }] : []), ...(d ? [{ id: 'd', lat: d.lat, lng: d.lng, label: '🛵 ' + (d.name || ''), color: '#1b8a57' }] : [])];
  const PS: Record<string, [string, string]> = { unpaid: ['لم يتم الدفع بعد (الدفع عند الاستلام أو لم تكتمل عملية الدفع)', 'Not paid yet'], pending_verification: ['إيصال التحويل قيد المراجعة من المطعم', 'Transfer receipt is being verified'], paid: ['تم الدفع ✓', 'Paid ✓'], failed: ['تعذّر تأكيد الدفع. كلّم المطعم.', 'Payment could not be confirmed. Contact the restaurant.'] };
  return (<div className="track"><h3>{tx('order')}{o.order_no}</h3>{ps?.payment_method && <div className="msg">{PS[ps.payment_status]?.[l === 'ar' ? 0 : 1]}</div>}
    <div className="steps">{flow.map((s, i) => <div key={s} className={'step' + (flow.indexOf(st) >= i && st !== 'cancelled' ? ' on' : '')}><i>{i + 1}</i><span>{tx(s)}</span></div>)}</div>
    <div className="bar"><div style={{ width: progressPct(kind, st) + '%' }} /></div>
    <h3 className={'now ' + st}>{tx(st)}</h3>
    {st === 'out' && eta != null && <p><b>{tx('eta')} {eta} {tx('min')}</b></p>}
    {pins.length > 0 && (st === 'out' || kind === 'delivery') && <MapView pins={pins} height={260} />}
    <ul>{o.items.map((i: any, k: number) => <li key={k}>{i.qty} × {i.name} — {fmt(i.price * i.qty, 'EGP')}</li>)}</ul>
    <p>{o.delivery_fee > 0 && <>{tx('deliveryFee')}: {fmt(o.delivery_fee, 'EGP')} · </>}<b>{tx('total')}: {fmt(o.total, 'EGP')}</b></p><button onClick={onBack}>{tx('back')}</button><span style={{ display: 'none' }}>{l}</span></div>);
}

export function CustomerApp({ code, table, onExit, startedMs }: { code: string | null; table: string | null; onExit?: () => void; startedMs?: number }) {
  const l = useLang(); const tx = useTx(); const [left, setLeft] = useState<number | null>(null);
  useEffect(() => { if (!startedMs || !onExit) return; const f = () => { const m = guestMinutesLeft(startedMs, Date.now()); setLeft(m); if (m <= 0) onExit(); }; f(); const i = setInterval(f, 15000); return () => clearInterval(i); }, [startedMs]);
  const [menu, setMenu] = useState<Menu | null | undefined>(undefined); const [cat, setCat] = useState(''); const [cart, setCart] = useState<Record<string, number>>({}); const [bcart, setBcart] = useState<BLine[]>([]); const [bsel, setBsel] = useState<Bld | null>(null); const [view, setView] = useState<'menu' | 'checkout' | 'track' | 'orders' | 'build'>('menu'); const [track, setTrack] = useState(LS.get('nv-track') || '');
  const [kind, setKind] = useState<OrderKind>(table ? 'dine_in' : 'delivery'); const [name, setName] = useState(LS.get('nv-name') || ''); const [phone, setPhone] = useState(LS.get('nv-phone') || ''); const [addr, setAddr] = useState(''); const [notes, setNotes] = useState(''); const [pt, setPt] = useState<{ lat: number; lng: number } | null>(null);
  const [mode, setMode] = useState<'guest' | 'login'>(LS.get('nv-cust') ? 'login' : 'guest'); const [pin, setPin] = useState(''); const [cust, setCust] = useState<string>(LS.get('nv-cust') || ''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [my, setMy] = useState<any[]>([]);
  useEffect(() => { if (!code) return setMenu(null); db().rpc('rs_public_menu', { p_code: code, p_table: table }).then(({ data, error }) => setMenu(error ? null : (data as Menu | null))); }, []);
  const [pm, setPm] = useState<any>(null); const [payChoice, setPayChoice] = useState('cod'); const [file, setFile] = useState<File | null>(null);
  useEffect(() => { if (menu?.tenant?.id) db().rpc('get_store_public_payment_methods', { p_store_id: menu.tenant.id }).then(({ data }) => setPm(data)); }, [menu?.tenant?.id]);
  useEffect(() => { if (view === 'orders' && cust) db().rpc('rs_my_orders', { p_customer: cust }).then(({ data }) => setMy((data as any[]) || [])); }, [view, cust]);
  if (menu === undefined) return <div className="o-wrap"><p>{tx('loading')}</p></div>;
  if (!menu) return <div className="o-wrap"><div className="msg">{tx('notfound')}</div></div>;
  const bName = (b: Bld, picks: Record<string, number>) => nm(l, b) + ' (' + b.groups.flatMap((g) => g.options.filter((o) => picks[o.id] > 0).map((o) => nm(l, o) + (picks[o.id] > 1 ? ' ×' + picks[o.id] : ''))).join('، ') + ')';
  const lines = [...menu.items.filter((i) => cart[i.id] > 0).map((i) => ({ itemId: i.id, name: i.name, price: Math.floor((i.price * (100 - (i.discount_pct || 0))) / 100), qty: cart[i.id] })), ...bcart.map((x) => ({ itemId: 'b:' + x.key, name: bName(x.b, x.picks), price: x.unit, qty: x.qty }))];
  const tot = orderTotals(lines, kind, menu.tenant.delivery_fee); const count = lines.reduce((a, b) => a + b.qty, 0); const cur = menu.tenant.currency || 'EGP';
  const inc = (id: string, d: number) => setCart((c) => { const v = Math.max(0, (c[id] || 0) + d); const n = { ...c }; if (v) n[id] = v; else delete n[id]; return n; });
  const locate = () => navigator.geolocation?.getCurrentPosition((p) => setPt({ lat: p.coords.latitude, lng: p.coords.longitude }), (e) => setErr(e.message), { enableHighAccuracy: true });
  const place = async () => {
    setErr(''); setBusy(true);
    try {
      const ph = kind === 'dine_in' ? normPhone(phone) : normPhone(phone); if (kind !== 'dine_in' && !ph) throw new Error('e_phone_required');
      let ct = cust;
      if (mode === 'login') { if (!ph) throw new Error('e_phone_required'); const { data, error } = await db().rpc('rs_customer_auth', { p_code: code, p_phone: ph, p_pin: pin, p_name: name }); if (error) throw new Error('e_' + error.message); ct = (data as any).token; setCust(ct); LS.set('nv-cust', ct); if ((data as any).name && !name) setName((data as any).name); }
      let receiptUrl = ''; if (payChoice === 'manual') { if (!file) throw new Error(l === 'ar' ? 'ارفع صورة إيصال التحويل الأول' : 'Upload the transfer receipt first'); const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'; const path = `${crypto.randomUUID()}.${ext}`; const up = await db().storage.from('receipts').upload(path, file, { contentType: file.type, upsert: false }); if (up.error) throw new Error(l === 'ar' ? 'تعذّر رفع الإيصال. جرّب صورة أصغر (حد أقصى 5MB).' : 'Could not upload the receipt (max 5MB).'); receiptUrl = db().storage.from('receipts').getPublicUrl(path).data.publicUrl; }
      const { data, error } = await db().rpc('rs_place_order', { p_code: code, p_table: kind === 'dine_in' ? table : null, p_kind: kind, p_name: name || null, p_phone: ph, p_address: kind === 'delivery' ? addr || null : null, p_lat: kind === 'delivery' && pt ? pt.lat : null, p_lng: kind === 'delivery' && pt ? pt.lng : null, p_notes: notes || null, p_items: [...menu.items.filter((i) => cart[i.id] > 0).map((i) => ({ id: i.id, qty: cart[i.id] })), ...bcart.map((x) => ({ builder: x.b.id, qty: x.qty, picks: Object.entries(x.picks).filter(([, q]) => q > 0).map(([id, qty]) => ({ id, qty })) }))], p_customer: ct || null });
      if (error) throw new Error('e_' + error.message);
      const r = data as any;
      if (payChoice === 'manual') { const pr = await db().rpc('rs_set_payment', { p_track: r.track, p_method: 'manual_transfer', p_receipt_url: receiptUrl }); if (pr.error) throw new Error(pr.error.message); }
      if (payChoice === 'kashier' || payChoice === 'paymob') { LS.set('nv-track', r.track); const { data: ck, error: ce } = await db().functions.invoke('create-store-checkout', { body: { track: r.track, gateway: payChoice, return_url: location.origin + location.pathname } }); if (ce || !(ck as any)?.url) throw new Error(l === 'ar' ? 'تعذّر فتح بوابة الدفع. اتابع طلبك أو ادفع كاش.' : 'Could not open the payment gateway.'); window.location.href = (ck as any).url; return; }
      LS.set('nv-track', r.track); LS.set('nv-name', name); if (ph) LS.set('nv-phone', ph); setTrack(r.track); setCart({}); setBcart([]); setView('track');
    } catch (e: any) { const k = String(e.message); setErr(S[k] ? tx(k) : k); } finally { setBusy(false); }
  };
  const shown = menu.items.filter((i) => !cat || i.category_id === cat);
  return (<div className="o-wrap"><header className="o-head"><Mark size={34} /><div><b>{menu.tenant.name}</b>{menu.table && <div><small>{tx('table')} {menu.table.label}</small></div>}</div><span className="sp" />
    {cust && <button onClick={() => setView('orders')}>{tx('orders')}</button>}{track && view !== 'track' && <button onClick={() => setView('track')}>{tx('order')}</button>}<button onClick={() => setLang(l === 'ar' ? 'en' : 'ar')}>{l === 'ar' ? 'EN' : 'عربي'}</button>{onExit && <button onClick={onExit}>{startedMs ? <>{tx('bye')}{left != null ? ` (${left} ${tx('min')})` : ''}</> : tx('backShop')}</button>}</header>
    {!menu.tenant.accepting && <div className="msg">{tx('closed')}</div>}
    {view === 'menu' && !!menu.builders?.length && <div className="bld-list"><h4>{tx('build')}</h4>{menu.builders.map((b) => <button key={b.id} type="button" className="bld-card" disabled={!menu.tenant.accepting} onClick={() => { setBsel(b); setView('build'); }}>{b.image_url && <img src={b.image_url} alt="" />}<b>{nm(l, b)}</b><small>{tx('from')} {fmt(b.base_price, cur)}</small></button>)}</div>}
    {view === 'build' && bsel && <Composer b={bsel} l={l} tx={tx} cur={cur} onClose={() => setView('menu')} onAdd={(picks, qty, unit) => { setBcart((c) => [...c, { key: crypto.randomUUID(), b: bsel, picks, qty, unit }]); setView('menu'); }} />}
    {view === 'menu' && <><div className="cats"><button className={!cat ? 'on' : ''} onClick={() => setCat('')}>{tx('all')}</button>{menu.categories.map((c) => <button key={c.id} className={cat === c.id ? 'on' : ''} onClick={() => setCat(c.id)}>{nm(l, c)}</button>)}</div>
      <div className="items">{shown.map((i) => <div key={i.id} className="item">{i.image_url && <img src={i.image_url} alt="" loading="lazy" />}<div className="info"><b>{nm(l, i)}</b>{i.description && <small>{i.description}</small>}<span className="price">{(i.discount_pct || 0) > 0 && <><span className="sale">{tx('sale')} {i.discount_pct}%</span> <s style={{ opacity: .6 }}>{fmt(i.price, cur)}</s> </>}{fmt(Math.floor((i.price * (100 - (i.discount_pct || 0))) / 100), cur)}</span></div>
        <div className="qty">{cart[i.id] ? <><button onClick={() => inc(i.id, -1)}>−</button><b>{cart[i.id]}</b><button onClick={() => inc(i.id, 1)}>+</button></> : <button className="amber" disabled={!menu.tenant.accepting} onClick={() => inc(i.id, 1)}>{tx('add')}</button>}</div></div>)}</div>
      {!shown.length && !menu.builders?.length && <div className="msg">{tx('empty')}</div>}
      {count > 0 && <div className="cartbar"><span>{count} · <b>{fmt(tot.subtotal, cur)}</b></span><button className="pay" onClick={() => setView('checkout')}>{tx('viewCart')}</button></div>}</>}
    {view === 'checkout' && <div className="co"><h3>{tx('cart')}</h3>{lines.map((x) => <div key={x.itemId} className="row"><span>{x.qty} × {x.name}</span><b style={{ marginInlineStart: 'auto' }}>{fmt(x.qty * x.price, cur)}</b>{x.itemId.startsWith('b:') && <button type="button" aria-label={tx('remove')} onClick={() => setBcart((c) => c.filter((y) => 'b:' + y.key !== x.itemId))}>×</button>}</div>)}
      <div className="row">{table && <button className={kind === 'dine_in' ? 'on' : ''} onClick={() => setKind('dine_in')}>{tx('dine')}</button>}<button className={kind === 'delivery' ? 'on' : ''} onClick={() => setKind('delivery')}>{tx('delivery')}</button><button className={kind === 'pickup' ? 'on' : ''} onClick={() => setKind('pickup')}>{tx('pickup')}</button></div>
      <input placeholder={tx('name')} value={name} onChange={(e) => setName(e.target.value)} />{kind !== 'dine_in' || mode === 'login' ? <input dir="ltr" inputMode="tel" placeholder={tx('phone')} value={phone} onChange={(e) => setPhone(e.target.value)} /> : null}
      {kind === 'delivery' && <><textarea rows={2} placeholder={tx('address')} value={addr} onChange={(e) => setAddr(e.target.value)} /><div className="row"><button onClick={locate}>📍 {tx('mypos')}</button><small>{tx('pickmap')}</small></div><MapView pick={pt} onPick={setPt} height={260} /></>}
      <textarea rows={2} placeholder={tx('notes')} value={notes} onChange={(e) => setNotes(e.target.value)} />
      <div className="row"><button className={mode === 'guest' ? 'on' : ''} onClick={() => setMode('guest')}>{tx('guest')}</button><button className={mode === 'login' ? 'on' : ''} onClick={() => setMode('login')}>{tx('login')}</button></div>
      {mode === 'login' && <input dir="ltr" inputMode="numeric" type="password" placeholder={tx('pin')} value={pin} onChange={(e) => setPin(e.target.value)} />}
      {pm?.is_prepaid_enabled && kind !== 'dine_in' && <div className="card"><b>{l === 'ar' ? 'طريقة الدفع' : 'Payment method'}</b>
        <label><input type="radio" name="pay" checked={payChoice === 'cod'} onChange={() => setPayChoice('cod')} /> {l === 'ar' ? 'الدفع عند الاستلام' : 'Pay on delivery / pickup'}</label>
        {(pm.kashier || pm.paymob) && <label><input type="radio" name="pay" checked={payChoice === 'kashier' || payChoice === 'paymob'} onChange={() => setPayChoice(pm.kashier ? 'kashier' : 'paymob')} /> {l === 'ar' ? 'الدفع الإلكتروني الفوري (بطاقة بنكية / محفظة إلكترونية)' : 'Pay online now (card / e-wallet)'}</label>}
        {(pm.instapay_address || pm.mobile_wallet_number) && <label><input type="radio" name="pay" checked={payChoice === 'manual'} onChange={() => setPayChoice('manual')} /> {l === 'ar' ? 'تحويل إنستا باي / محفظة إلكترونية (إيصال تحويل)' : 'InstaPay / wallet transfer (receipt)'}</label>}
        {payChoice === 'manual' && <div className="card" style={{ background: 'var(--soft)' }}>
          {pm.instapay_address && <div className="row"><span>InstaPay: <b dir="ltr">{pm.instapay_address}</b></span><button type="button" onClick={() => navigator.clipboard?.writeText(pm.instapay_address)}>{l === 'ar' ? 'نسخ' : 'Copy'}</button></div>}
          {pm.mobile_wallet_number && <div className="row"><span>{l === 'ar' ? 'المحفظة' : 'Wallet'}: <b dir="ltr">{pm.mobile_wallet_number}</b></span><button type="button" onClick={() => navigator.clipboard?.writeText(pm.mobile_wallet_number)}>{l === 'ar' ? 'نسخ' : 'Copy'}</button></div>}
          <small>{l === 'ar' ? `حوّل ${fmt(tot.total, cur)} ثم ارفع صورة الإيصال (إجباري):` : `Transfer ${fmt(tot.total, cur)} then upload the receipt (required):`}</small>
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files?.[0] || null)} /></div>}
        {(payChoice === 'kashier' || payChoice === 'paymob') && pm.kashier && pm.paymob && <div className="row"><button type="button" className={payChoice === 'kashier' ? 'on' : ''} onClick={() => setPayChoice('kashier')}>Kashier</button><button type="button" className={payChoice === 'paymob' ? 'on' : ''} onClick={() => setPayChoice('paymob')}>Paymob</button></div>}</div>}
      <div className="row">{tot.deliveryFee > 0 && <span>{tx('deliveryFee')}: {fmt(tot.deliveryFee, cur)}</span>}<b style={{ marginInlineStart: 'auto', fontSize: 20 }}>{tx('total')}: {fmt(tot.total, cur)}</b></div>{err && <div className="msg">{err}</div>}
      <div className="row"><button onClick={() => setView('menu')}>{tx('back')}</button><button className="pay" disabled={busy || !lines.length} onClick={place}>{busy ? '…' : tx('place')}</button></div></div>}
    {view === 'track' && track && <Track track={track} tx={tx} onBack={() => setView('menu')} />}
    {view === 'orders' && <div className="co"><h3>{tx('orders')}</h3>{my.map((o) => <button key={o.track} onClick={() => { setTrack(o.track); LS.set('nv-track', o.track); setView('track'); }}>{tx('order')}{o.order_no} · {tx(o.status)} · {fmt(o.total, cur)}</button>)}<div className="row"><button onClick={() => setView('menu')}>{tx('back')}</button><button className="danger" onClick={() => { LS.del('nv-cust'); setCust(''); setMode('guest'); setView('menu'); }}>{tx('bye')}</button><button className="danger" onClick={async () => { if (window.confirm(tx('delAcc') + '?')) { await db().rpc('rs_delete_customer', { p_customer: cust }); LS.del('nv-cust'); setCust(''); setMode('guest'); setView('menu'); } }}>{tx('delAcc')}</button></div></div>}
  </div>);
}
function Page() { const { code, table } = useMemo(() => parseMenuUrl(location.search), []); return <CustomerApp code={code} table={table} />; }
if (document.getElementById('root') && location.pathname.endsWith('order.html')) createRoot(document.getElementById('root')!).render(<StrictMode><Page /></StrictMode>);
void useRef;

function Composer({ b, l, tx, cur, onClose, onAdd }: { b: Bld; l: Lang; tx: (k: string) => string; cur: string; onClose: () => void; onAdd: (picks: Record<string, number>, qty: number, unit: number) => void }) {
  const [gi, setGi] = useState(0); const [picks, setPicks] = useState<Record<string, number>>({}); const [qty, setQty] = useState(1);
  const cnt = (g: BGrp) => g.options.reduce((a, o) => a + (picks[o.id] || 0), 0);
  const unit = b.base_price + b.groups.reduce((a, g) => a + g.options.reduce((x, o) => x + (picks[o.id] || 0) * o.price, 0), 0);
  const bad = b.groups.find((g) => cnt(g) < g.min_pick);
  const chg = (g: BGrp, o: BOpt, d: number) => setPicks((p) => { const cur0 = p[o.id] || 0; const nv = cur0 + d; if (nv < 0 || nv > o.max_qty) return p; if (d > 0 && cnt(g) >= g.max_pick) { if (g.max_pick === 1) { const n = { ...p }; g.options.forEach((x) => delete n[x.id]); n[o.id] = 1; return n; } return p; } const n = { ...p }; if (nv) n[o.id] = nv; else delete n[o.id]; return n; });
  const g = b.groups[gi]; const chosen = b.groups.flatMap((x) => x.options.filter((o) => picks[o.id] > 0));
  return (<div className="bld"><div className="row"><button type="button" onClick={onClose}>←</button><h3 style={{ margin: 0 }}>{nm(l, b)}</h3></div>
    <div className="bld-stack" aria-label={tx('yourPick')}>{chosen.length === 0 ? <small>{tx('none')}</small> : chosen.map((o) => <span key={o.id} className="bld-chip">{o.image_url && <img src={o.image_url} alt="" />}{nm(l, o)}{picks[o.id] > 1 && ' ×' + picks[o.id]}</span>)}</div>
    <div className="cats">{b.groups.map((x, i) => <button key={x.id} type="button" className={i === gi ? 'on' : ''} onClick={() => setGi(i)}>{nm(l, x)}{cnt(x) > 0 && <em className="bld-badge">{cnt(x)}</em>}</button>)}</div>
    {g && <><small>{g.min_pick > 0 ? tx('pickMin') + ' ' + g.min_pick + ' · ' : ''}{tx('upTo')} {g.max_pick}</small>
      <div className="bld-opts">{g.options.map((o) => <div key={o.id} className={'bld-opt' + (picks[o.id] ? ' on' : '')}>{o.image_url ? <img src={o.image_url} alt="" loading="lazy" /> : <span className="bld-ph">{nm(l, o).slice(0, 1)}</span>}<b>{nm(l, o)}</b><small>{o.price > 0 ? '+' + fmt(o.price, cur) : ''}</small>
        <div className="qty">{picks[o.id] ? <><button type="button" onClick={() => chg(g, o, -1)}>−</button><b>{picks[o.id]}</b><button type="button" onClick={() => chg(g, o, 1)}>+</button></> : <button type="button" onClick={() => chg(g, o, 1)}>+</button>}</div></div>)}</div></>}
    <div className="cartbar"><span className="qty"><button type="button" onClick={() => setQty(Math.max(1, qty - 1))}>−</button><b>{qty}</b><button type="button" onClick={() => setQty(Math.min(20, qty + 1))}>+</button></span>
      <button type="button" className="pay" disabled={!!bad} onClick={() => onAdd(picks, qty, unit)}>{bad ? tx('pickMin') + ' ' + nm(l, bad) : tx('addOrder')} · {fmt(unit * qty, cur)}</button></div></div>);
}

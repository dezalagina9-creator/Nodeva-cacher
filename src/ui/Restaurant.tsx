import BuilderAdmin from './BuilderAdmin';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fmt, toMinor, nextStatus, canCancel, distanceM, etaMinutes, validLatLng, menuUrl, guestCode, statusFlow, type OrderKind, type OrderStatus } from '../core';
import { db } from './cloud';
import type { Ctx } from './session';
import MapView, { type Pin } from './MapView';
import Qr, { qrSvg } from './Qr';
import { useT, ST_AR, KIND_AR } from './i18n';
export const ORDER_URL = 'https://dezalagina9-creator.github.io/Nodeva-cacher/order.html';
type Screen = 'rs_orders' | 'rs_menu' | 'rs_tables' | 'rs_delivery' | 'rs_driver';
interface Item { id: string; name: string; qty: number; price: number; note: string | null }
interface Order { id: string; order_no: number; kind: OrderKind; status: OrderStatus; table_id: string | null; customer_name: string | null; phone: string | null; address: string | null; lat: number | null; lng: number | null; notes: string | null; subtotal: number; delivery_fee: number; total: number; driver_id: string | null; created_at: string; rest_order_items: Item[] }
interface Drv { user_id: string; full_name: string | null; lat: number | null; lng: number | null; pos_at: string | null }
const beep = () => { try { const a = new AudioContext(); const o = a.createOscillator(); const g = a.createGain(); o.connect(g); g.connect(a.destination); o.frequency.value = 880; g.gain.value = 0.2; o.start(); setTimeout(() => { o.stop(); a.close(); }, 350); } catch { /* sound blocked */ } };
const errMsg = (e: any) => ({ bad_transition: 'الحالة دي مش متاحة للطلب', not_yours: 'الطلب ده مش بتاعك', forbidden: 'مش مسموح' } as Record<string, string>)[e?.message] || e?.message || String(e);
/** بيجيب الطلبات ويحدّثها كل 4 ثواني، وبيرنّ لما يوصل طلب جديد */
function useOrders(sound: boolean) {
  const [orders, setOrders] = useState<Order[]>([]); const [err, setErr] = useState(''); const seen = useRef<Set<string> | null>(null);
  const load = useCallback(async () => {
    const since = new Date(Date.now() - 18 * 3600e3).toISOString();
    const { data, error } = await db().from('rest_orders').select('*, rest_order_items(*)').gte('created_at', since).order('created_at', { ascending: false }).limit(200);
    if (error) return setErr(error.message); setErr('');
    const list = (data || []) as Order[]; const ids = new Set(list.map((o) => o.id));
    if (seen.current && sound && list.some((o) => o.status === 'new' && !seen.current!.has(o.id))) beep();
    seen.current = ids; setOrders(list);
  }, [sound]);
  useEffect(() => { load(); const i = setInterval(load, 4000); return () => clearInterval(i); }, [load]);
  return { orders, err, reload: load };
}
const useDrivers = () => { const [d, setD] = useState<Drv[]>([]); const load = useCallback(async () => { const { data } = await db().rpc('rs_drivers'); setD((data || []) as Drv[]); }, []); useEffect(() => { load(); const i = setInterval(load, 8000); return () => clearInterval(i); }, [load]); return d; };
function PayVerify({ o }: { o: { id: string; receipt_image_url: string | null; total: number } }) { const [m, setM] = useState(''); const go = async (ok: boolean) => { const { error } = await db().rpc('rs_verify_payment', { p_order: o.id, p_ok: ok }); setM(error ? error.message : ok ? 'تم التأكيد' : 'تم الرفض'); }; return (<span>{o.receipt_image_url && <a href={o.receipt_image_url} target="_blank" rel="noreferrer">شوف الإيصال</a>} <button type="button" onClick={() => go(true)}>تأكيد الدفع</button> <button type="button" onClick={() => go(false)}>رفض</button> {m && <small>{m}</small>}</span>); }
const setStatus = async (id: string, s: OrderStatus) => { const { error } = await db().rpc('rs_set_status', { p_order: id, p_status: s }); return error ? errMsg(error) : ''; };
const Chip = ({ s }: { s: OrderStatus }) => { const t = useT(); return <span className={'chip ' + s}>{t(ST_AR[s])}</span>; };
const OrderTile = ({ o, tables, drivers, cur, act, assign }: { o: Order; tables: Record<string, string>; drivers: Drv[]; cur: string; act: (id: string, s: OrderStatus) => void; assign: (id: string, d: string) => void }) => {
  const t = useT(); const nx = nextStatus(o.kind, o.status); const mins = Math.round((Date.now() - new Date(o.created_at).getTime()) / 60000);
  const label: Record<string, string> = { preparing: 'ابدأ التحضير', ready: 'جاهز', out: 'خرج للتوصيل', delivered: o.kind === 'delivery' ? 'اتسلّم' : 'اتقدّم' };
  return (<div className={'tile' + (o.status === 'new' ? ' fresh' : '')}>
    <div className="row"><b>#{o.order_no}</b><span className="chip">{t(KIND_AR[o.kind])}{o.table_id && tables[o.table_id] ? ' · ' + tables[o.table_id] : ''}</span><Chip s={o.status} />{(o as any).payment_method && <span className={'chip ' + ((o as any).payment_status === 'paid' ? 'ready' : (o as any).payment_status === 'failed' ? 'cancelled' : 'new')}>{(o as any).payment_status === 'paid' ? 'مدفوع' : (o as any).payment_status === 'pending_verification' ? 'إيصال للمراجعة' : (o as any).payment_status === 'failed' ? 'دفع مرفوض' : 'في انتظار الدفع'}</span>}{(o as any).payment_status === 'pending_verification' && <PayVerify o={o as any} />}<small style={{ marginInlineStart: 'auto' }}>{mins} د</small></div>
    {o.customer_name && <div>{o.customer_name} {o.phone && <span dir="ltr">{o.phone}</span>}</div>}{o.address && <div>{o.address}</div>}
    <ul style={{ margin: 0, paddingInlineStart: 18 }}>{o.rest_order_items.map((i) => <li key={i.id}>{i.qty} × {i.name}{i.note ? ` (${i.note})` : ''}</li>)}</ul>
    {o.notes && <div className="msg">{o.notes}</div>}
    <div className="row"><b>{fmt(o.total, cur)}</b>{o.delivery_fee > 0 && <small>({t('توصيل')} {fmt(o.delivery_fee, cur)})</small>}</div>
    {o.kind === 'delivery' && o.status !== 'delivered' && o.status !== 'cancelled' && <select value={o.driver_id || ''} onChange={(e) => assign(o.id, e.target.value)}><option value="">— الطيار —</option>{drivers.map((d) => <option key={d.user_id} value={d.user_id}>{d.full_name}</option>)}</select>}
    <div className="row">{nx && nx !== 'out' && <button className="pay" onClick={() => act(o.id, nx)}>{label[nx]}</button>}{nx === 'out' && <button className="pay" onClick={() => act(o.id, nx)}>{label.out}</button>}{canCancel(o.status) && <button className="danger" onClick={() => act(o.id, 'cancelled')}>إلغاء</button>}</div></div>);
};
function Orders({ ctx }: { ctx: Ctx }) {
  const t = useT(); const { orders, err, reload } = useOrders(true); const drivers = useDrivers(); const [msg, setMsg] = useState(''); const [tables, setTables] = useState<Record<string, string>>({}); const [f, setF] = useState<'live' | 'done'>('live');
  useEffect(() => { db().from('dining_tables').select('id,label').then(({ data }) => setTables(Object.fromEntries((data || []).map((x: any) => [x.id, x.label])))); }, []);
  const act = async (id: string, s: OrderStatus) => { setMsg(await setStatus(id, s)); reload(); };
  const assign = async (id: string, d: string) => { const { error } = await db().rpc('rs_assign_driver', { p_order: id, p_driver: d || null }); setMsg(error ? errMsg(error) : ''); reload(); };
  const live = orders.filter((o) => o.status !== 'delivered' && o.status !== 'cancelled'); const done = orders.filter((o) => o.status === 'delivered' || o.status === 'cancelled');
  const cols: OrderStatus[] = ['new', 'preparing', 'ready', 'out'];
  return (<div className="pos"><div className="row"><button className={f === 'live' ? 'on' : ''} onClick={() => setF('live')}>الجارية ({live.length})</button><button className={f === 'done' ? 'on' : ''} onClick={() => setF('done')}>المنتهية ({done.length})</button></div>
    {(err || msg) && <div className="msg">{err || msg}</div>}
    {f === 'live' ? (live.length ? cols.map((c) => { const l = live.filter((o) => o.status === c); return l.length ? <div key={c}><h3><Chip s={c} /> {l.length}</h3><div className="grid">{l.map((o) => <OrderTile key={o.id} o={o} tables={tables} drivers={drivers} cur={ctx.currency} act={act} assign={assign} />)}</div></div> : null; }) : <div className="card">مفيش طلبات دلوقتي. الشاشة بتتحدّث لوحدها وهترنّ لما يوصل طلب.</div>)
      : <div className="grid">{done.map((o) => <OrderTile key={o.id} o={o} tables={tables} drivers={drivers} cur={ctx.currency} act={act} assign={assign} />)}</div>}
    <small>{t('الطلبات والمطبخ')}</small></div>);
}
function Menu({ ctx }: { ctx: Ctx }) {
  const [cats, setCats] = useState<any[]>([]); const [items, setItems] = useState<any[]>([]); const [msg, setMsg] = useState('');
  const [cn, setCn] = useState(''); const [cne, setCne] = useState(''); const [n, setN] = useState(''); const [ne, setNe] = useState(''); const [pr, setPr] = useState(''); const [cat, setCat] = useState(''); const [ds, setDs] = useState(''); const [img, setImg] = useState('');
  const load = async () => { setCats((await db().from('menu_categories').select('*').order('sort').order('name')).data || []); setItems((await db().from('menu_items').select('*').order('sort').order('name')).data || []); };
  useEffect(() => { load(); }, []);
  const ok = (r: any) => { if (r.error) setMsg(r.error.message); else setMsg(''); load(); };
  return (<div className="pos"><div className="card"><h3>الأقسام</h3><div className="row"><input placeholder="اسم القسم" value={cn} onChange={(e) => setCn(e.target.value)} /><input dir="ltr" placeholder="Name (EN)" value={cne} onChange={(e) => setCne(e.target.value)} /><button disabled={!cn.trim()} onClick={async () => { ok(await db().from('menu_categories').insert({ tenant_id: ctx.profile.tenant_id, name: cn.trim(), name_en: cne.trim() || null, sort: cats.length })); setCn(''); setCne(''); }}>إضافة قسم</button></div>
    <div className="row">{cats.map((c) => <span key={c.id} className="chip">{c.name} <small onClick={async () => confirmDel(c.name) && ok(await db().from('menu_categories').delete().eq('id', c.id))}>✕</small></span>)}</div></div>
    <div className="card"><h3>صنف جديد</h3><div className="row"><input placeholder="اسم الصنف" value={n} onChange={(e) => setN(e.target.value)} /><input dir="ltr" placeholder="Name (EN)" value={ne} onChange={(e) => setNe(e.target.value)} /><input inputMode="decimal" style={{ width: 100 }} placeholder="السعر" value={pr} onChange={(e) => setPr(e.target.value)} /><select value={cat} onChange={(e) => setCat(e.target.value)}><option value="">بدون قسم</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
      <div className="row"><input style={{ flex: 1 }} placeholder="وصف قصير (اختياري)" value={ds} onChange={(e) => setDs(e.target.value)} /><input dir="ltr" style={{ flex: 1 }} placeholder="رابط صورة (اختياري)" value={img} onChange={(e) => setImg(e.target.value)} /></div>
      <button className="pay" disabled={!n.trim() || !(Number(pr) >= 0) || pr === ''} onClick={async () => { ok(await db().from('menu_items').insert({ tenant_id: ctx.profile.tenant_id, category_id: cat || null, name: n.trim(), name_en: ne.trim() || null, description: ds.trim() || null, image_url: img.trim() || null, price: toMinor(pr), sort: items.length })); setN(''); setNe(''); setPr(''); setDs(''); setImg(''); }}>إضافة للمنيو</button>{msg && <div className="msg">{msg}</div>}</div>
    <table><thead><tr><th>الصنف</th><th>القسم</th><th>السعر</th><th>متاح</th><th /></tr></thead><tbody>{items.map((i) => <tr key={i.id}><td>{i.name}{i.name_en && <small> / {i.name_en}</small>}</td><td>{cats.find((c) => c.id === i.category_id)?.name || '—'}</td><td>{fmt(i.price, ctx.currency)}</td><td><input type="checkbox" checked={i.is_available} onChange={async (e) => ok(await db().from('menu_items').update({ is_available: e.target.checked }).eq('id', i.id))} /></td><td><button className="danger" onClick={async () => confirmDel(i.name) && ok(await db().from('menu_items').delete().eq('id', i.id))}>حذف</button></td></tr>)}</tbody></table>
    {!items.length && <div className="card">المنيو فاضي. ضيف أقسام وأصناف وتظهر للعملاء فوراً.</div>}<BuilderAdmin ctx={ctx} /></div>);
}
const confirmDel = (n: string) => window.confirm('حذف ' + n + '؟');
function Tables({ ctx }: { ctx: Ctx }) {
  const [tb, setTb] = useState<any[]>([]); const [label, setLabel] = useState(''); const [count, setCount] = useState('1'); const [msg, setMsg] = useState('');
  const code = ctx.tenantCode || '';
  const load = async () => setTb((await db().from('dining_tables').select('*').order('label')).data || []); useEffect(() => { load(); }, []);
  const add = async () => { const n = Math.max(1, Math.min(60, Number(count) || 1)); const br = ctx.branches[0]?.id || null; const rows = Array.from({ length: n }, (_, i) => ({ tenant_id: ctx.profile.tenant_id, branch_id: br, label: n === 1 ? label.trim() : `${label.trim() || 'T'}${i + 1}` })); const { error } = await db().from('dining_tables').insert(rows); setMsg(error ? error.message : ''); setLabel(''); load(); };
  const printAll = () => { const w = window.open('', '_blank'); if (!w) return setMsg('المتصفح منع نافذة الطباعة'); w.document.write(`<html dir="rtl"><body style="font-family:sans-serif;display:grid;grid-template-columns:repeat(3,1fr);gap:16px">${tb.map((x) => `<div style="text-align:center;border:1px solid #999;padding:10px;page-break-inside:avoid">${qrSvg(guestCode(code, x.token), 180)}<h2 style="margin:4px">طاولة ${x.label}</h2><div>افتح برنامج نوديفا ون ← دخول كزائر ← امسح الكود</div></div>`).join('')}</body></html>`); w.document.close(); w.print(); };
  return (<div className="pos"><div className="card"><h3>الطاولات و QR</h3><p>كل طاولة ليها QR دعوة زائر. العميل (منزّل البرنامج) يضغط "دخول كزائر" في شاشة الدخول ويمسح QR طاولته، فتفتح له قايمة المطعم ويطلب وهو قاعد، وبعد 30 دقيقة يخرج لوحده. الطلب يوصل شاشة الطلبات والمطبخ.</p>
    <div className="row"><input placeholder="اسم/رقم الطاولة أو البادئة (مثال: T)" value={label} onChange={(e) => setLabel(e.target.value)} /><input type="number" min="1" max="60" style={{ width: 90 }} value={count} onChange={(e) => setCount(e.target.value)} /><button className="pay" onClick={add}>إضافة</button>{tb.length > 0 && <button onClick={printAll}>طباعة كل الـ QR</button>}</div>{msg && <div className="msg">{msg}</div>}
    </div>
    
    <div className="grid">{tb.map((x) => <div key={x.id} className="tile" style={{ alignItems: 'center' }}><Qr text={guestCode(code, x.token)} size={150} /><b>طاولة {x.label}</b><button className="danger" onClick={async () => { if (confirmDel(x.label)) { await db().from('dining_tables').delete().eq('id', x.id); load(); } }}>حذف</button></div>)}</div></div>);
}
function Delivery({ ctx }: { ctx: Ctx }) {
  const { orders } = useOrders(false); const drivers = useDrivers(); const t = useT();
  const live = orders.filter((o) => o.kind === 'delivery' && o.status !== 'delivered' && o.status !== 'cancelled');
  const rest = ctx.settings?.lat && ctx.settings?.lng ? { lat: Number(ctx.settings.lat), lng: Number(ctx.settings.lng) } : null;
  const pins = useMemo<Pin[]>(() => [...live.filter((o) => validLatLng({ lat: o.lat ?? undefined, lng: o.lng ?? undefined })).map((o) => ({ id: o.id, lat: o.lat!, lng: o.lng!, label: `#${o.order_no} ${o.customer_name || ''}`, color: o.status === 'out' ? '#3b2f8f' : '#f2a33a' })), ...drivers.filter((d) => d.lat != null && d.lng != null).map((d) => ({ id: d.user_id, lat: d.lat!, lng: d.lng!, label: '🛵 ' + (d.full_name || ''), color: '#1b8a57' })), ...(rest ? [{ id: 'rest', ...rest, label: 'المطعم', color: '#0f4c5c' }] : [])], [JSON.stringify(live.map((o) => [o.id, o.lat, o.lng, o.status])), JSON.stringify(drivers), rest?.lat]);
  return (<div className="pos"><MapView pins={pins} height={380} /><div className="row"><small>● برتقالي: طلب ينتظر</small><small>● بنفسجي: في الطريق</small><small>● أخضر: الطيار</small><small>● بترولي: المطعم</small></div>
    <table><thead><tr><th>#</th><th>العميل</th><th>الحالة</th><th>الطيار</th><th>الوصول</th></tr></thead><tbody>{live.map((o) => { const d = drivers.find((x) => x.user_id === o.driver_id); const eta = d && d.lat != null && validLatLng({ lat: o.lat ?? undefined, lng: o.lng ?? undefined }) ? etaMinutes(distanceM({ lat: d.lat!, lng: d.lng! }, { lat: o.lat!, lng: o.lng! })) : null; return <tr key={o.id}><td>{o.order_no}</td><td>{o.customer_name} <small dir="ltr">{o.phone}</small><div>{o.address}</div></td><td><Chip s={o.status} /></td><td>{d?.full_name || '—'}</td><td>{o.status === 'out' && eta != null ? `~${eta} د` : '—'}</td></tr>; })}</tbody></table>
    {!live.length && <div className="card">{t('توصيل')}: مفيش طلبات جارية.</div>}</div>);
}
function Driver({ ctx }: { ctx: Ctx }) {
  const { orders, reload } = useOrders(true); const [on, setOn] = useState(false); const [pos, setPos] = useState<{ lat: number; lng: number } | null>(null); const [msg, setMsg] = useState(''); const last = useRef(0);
  useEffect(() => {
    if (!on) return; if (!navigator.geolocation) { setMsg('الجهاز مش بيدعم تحديد الموقع'); return; }
    const id = navigator.geolocation.watchPosition((p) => { const q = { lat: p.coords.latitude, lng: p.coords.longitude }; setPos(q); if (Date.now() - last.current > 8000) { last.current = Date.now(); db().rpc('rs_driver_ping', { p_lat: q.lat, p_lng: q.lng }).then(({ error }) => setMsg(error ? errMsg(error) : '')); } }, (e) => setMsg('مش قادر أحدد الموقع: ' + e.message + ' — فعّل الموقع واسمح للتطبيق'), { enableHighAccuracy: true, maximumAge: 5000 });
    return () => navigator.geolocation.clearWatch(id);
  }, [on]);
  const mine = orders.filter((o) => o.kind === 'delivery' && o.status !== 'delivered' && o.status !== 'cancelled');
  const pins: Pin[] = [...mine.filter((o) => validLatLng({ lat: o.lat ?? undefined, lng: o.lng ?? undefined })).map((o) => ({ id: o.id, lat: o.lat!, lng: o.lng!, label: `#${o.order_no}`, color: '#f2a33a' })), ...(pos ? [{ id: 'me', ...pos, label: 'أنا', color: '#1b8a57' }] : [])];
  return (<div className="pos"><div className="card"><h3>أهلاً {ctx.profile.full_name}</h3><div className="row"><button className={on ? 'on' : 'pay'} onClick={() => setOn(!on)}>{on ? 'إيقاف مشاركة موقعي' : 'ابدأ الشغل (مشاركة الموقع)'}</button>{pos && <small dir="ltr">{pos.lat.toFixed(5)}, {pos.lng.toFixed(5)}</small>}</div>{msg && <div className="msg">{msg}</div>}</div>
    <MapView pins={pins} height={300} />
    <div className="grid">{mine.map((o) => <div key={o.id} className="tile"><div className="row"><b>#{o.order_no}</b><Chip s={o.status} /></div><div>{o.customer_name} <a href={'tel:' + o.phone} dir="ltr">{o.phone}</a></div><div>{o.address}</div>{pos && validLatLng({ lat: o.lat ?? undefined, lng: o.lng ?? undefined }) && <small>المسافة: {(distanceM(pos, { lat: o.lat!, lng: o.lng! }) / 1000).toFixed(1)} كم</small>}<b>{fmt(o.total, ctx.currency)} (كاش عند الاستلام)</b>
      {o.status === 'ready' && <button className="pay" onClick={async () => { setMsg(await setStatus(o.id, 'out')); reload(); }}>استلمت الطلب وخرجت</button>}{o.status === 'out' && <button className="pay" onClick={async () => { setMsg(await setStatus(o.id, 'delivered')); reload(); }}>تم التسليم</button>}{(o.status === 'new' || o.status === 'preparing') && <small>لسه بيتحضّر…</small>}</div>)}</div>
    {!mine.length && <div className="card">مفيش طلبات متعيّنة ليك دلوقتي.</div>}</div>);
}
export default function Restaurant({ ctx, screen }: { ctx: Ctx; screen: Screen }) {
  void statusFlow;
  return screen === 'rs_orders' ? <Orders ctx={ctx} /> : screen === 'rs_menu' ? <Menu ctx={ctx} /> : screen === 'rs_tables' ? <Tables ctx={ctx} /> : screen === 'rs_delivery' ? <Delivery ctx={ctx} /> : <Driver ctx={ctx} />;
}

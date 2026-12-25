import { useEffect, useState } from 'react';
import { fmt, toMinor, mergedProfile } from '../core';
import { db } from './cloud';
import type { Ctx } from './session';
type Screen = 'svc_bookings' | 'svc_clients' | 'svc_services';
interface Cl { id: string; name: string; phone: string | null; notes: string | null } interface Sv { id: string; name: string; price: number; duration_min: number; is_active: boolean }
interface Bk { id: string; client_id: string | null; title: string; starts_at: string; duration_min: number; price: number; paid: number; status: string; notes: string | null; details?: Record<string, string> | null; pay_status?: string; amount_due?: number; svc_clients: { name: string } | null }
const DK: Record<string, string> = { checkin: 'وصول', checkout: 'مغادرة', rooms: 'غرف', guests: 'نزلاء', device: 'الجهاز', problem: 'المشكلة', interest: 'اللي يهمه', budget: 'الميزانية', pay: 'الشراء', requests: 'طلبات خاصة' };
const ST: Record<string, string> = { requested: 'طلب جديد من الدليل', booked: 'محجوز', done: 'تم', cancelled: 'ملغي', no_show: 'ما حضرش' };
const labels = (biz: string) => biz === 'health' ? { c: 'المرضى', c1: 'مريض', b: 'المواعيد', b1: 'موعد', s: 'الخدمات والكشوفات' } : biz === 'tourism' ? { c: 'العملاء', c1: 'عميل', b: 'الحجوزات', b1: 'حجز', s: 'الرحلات والباقات' } : { c: 'العملاء', c1: 'عميل', b: 'الحجوزات', b1: 'حجز', s: 'الخدمات والأسعار' };
const localInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
/** نظام الحجوزات للمستشفيات/العيادات وشركات السياحة والخدمات: عملاء + خدمات بأسعار + حجوزات بمدفوعات */
export default function Services({ ctx, screen }: { ctx: Ctx; screen: Screen }) {
  const L = labels(ctx.businessType); const tid = ctx.profile.tenant_id!;
  if (screen === 'svc_clients') return <Clients tid={tid} L={L} />;
  if (screen === 'svc_services') return <Svcs tid={tid} L={L} acts={ctx.activities || []} />;
  return <Bookings tid={tid} L={L} />;
}
function Clients({ tid, L }: { tid: string; L: ReturnType<typeof labels> }) {
  const [rows, setRows] = useState<Cl[]>([]); const [q, setQ] = useState(''); const [f, setF] = useState({ name: '', phone: '', notes: '' }); const [msg, setMsg] = useState('');
  const load = async () => { let r = db().from('svc_clients').select('id,name,phone,notes').order('name').limit(100); if (q.trim()) r = r.ilike('name', `%${q.trim()}%`); setRows(((await r).data as Cl[]) || []); };
  useEffect(() => { const id = setTimeout(load, 250); return () => clearTimeout(id); }, [q]);
  const add = async () => { if (!f.name.trim()) return setMsg('اكتب الاسم'); const { error } = await db().from('svc_clients').insert({ tenant_id: tid, name: f.name.trim(), phone: f.phone.trim() || null, notes: f.notes.trim() || null }); if (error) return setMsg(error.message); setF({ name: '', phone: '', notes: '' }); setMsg(''); load(); };
  return (<div className="card"><h3>{L.c}</h3><div className="row"><input placeholder="الاسم" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /><input dir="ltr" inputMode="tel" placeholder="التليفون" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /><input placeholder="ملاحظات" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /><button className="pay" onClick={add}>إضافة {L.c1}</button></div>{msg && <div className="msg">{msg}</div>}
    <input placeholder="بحث بالاسم" value={q} onChange={(e) => setQ(e.target.value)} />{rows.map((c) => <div key={c.id} className="prow"><span><b>{c.name}</b> {c.notes && <small>{c.notes}</small>}</span><span dir="ltr">{c.phone}</span></div>)}{!rows.length && <small>مفيش نتايج.</small>}</div>);
}
function Svcs({ tid, L, acts }: { tid: string; L: ReturnType<typeof labels>; acts: string[] }) {
  const [rows, setRows] = useState<Sv[]>([]); const [f, setF] = useState({ name: '', price: '', dur: '30' }); const [msg, setMsg] = useState('');
  const load = async () => setRows(((await db().from('svc_services').select('id,name,price,duration_min,is_active').order('name').limit(300)).data as Sv[]) || []);
  useEffect(() => { load(); }, []);
  const add = async () => { const pr = toMinor(f.price || '0'); if (!f.name.trim() || Number.isNaN(pr)) return setMsg('اكتب الاسم والسعر'); const { error } = await db().from('svc_services').insert({ tenant_id: tid, name: f.name.trim(), price: pr, duration_min: Math.max(5, Number(f.dur) || 30) }); if (error) return setMsg(error.message); setF({ name: '', price: '', dur: '30' }); setMsg(''); load(); };
  const ready = mergedProfile(acts).services.filter((x) => !rows.some((r) => r.name === x.name));
  const addReady = async () => { const { error } = await db().from('svc_services').insert(ready.map((x) => ({ tenant_id: tid, name: x.name, price: x.price, duration_min: Math.max(5, x.duration || 30) }))); setMsg(error ? error.message : 'اتضافت الخدمات الجاهزة. عدّل الأسعار على حسب أسعارك.'); load(); };
  const toggle = async (s: Sv) => { await db().from('svc_services').update({ is_active: !s.is_active }).eq('id', s.id); load(); };
  return (<div className="card"><h3>{L.s}</h3><div className="row"><input placeholder="الاسم" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /><input inputMode="decimal" placeholder="السعر" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /><input inputMode="numeric" placeholder="المدة (دقيقة)" value={f.dur} onChange={(e) => setF({ ...f, dur: e.target.value })} /><button className="pay" onClick={add}>إضافة</button></div>{ready.length > 0 && <div className="card" style={{ background: 'var(--soft)' }}><b>خدمات جاهزة لنشاطك ({ready.length})</b><small>{ready.slice(0, 6).map((x) => x.name).join('، ')}{ready.length > 6 ? '…' : ''}</small><button type="button" className="pay" onClick={addReady}>ضيفها كلها</button></div>}{msg && <div className="msg">{msg}</div>}
    {rows.map((s) => <div key={s.id} className="prow" style={{ opacity: s.is_active ? 1 : .5 }}><span>{s.name} <small>{s.duration_min} د</small></span><span><b>{fmt(s.price)}</b> <button type="button" onClick={() => toggle(s)}>{s.is_active ? 'إيقاف' : 'تفعيل'}</button></span></div>)}{!rows.length && <small>ضيف أول خدمة.</small>}</div>);
}
function Bookings({ tid, L }: { tid: string; L: ReturnType<typeof labels> }) {
  const [day, setDay] = useState(localInput(new Date()).slice(0, 10)); const [rows, setRows] = useState<Bk[]>([]); const [cls, setCls] = useState<Cl[]>([]); const [svs, setSvs] = useState<Sv[]>([]); const [msg, setMsg] = useState(''); const [reqOnly, setReqOnly] = useState(false);
  const [f, setF] = useState({ client: '', service: '', at: localInput(new Date()), price: '', paid: '', notes: '' });
  const load = async () => { const cols = 'id,client_id,title,starts_at,duration_min,price,paid,status,notes,details,pay_status,amount_due,svc_clients(name)'; const a = new Date(`${day}T00:00:00`), b = new Date(a.getTime() + 86400000);
    const q = reqOnly ? db().from('svc_bookings').select(cols).eq('status', 'requested') : db().from('svc_bookings').select(cols).gte('starts_at', a.toISOString()).lt('starts_at', b.toISOString()); setRows(((await q.order('starts_at').limit(200)).data as any) || []); };
  useEffect(() => { load(); }, [day, reqOnly]);
  useEffect(() => { db().from('svc_clients').select('id,name,phone,notes').order('name').limit(500).then(({ data }) => setCls((data as Cl[]) || [])); db().from('svc_services').select('id,name,price,duration_min,is_active').eq('is_active', true).order('name').limit(300).then(({ data }) => setSvs((data as Sv[]) || [])); }, []);
  const pickSv = (id: string) => { const s = svs.find((x) => x.id === id); setF({ ...f, service: id, price: s ? String(s.price / 100) : f.price }); };
  const add = async () => {
    const sv = svs.find((x) => x.id === f.service); const pr = toMinor(f.price || '0'), pd = toMinor(f.paid || '0');
    if (!f.client) return setMsg(`اختار ${L.c1}`); if (!sv) return setMsg('اختار الخدمة'); if (Number.isNaN(pr) || Number.isNaN(pd)) return setMsg('السعر أو المدفوع غلط'); if (pd > pr) return setMsg('المدفوع أكبر من السعر');
    const { error } = await db().from('svc_bookings').insert({ tenant_id: tid, client_id: f.client, service_id: sv.id, title: sv.name, starts_at: new Date(f.at).toISOString(), duration_min: sv.duration_min, price: pr, paid: pd, notes: f.notes.trim() || null }); if (error) return setMsg(error.message); setMsg(''); setF({ ...f, paid: '', notes: '' }); setDay(f.at.slice(0, 10)); load();
  };
  const upd = async (id: string, patch: Record<string, unknown>) => { const { error } = await db().from('svc_bookings').update(patch).eq('id', id); if (error) setMsg(error.message); load(); };
  const pay = (b: Bk) => { const v = window.prompt('المبلغ المدفوع الآن'); if (!v) return; const m = toMinor(v); if (Number.isNaN(m) || m <= 0) return; upd(b.id, { paid: Math.min(b.price, b.paid + m) }); };
  const total = rows.filter((r) => r.status !== 'cancelled').reduce((a, r) => a + r.price, 0), got = rows.filter((r) => r.status !== 'cancelled').reduce((a, r) => a + r.paid, 0);
  return (<div className="card"><h3>{L.b}</h3>
    <div className="row"><select value={f.client} onChange={(e) => setF({ ...f, client: e.target.value })}><option value="">{L.c1}…</option>{cls.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      <select value={f.service} onChange={(e) => pickSv(e.target.value)}><option value="">الخدمة…</option>{svs.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
      <input type="datetime-local" value={f.at} onChange={(e) => setF({ ...f, at: e.target.value })} /><input inputMode="decimal" placeholder="السعر" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /><input inputMode="decimal" placeholder="مدفوع مقدمًا" value={f.paid} onChange={(e) => setF({ ...f, paid: e.target.value })} /><button className="pay" onClick={add}>حجز {L.b1}</button></div>
    {!cls.length && <small>ضيف {L.c} الأول من شاشة {L.c}، والخدمات من شاشة الخدمات.</small>}{msg && <div className="msg">{msg}</div>}
    <div className="row"><input type="date" value={day} disabled={reqOnly} onChange={(e) => setDay(e.target.value)} /><label><input type="checkbox" checked={reqOnly} onChange={(e) => setReqOnly(e.target.checked)} /> كل الطلبات الجديدة (أي يوم)</label><b>الإجمالي {fmt(total)} · المدفوع {fmt(got)} · المتبقي {fmt(total - got)}</b></div>
    {rows.map((b) => <div key={b.id} className="prow" style={{ flexWrap: 'wrap', opacity: b.status === 'cancelled' ? .5 : 1 }}><span><b>{reqOnly ? new Date(b.starts_at).toLocaleDateString('ar-EG') : new Date(b.starts_at).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}</b> {b.svc_clients?.name || '—'} · {b.title} <em className={b.status === 'requested' ? 'ok' : ''}>{ST[b.status]}</em>{b.status === 'requested' && b.notes && <small> — {b.notes}</small>}{b.details && Object.keys(b.details).length > 0 && <small> — {Object.entries(b.details as Record<string, string>).map(([k, v]) => `${DK[k] || k}: ${v}`).join(' · ')}</small>}{b.pay_status === 'paid' && <em className="ok"> عربون مدفوع أونلاين ({fmt(b.amount_due)})</em>}{b.pay_status === 'unpaid' && <small> — عربون مطلوب {fmt(b.amount_due)} (لسه ما اتدفعش)</small>}</span>
      <span>{fmt(b.paid)} / {fmt(b.price)} {b.paid < b.price && b.status !== 'cancelled' && <button type="button" onClick={() => pay(b)}>دفع</button>} {b.status === 'requested' && <><button type="button" className="pay" onClick={() => upd(b.id, { status: 'booked' })}>تأكيد</button><button type="button" onClick={() => upd(b.id, { status: 'cancelled' })}>رفض</button></>}{b.status === 'booked' && <><button type="button" onClick={() => upd(b.id, { status: 'done' })}>تم</button><button type="button" onClick={() => upd(b.id, { status: 'no_show' })}>ما حضرش</button><button type="button" onClick={() => upd(b.id, { status: 'cancelled' })}>إلغاء</button></>}</span></div>)}
    {!rows.length && <small>مفيش {L.b} في اليوم ده.</small>}</div>);
}

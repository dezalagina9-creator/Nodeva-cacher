import { getPosition, geoError } from './geo';
import { useEffect, useState } from 'react';
import { PUB_CATEGORIES, SHOP_SUBS, pubCategoryFor } from '../core';
import { db } from './cloud';
import type { Ctx } from './session';
import MapView from './MapView';
interface P { listed: boolean; category: string; subcategory: string; description: string; logo_url: string; cover_url: string; phone: string; whatsapp: string; address: string; lat: number | null; lng: number | null; hours: string; delivers: boolean; show_catalog: boolean; location_confirmed: boolean }
/** ملف النشاط العام: اللي الزائر بيشوفه في الدليل (من غير أي بيانات حسابات). المالك بس. */
export default function PublicProfile({ ctx }: { ctx: Ctx }) {
  const tid = ctx.profile.tenant_id!; const [p, setP] = useState<P | null>(null); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false); const [ask, setAsk] = useState(false);
  useEffect(() => { db().from('public_profiles').select('*').eq('tenant_id', tid).maybeSingle().then(({ data }) => { const d: any = data || {}; setP({ listed: !!d.listed, category: d.category || pubCategoryFor(ctx.businessType), subcategory: d.subcategory || '', description: d.description || '', logo_url: d.logo_url || '', cover_url: d.cover_url || '', phone: d.phone || '', whatsapp: d.whatsapp || '', address: d.address || '', lat: d.lat ?? null, lng: d.lng ?? null, hours: d.hours || '', delivers: !!d.delivers, show_catalog: d.show_catalog ?? true, location_confirmed: !!d.location_confirmed }); }); }, [tid]);
  if (!p) return <div className="card">جاري التحميل…</div>;
  const set = (k: keyof P, v: any) => setP({ ...p, [k]: v });
  const locate = async () => { setMsg('جاري تحديد موقعك…'); try { const x = await getPosition(); setP((q) => (q ? { ...q, lat: x.lat, lng: x.lng, location_confirmed: false } : q)); setMsg(`تم تحديد الموقع (دقة حوالي ${Math.round(x.acc)} متر). راجع الدبوس على الخريطة وأكّده.`); } catch (e) { setMsg(geoError(e)); } };
  const url = (v: string) => !v || /^https:\/\//i.test(v);
  const save = async () => {
    setMsg(''); if (!url(p.logo_url) || !url(p.cover_url)) return setMsg('روابط الصور لازم تبدأ بـ https://');
    if (p.listed && !p.location_confirmed) return setMsg('أكّد موقع النشاط الأول (زرار «تأكيد الموقع») عشان يظهر للزوّار اللي في محيطك.');
    setBusy(true); const { error } = await db().from('public_profiles').upsert({ tenant_id: tid, ...p, subcategory: p.subcategory || null, updated_at: new Date().toISOString() }); setBusy(false); setMsg(error ? error.message : 'اتحفظ');
  };
  return (<div className="card"><h3>ملف النشاط العام</h3><p>ده اللي الزوّار بيشوفوه في الدليل. مفيش فيه أي حسابات أو بيانات داخلية.</p>
    <label><input type="checkbox" checked={p.listed} onChange={(e) => set('listed', e.target.checked)} /> اظهر نشاطي في الدليل العام</label>
    <label>التصنيف<select value={p.category} onChange={(e) => set('category', e.target.value)}>{PUB_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.ar}</option>)}</select></label>
    {p.category === 'shop' && <label>نوع المحل<select value={p.subcategory} onChange={(e) => set('subcategory', e.target.value)}><option value="">—</option>{SHOP_SUBS.map((g) => <option key={g.key} value={g.key}>{g.ar}</option>)}</select></label>}
    <textarea placeholder="نبذة عن النشاط" maxLength={500} value={p.description} onChange={(e) => set('description', e.target.value)} />
    <input dir="ltr" placeholder="رابط اللوجو (https://…)" value={p.logo_url} onChange={(e) => set('logo_url', e.target.value)} />
    <input dir="ltr" placeholder="رابط صورة الغلاف (https://…)" value={p.cover_url} onChange={(e) => set('cover_url', e.target.value)} />
    <input dir="ltr" inputMode="tel" placeholder="تليفون" value={p.phone} onChange={(e) => set('phone', e.target.value)} />
    <input dir="ltr" inputMode="tel" placeholder="واتساب (بالكود الدولي، مثال 2010…)" value={p.whatsapp} onChange={(e) => set('whatsapp', e.target.value)} />
    <input placeholder="العنوان" value={p.address} onChange={(e) => set('address', e.target.value)} />
    <input placeholder="مواعيد العمل (مثال: يوميًا 10ص–12م)" value={p.hours} onChange={(e) => set('hours', e.target.value)} />
    <label><input type="checkbox" checked={p.delivers} onChange={(e) => set('delivers', e.target.checked)} /> فيه توصيل للمنزل</label>
    {p.category !== 'restaurant' && <label><input type="checkbox" checked={p.show_catalog} onChange={(e) => set('show_catalog', e.target.checked)} /> اعرض أصنافي وأسعارها للزوّار</label>}
    <div className="row"><b>الموقع على الخريطة</b><button type="button" onClick={locate}>استخدم موقعي الحالي</button></div>
    <MapView pick={p.lat != null && p.lng != null ? { lat: p.lat, lng: p.lng } : null} onPick={(x) => setP({ ...p, lat: x.lat, lng: x.lng, location_confirmed: false })} height={260} />
    {p.lat != null && <div className="row"><small dir="ltr">{p.lat.toFixed(5)}, {p.lng?.toFixed(5)}</small>{p.location_confirmed ? <em className="ok">الموقع مؤكَّد</em> : <button type="button" className="pay" onClick={() => setAsk(true)}>تأكيد الموقع</button>}</div>}
    {ask && <div className="modal-bg" role="dialog" aria-modal="true"><div className="modal-card"><b>تأكيد موقع النشاط</b><p>الدبوس على الخريطة هو مكان نشاطك بالظبط؟ الزوّار هيشوفوك لو كانوا في محيطك على أساس الموقع ده.</p><div className="row" style={{ justifyContent: 'center' }}><button type="button" className="pay" onClick={() => { setP({ ...p, location_confirmed: true }); setAsk(false); }}>تأكيد</button><button type="button" onClick={() => setAsk(false)}>إلغاء</button></div></div></div>}
    {msg && <div className="msg">{msg}</div>}<button className="pay" disabled={busy} onClick={save}>{busy ? '…' : 'حفظ'}</button></div>);
}

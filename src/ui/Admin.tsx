import { useEffect, useState } from 'react';
import { db } from './cloud'; import Team from './Team';
import MapView from './MapView'; import { ORDER_URL } from './Restaurant';
import { fmt, CODE_RE, WEEKDAYS } from '../core';
type T = { sub_status?: string; trial_ends_at?: string | null; subscription_until?: string | null; activities?: string[]; planned_branches?: number; owner_email?: string | null; id: string; name: string; code: string | null; business_type: string; has_branches: boolean; is_active: boolean; settings: any; engines?: string[] };
const TYPES: [string, string][] = [['contracting', 'مقاولات / معمار'], ['retail', 'محلات / تجزئة'], ['supermarket', 'سوبر ماركت'], ['pharmacy', 'صيدلية'], ['mall', 'مول'], ['restaurant', 'مطعم / كافيه'], ['other', 'أخرى']];
function Billing() {
  const [bank, setBank] = useState(''); const [wa, setWa] = useState(''); const [price, setPrice] = useState('0'); const [reqs, setReqs] = useState<any[]>([]); const [names, setNames] = useState<Record<string, string>>({}); const [msg, setMsg] = useState('');
  const load = async () => {
    const { data: ps } = await db().from('platform_settings').select('*'); setBank(ps?.find((x: any) => x.key === 'bank_info')?.value || ''); setWa(ps?.find((x: any) => x.key === 'whatsapp')?.value || ''); setPrice(String(Number(ps?.find((x: any) => x.key === 'price_per_branch')?.value || 0) / 100));
    const { data: r } = await db().from('payment_requests').select('*').order('created_at', { ascending: false }).limit(50); setReqs(r || []);
    const { data: t } = await db().from('tenants').select('id,name'); setNames(Object.fromEntries((t || []).map((x: any) => [x.id, x.name])));
  };
  useEffect(() => { load(); }, []);
  const save = async () => { await db().from('platform_settings').upsert({ key: 'whatsapp', value: wa.replace(/\D/g, '') }); const a = await db().from('platform_settings').upsert({ key: 'bank_info', value: bank }); const b = await db().from('platform_settings').upsert({ key: 'price_per_branch', value: String(Math.round(Number(price || 0) * 100)) }); setMsg(a.error?.message || b.error?.message || 'اتحفظ'); };
  const decide = async (id: string, ok: boolean) => { const { error } = await db().rpc('nv_decide_payment', { p_req: id, p_ok: ok }); setMsg(error ? error.message : ok ? 'اتفعّل الاشتراك' : 'اترفض'); load(); };
  return (<div className="card"><h4>الاشتراكات والدفع</h4>{msg && <div className="msg" onClick={() => setMsg('')}>{msg}</div>}
    <textarea rows={3} placeholder="بيانات الحساب البنكي اللي بتظهر للعملاء (اسم البنك، رقم الحساب/الآيبان، اسم المستفيد)" value={bank} onChange={(e) => setBank(e.target.value)} style={{ padding: 10, borderRadius: 8, border: '1px solid var(--line)', font: 'inherit' }} />
    <input dir="ltr" placeholder="رقم واتساب الدعم بالصيغة الدولية (مثال: 201012345678)" value={wa} onChange={(e) => setWa(e.target.value)} />
    <div className="row"><label>سعر الفرع في الشهر (بالجنيه) <input type="number" min="0" style={{ width: 110 }} value={price} onChange={(e) => setPrice(e.target.value)} /></label><button className="pay" onClick={save}>حفظ</button></div>
    <h4>طلبات التحويل</h4>{reqs.map((r) => <div key={r.id} className="row"><b>{names[r.tenant_id] || '—'}</b><span>{r.months} شهر</span><span>{fmt(r.amount)}</span><span dir="ltr">{r.reference}</span><span className={'chip ' + (r.status === 'pending' ? 'new' : r.status === 'approved' ? 'ready' : 'cancelled')}>{r.status === 'pending' ? 'ينتظر' : r.status === 'approved' ? 'اتفعّل' : 'مرفوض'}</span>{r.status === 'pending' && <><button className="pay" onClick={() => decide(r.id, true)}>تفعيل</button><button className="danger" onClick={() => decide(r.id, false)}>رفض</button></>}</div>)}{!reqs.length && <small>مفيش طلبات.</small>}</div>);
}
export default function Admin() {
  const [ts, setTs] = useState<T[]>([]); const [sel, setSel] = useState<T | null>(null); const [msg, setMsg] = useState('');
  const [branches, setBranches] = useState<any[]>([]);
  const [n, setN] = useState(''); const [code, setCode] = useState(''); const [bn, setBn] = useState('');
  const [oe, setOe] = useState(''); const [ob, setOb] = useState('1'); const [os, setOs] = useState('trial'); const [oen, setOen] = useState<string[]>([]);
  const loadT = async () => { const { data } = await db().from('tenants').select('*').order('created_at', { ascending: false }); setTs(data || []); };
  const loadSel = async (t: T) => { setSel(t); setBranches((await db().from('branches').select('*').eq('tenant_id', t.id).order('name')).data || []); };
  useEffect(() => { loadT(); }, []);
  const err = (e: any) => setMsg(e?.message || String(e));
  const addBranchTo = async (tid: string, name: string) => {
    const { data: b, error } = await db().from('branches').insert({ tenant_id: tid, name }).select().single(); if (error) return err(error);
    const w = await db().from('warehouses').insert([{ tenant_id: tid, branch_id: b.id, name: 'مخزن ' + name, kind: 'branch' }, { tenant_id: tid, branch_id: b.id, name: 'هالك ' + name, kind: 'damaged' }]); if (w.error) err(w.error);
  };
  const addTenant = async () => {
    const c = code.trim().toLowerCase(); if (!n.trim()) return setMsg('اكتب اسم الشركة'); if (!CODE_RE.test(c)) return setMsg('كود الشركة حروف إنجليزي وأرقام وشرطة (2 إلى 20)'); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(oe.trim())) return setMsg('اكتب إيميل جوجل بتاع صاحب الحساب');
    const { data, error } = await db().rpc('nv_admin_add_owner', { p_email: oe.trim(), p_name: n.trim(), p_code: c, p_branches: Number(ob) || 1, p_status: os, p_engines: oen }); if (error) return err(error.message.includes('code_taken') ? new Error('الكود مستخدم لشركة تانية') : error);
    setN(''); setCode(''); setOe(''); setMsg('اتضاف الحساب الرئيسي. أول ما صاحبه يدخل بجوجل بالإيميل ده هيختار نوع النشاط.'); await loadT(); const { data: t } = await db().from('tenants').select('*').eq('id', data).single(); if (t) loadSel(t);
  };
  const upd = async (patch: Partial<T>) => { if (!sel) return; const { error } = await db().from('tenants').update(patch).eq('id', sel.id); if (error) return err(error); const t = { ...sel, ...patch } as T; await loadT(); loadSel(t); };
  const addBranch = async () => { if (!sel || !bn.trim()) return; await addBranchTo(sel.id, bn.trim()); setBn(''); loadSel(sel); };
  const setEngines = async (list: string[]) => { if (!sel) return; const { error } = await db().rpc('nv_set_engines', { p_tenant: sel.id, p_engines: list }); if (error) return err(error); const t = { ...sel, engines: list } as T; await loadT(); loadSel(t); };
  const [rb, setRb] = useState('retail'); const [rc, setRc] = useState(false);
  const resetActivity = async () => { if (!sel) return; const { error } = await db().rpc('nv_admin_reset_activity', { p_tenant: sel.id, p_activities: [rb], p_biz: rb }); setRc(false); if (error) return err(error); setMsg('اتغيّر النشاط واتمسحت البيانات القديمة'); await loadT(); const { data: t } = await db().from('tenants').select('*').eq('id', sel.id).single(); if (t) loadSel(t); };
  const so = sel?.settings?.weekly_off as number[] | undefined;
  return (<div className="pos"><h3>إدارة نظام نوديفا ون (السوبر أدمن)</h3>{msg && <div className="msg" onClick={() => setMsg('')}>{msg}</div>}
    <Billing />
    <div className="card"><h4>حساب رئيسي جديد (مطعم / مول / شركة)</h4><input placeholder="اسم الشركة" value={n} onChange={(e) => setN(e.target.value)} /><input dir="ltr" placeholder="كود الشركة (مثال: mall1)" value={code} onChange={(e) => setCode(e.target.value)} />
      <input dir="ltr" type="email" placeholder="إيميل جوجل بتاع صاحب الحساب" value={oe} onChange={(e) => setOe(e.target.value)} />
      <div className="row"><label>عدد الفروع <input type="number" min="1" max="50" style={{ width: 80 }} value={ob} onChange={(e) => setOb(e.target.value)} /></label><select value={os} onChange={(e) => setOs(e.target.value)}><option value="trial">تجربة 15 يوم</option><option value="active">مفعّل (مدفوع)</option></select></div>
      <div className="row">المحركات: {[['restaurant', 'المطاعم'], ['contracting', 'المقاولات']].map(([k, v]) => <label key={k}><input type="checkbox" checked={oen.includes(k)} onChange={(e) => setOen(e.target.checked ? [...oen, k] : oen.filter((x) => x !== k))} /> {v}</label>)}</div>
      <button className="pay" onClick={addTenant}>إضافة</button></div>
    <div className="card"><h4>الشركات</h4>{ts.map((t) => <div key={t.id}><button className={sel?.id === t.id ? 'on' : ''} onClick={() => loadSel(t)}>{t.name}</button> <span dir="ltr">{t.code || 'بدون كود'}</span> — {TYPES.find((x) => x[0] === t.business_type)?.[1]} — {t.has_branches ? 'فروع متعددة' : 'فرع واحد'} {t.is_active ? '' : '— موقوفة'} <span className={'chip ' + (t.sub_status === 'trial' ? 'new' : t.sub_status === 'expired' ? 'cancelled' : 'ready')}>{t.sub_status === 'trial' ? 'تجربة حتى ' + (t.trial_ends_at || '').slice(0, 10) : t.sub_status === 'expired' ? 'منتهي' : t.subscription_until ? 'مشترك حتى ' + t.subscription_until.slice(0, 10) : 'مفتوح'}</span></div>)}</div>
    {sel && <div className="card"><h4>{sel.name}</h4>
      {!sel.code && <div className="row"><input dir="ltr" placeholder="كود الشركة" value={code} onChange={(e) => setCode(e.target.value)} /><button onClick={() => CODE_RE.test(code.trim().toLowerCase()) ? upd({ code: code.trim().toLowerCase() }) : setMsg('كود غلط')}>حفظ الكود</button></div>}
      <div className="row"><button onClick={() => upd({ has_branches: !sel.has_branches })}>{sel.has_branches ? 'تحويل لفرع واحد' : 'تفعيل الفروع المتعددة'}</button><button onClick={() => upd({ is_active: !sel.is_active })}>{sel.is_active ? 'إيقاف الشركة' : 'تفعيل الشركة'}</button></div>
      <div className="row">نوع النشاط: <b>{TYPES.find((x) => x[0] === sel.business_type)?.[1]}</b>{!(sel.activities || []).length && <span className="chip new">لسه ما اختارش</span>}</div>
      <div className="row">المحركات المفعّلة: {[['restaurant', 'المطاعم'], ['contracting', 'المقاولات']].map(([k, v]) => <label key={k}><input type="checkbox" checked={(sel.engines || []).includes(k)} onChange={(e) => setEngines(e.target.checked ? [...(sel.engines || []), k] : (sel.engines || []).filter((x) => x !== k))} /> {v}</label>)}</div>
      <div className="card"><h4>تغيير النشاط (بيمسح كل البيانات)</h4><div className="row"><select value={rb} onChange={(e) => setRb(e.target.value)}>{TYPES.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>{!rc ? <button className="danger" onClick={() => setRc(true)}>تغيير النشاط</button> : <><b>هيتمسح كل شيء (الأصناف، الفواتير، الموظفين…). متأكد؟</b><button className="danger" onClick={resetActivity}>أيوه، امسح وغيّر</button><button onClick={() => setRc(false)}>إلغاء</button></>}</div></div>
      {sel.business_type === 'restaurant' && (sel.engines || []).includes('restaurant') && <div className="card"><h4>إعدادات المطعم</h4>
        <div className="row"><label>رسوم التوصيل <input type="number" min="0" step="0.5" style={{ width: 90 }} defaultValue={(sel.settings?.delivery_fee || 0) / 100} onBlur={(e) => upd({ settings: { ...sel.settings, delivery_fee: Math.round(Number(e.target.value || 0) * 100) } } as any)} /></label>
          <label><input type="checkbox" checked={sel.settings?.accepting !== false} onChange={(e) => upd({ settings: { ...sel.settings, accepting: e.target.checked } } as any)} /> بيستقبل طلبات أونلاين</label></div>
        <small>موقع المطعم (للخريطة وحساب وقت الوصول): اضغط على الخريطة</small>
        <MapView height={240} pick={sel.settings?.lat && sel.settings?.lng ? { lat: Number(sel.settings.lat), lng: Number(sel.settings.lng) } : null} onPick={(p) => upd({ settings: { ...sel.settings, lat: p.lat, lng: p.lng } } as any)} />
        <div className="row">رابط صفحة الطلب للعملاء (بيتحط جوه QR): <span dir="ltr">{sel.settings?.order_url || ORDER_URL}?c={sel.code}</span></div>
        <small>الطاولات والـ QR والمنيو بيتعملوا من حساب مدير المطعم (شاشات: المنيو، الطاولات و QR).</small></div>}
      <h4>إعدادات الموظفين والرواتب</h4><div className="row">الإجازة الأسبوعية: {WEEKDAYS.map((d, i) => <label key={i}><input type="checkbox" checked={(so || [5]).includes(i)} onChange={(e) => upd({ settings: { ...sel.settings, weekly_off: e.target.checked ? [...(so || [5]), i] : (so || [5]).filter((x) => x !== i) } } as any)} />{d}</label>)}</div>
      <label>أجر اليوم <select value={sel.settings?.salary_basis || 'thirty'} onChange={(e) => upd({ settings: { ...sel.settings, salary_basis: e.target.value } } as any)}><option value="thirty">الراتب ÷ 30</option><option value="scheduled">الراتب ÷ أيام العمل</option></select></label>
      <h4>الفروع</h4>{branches.map((b) => <div key={b.id}>{b.name}</div>)}{sel.has_branches && <div className="row"><input placeholder="اسم فرع جديد" value={bn} onChange={(e) => setBn(e.target.value)} /><button onClick={addBranch}>إضافة فرع</button></div>}
      <Team tenantId={sel.id} biz={sel.business_type} engines={sel.engines || []} hasBranches={sel.has_branches} branches={branches} isSuper />
    </div>}
  </div>);
}

import { useEffect, useState } from 'react';
import { db, tempClient } from './cloud';
import MapView from './MapView'; import { ORDER_URL } from './Restaurant';
import { MODULES, defaultScreens, loginToEmail, USER_RE, CODE_RE, WEEKDAYS, type Role } from '../core';
type T = { id: string; name: string; code: string | null; business_type: string; has_branches: boolean; is_active: boolean; settings: any };
const TYPES: [string, string][] = [['retail', 'محلات / تجزئة'], ['supermarket', 'سوبر ماركت'], ['pharmacy', 'صيدلية'], ['mall', 'مول'], ['restaurant', 'مطعم / كافيه'], ['other', 'أخرى']];
const ROLES: [Role, string][] = [['cfo', 'المدير المالي العام'], ['accountant', 'محاسب'], ['branch_manager', 'مدير فرع'], ['cashier', 'موظف مبيعات (كاشير)'], ['storekeeper', 'موظف مخزن'], ['driver', 'طيار توصيل (مطاعم)']];
const Screens = ({ value, onChange, biz }: { value: string[]; onChange: (v: string[]) => void; biz?: string }) => (<div>{MODULES.filter((m) => m.key !== 'restaurant' || biz === 'restaurant').map((m) => <div key={m.key}><b>{m.name}</b><div className="row">{m.screens.map((s) => <label key={s.key}><input type="checkbox" checked={value.includes(s.key)} onChange={(e) => onChange(e.target.checked ? [...value, s.key] : value.filter((x) => x !== s.key))} /> {s.name}</label>)}</div></div>)}</div>);
export default function Admin() {
  const [ts, setTs] = useState<T[]>([]); const [sel, setSel] = useState<T | null>(null); const [msg, setMsg] = useState('');
  const [branches, setBranches] = useState<any[]>([]); const [users, setUsers] = useState<any[]>([]);
  const [n, setN] = useState(''); const [code, setCode] = useState(''); const [bt, setBt] = useState('retail'); const [hb, setHb] = useState(false); const [bn, setBn] = useState('');
  const [uu, setUu] = useState(''); const [up, setUp] = useState(''); const [un, setUn] = useState(''); const [ur, setUr] = useState<Role>('cashier'); const [ub, setUb] = useState(''); const [us, setUs] = useState<string[]>(defaultScreens('cashier'));
  const [edit, setEdit] = useState<string | null>(null); const [editScreens, setEditScreens] = useState<string[]>([]);
  const loadT = async () => { const { data } = await db().from('tenants').select('*').order('created_at', { ascending: false }); setTs(data || []); };
  const loadSel = async (t: T) => { setSel(t); setBranches((await db().from('branches').select('*').eq('tenant_id', t.id).order('name')).data || []); setUsers((await db().from('profiles').select('user_id,full_name,username,role,branch_ids,screens,is_active').eq('tenant_id', t.id)).data || []); };
  useEffect(() => { loadT(); }, []);
  const err = (e: any) => setMsg(e?.message || String(e));
  const addBranchTo = async (tid: string, name: string) => {
    const { data: b, error } = await db().from('branches').insert({ tenant_id: tid, name }).select().single(); if (error) return err(error);
    const w = await db().from('warehouses').insert([{ tenant_id: tid, branch_id: b.id, name: 'مخزن ' + name, kind: 'branch' }, { tenant_id: tid, branch_id: b.id, name: 'هالك ' + name, kind: 'damaged' }]); if (w.error) err(w.error);
  };
  const addTenant = async () => {
    const c = code.trim().toLowerCase(); if (!n.trim()) return setMsg('اكتب اسم الشركة'); if (!CODE_RE.test(c)) return setMsg('كود الشركة حروف إنجليزي وأرقام وشرطة (2 إلى 20)');
    const { data: t, error } = await db().from('tenants').insert({ name: n.trim(), code: c, business_type: bt, has_branches: hb }).select().single(); if (error) return err(error.message.includes('tenants_code_uq') ? new Error('الكود مستخدم لشركة تانية') : error);
    await addBranchTo(t.id, hb ? 'الفرع الرئيسي' : 'الفرع'); setN(''); setCode(''); setMsg('اتضافت الشركة'); await loadT(); loadSel(t);
  };
  const upd = async (patch: Partial<T>) => { if (!sel) return; const { error } = await db().from('tenants').update(patch).eq('id', sel.id); if (error) return err(error); const t = { ...sel, ...patch } as T; await loadT(); loadSel(t); };
  const addBranch = async () => { if (!sel || !bn.trim()) return; await addBranchTo(sel.id, bn.trim()); setBn(''); loadSel(sel); };
  const addUser = async () => {
    if (!sel?.code) return setMsg('الشركة محتاجة كود'); const u = uu.trim().toLowerCase(); if (!USER_RE.test(u)) return setMsg('اسم المستخدم حروف إنجليزي وأرقام فقط'); if (up.length < 6) return setMsg('كلمة السر 6 على الأقل');
    if (!['cfo', 'storekeeper', 'driver'].includes(ur) && sel.has_branches && !ub) return setMsg('اختار الفرع للمستخدم');
    const email = loginToEmail(`${u}@${sel.code}`); const { data, error } = await tempClient().auth.signUp({ email, password: up });
    if (error || !data.user) return err(error || new Error('فشل إنشاء الحساب (اقفل تأكيد الإيميل من Supabase)'));
    const bids = ub ? [ub] : ur === 'cfo' ? [] : branches.slice(0, 1).map((b) => b.id);
    const { error: e2 } = await db().from('profiles').upsert({ user_id: data.user.id, tenant_id: sel.id, role: ur, full_name: un || u, username: u, branch_ids: bids, screens: us }); if (e2) return err(e2);
    setUu(''); setUp(''); setUn(''); setMsg(`اتضاف المستخدم. يدخل بـ: ${u}@${sel.code}`); loadSel(sel);
  };
  const setActive = async (uid: string, v: boolean) => { await db().from('profiles').update({ is_active: v }).eq('user_id', uid); if (sel) loadSel(sel); };
  const saveScreens = async (uid: string) => { const { error } = await db().from('profiles').update({ screens: editScreens }).eq('user_id', uid); if (error) return err(error); setEdit(null); if (sel) loadSel(sel); };
  const resetPw = async (uid: string) => { const pw = window.prompt ? '' : ''; const v = (document.getElementById('pw-' + uid) as HTMLInputElement)?.value || pw; if (v.length < 6) return setMsg('اكتب كلمة سر جديدة (6 على الأقل) في الخانة'); const { data, error } = await db().functions.invoke('admin-users', { body: { action: 'reset_password', user_id: uid, password: v } }); if (error || data?.error) return setMsg(data?.error || 'تغيير كلمة السر محتاج نشر الدالة admin-users على Supabase'); setMsg('اتغيّرت كلمة السر'); };
  const so = sel?.settings?.weekly_off as number[] | undefined;
  return (<div className="pos"><h3>إدارة نظام نوديفا ون (السوبر أدمن)</h3>{msg && <div className="msg" onClick={() => setMsg('')}>{msg}</div>}
    <div className="card"><h4>شركة جديدة (مول / سلسلة / صيدلية)</h4><input placeholder="اسم الشركة" value={n} onChange={(e) => setN(e.target.value)} /><input dir="ltr" placeholder="كود الشركة للدخول (مثال: mall1)" value={code} onChange={(e) => setCode(e.target.value)} />
      <select value={bt} onChange={(e) => setBt(e.target.value)}>{TYPES.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select><label><input type="checkbox" checked={hb} onChange={(e) => setHb(e.target.checked)} /> لها أكثر من فرع</label><button className="pay" onClick={addTenant}>إضافة</button></div>
    <div className="card"><h4>الشركات</h4>{ts.map((t) => <div key={t.id}><button className={sel?.id === t.id ? 'on' : ''} onClick={() => loadSel(t)}>{t.name}</button> <span dir="ltr">{t.code || 'بدون كود'}</span> — {TYPES.find((x) => x[0] === t.business_type)?.[1]} — {t.has_branches ? 'فروع متعددة' : 'فرع واحد'} {t.is_active ? '' : '— موقوفة'}</div>)}</div>
    {sel && <div className="card"><h4>{sel.name}</h4>
      {!sel.code && <div className="row"><input dir="ltr" placeholder="كود الشركة" value={code} onChange={(e) => setCode(e.target.value)} /><button onClick={() => CODE_RE.test(code.trim().toLowerCase()) ? upd({ code: code.trim().toLowerCase() }) : setMsg('كود غلط')}>حفظ الكود</button></div>}
      <div className="row"><button onClick={() => upd({ has_branches: !sel.has_branches })}>{sel.has_branches ? 'تحويل لفرع واحد' : 'تفعيل الفروع المتعددة'}</button><button onClick={() => upd({ is_active: !sel.is_active })}>{sel.is_active ? 'إيقاف الشركة' : 'تفعيل الشركة'}</button></div>
      <div className="row">نوع النشاط: <select value={sel.business_type} onChange={(e) => upd({ business_type: e.target.value })}>{TYPES.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
      {sel.business_type === 'restaurant' && <div className="card"><h4>إعدادات المطعم</h4>
        <div className="row"><label>رسوم التوصيل <input type="number" min="0" step="0.5" style={{ width: 90 }} defaultValue={(sel.settings?.delivery_fee || 0) / 100} onBlur={(e) => upd({ settings: { ...sel.settings, delivery_fee: Math.round(Number(e.target.value || 0) * 100) } } as any)} /></label>
          <label><input type="checkbox" checked={sel.settings?.accepting !== false} onChange={(e) => upd({ settings: { ...sel.settings, accepting: e.target.checked } } as any)} /> بيستقبل طلبات أونلاين</label></div>
        <small>موقع المطعم (للخريطة وحساب وقت الوصول): اضغط على الخريطة</small>
        <MapView height={240} pick={sel.settings?.lat && sel.settings?.lng ? { lat: Number(sel.settings.lat), lng: Number(sel.settings.lng) } : null} onPick={(p) => upd({ settings: { ...sel.settings, lat: p.lat, lng: p.lng } } as any)} />
        <div className="row">رابط صفحة الطلب للعملاء (بيتحط جوه QR): <span dir="ltr">{sel.settings?.order_url || ORDER_URL}?c={sel.code}</span></div>
        <small>الطاولات والـ QR والمنيو بيتعملوا من حساب مدير المطعم (شاشات: المنيو، الطاولات و QR).</small></div>}
      <h4>إعدادات الموظفين والرواتب</h4><div className="row">الإجازة الأسبوعية: {WEEKDAYS.map((d, i) => <label key={i}><input type="checkbox" checked={(so || [5]).includes(i)} onChange={(e) => upd({ settings: { ...sel.settings, weekly_off: e.target.checked ? [...(so || [5]), i] : (so || [5]).filter((x) => x !== i) } } as any)} />{d}</label>)}</div>
      <label>أجر اليوم <select value={sel.settings?.salary_basis || 'thirty'} onChange={(e) => upd({ settings: { ...sel.settings, salary_basis: e.target.value } } as any)}><option value="thirty">الراتب ÷ 30</option><option value="scheduled">الراتب ÷ أيام العمل</option></select></label>
      <h4>الفروع</h4>{branches.map((b) => <div key={b.id}>{b.name}</div>)}{sel.has_branches && <div className="row"><input placeholder="اسم فرع جديد" value={bn} onChange={(e) => setBn(e.target.value)} /><button onClick={addBranch}>إضافة فرع</button></div>}
      <h4>المستخدمين</h4>{users.map((u) => <div key={u.user_id} className="card"><div>{u.full_name} — <span dir="ltr">{u.username}@{sel.code}</span> — {ROLES.find((r) => r[0] === u.role)?.[1] || u.role} {u.is_active ? '' : '(موقوف)'} {u.branch_ids?.length ? '— ' + branches.filter((b) => u.branch_ids.includes(b.id)).map((b) => b.name).join('،') : ''}</div>
        <div className="row"><button onClick={() => setActive(u.user_id, !u.is_active)}>{u.is_active ? 'إيقاف' : 'تفعيل'}</button><button onClick={() => { setEdit(edit === u.user_id ? null : u.user_id); setEditScreens(u.screens || defaultScreens(u.role)); }}>الشاشات</button><input id={'pw-' + u.user_id} type="password" placeholder="كلمة سر جديدة" /><button onClick={() => resetPw(u.user_id)}>تغيير كلمة السر</button></div>
        {edit === u.user_id && <><Screens value={editScreens} onChange={setEditScreens} biz={sel.business_type} /><button className="pay" onClick={() => saveScreens(u.user_id)}>حفظ الشاشات</button></>}</div>)}
      <div className="card"><h4>مستخدم جديد</h4><input placeholder="الاسم" value={un} onChange={(e) => setUn(e.target.value)} /><input dir="ltr" placeholder="اسم المستخدم (إنجليزي)" value={uu} onChange={(e) => setUu(e.target.value)} /><input placeholder="كلمة السر" type="password" value={up} onChange={(e) => setUp(e.target.value)} />
        <select value={ur} onChange={(e) => { setUr(e.target.value as Role); setUs(defaultScreens(e.target.value as Role)); }}>{ROLES.filter(([k]) => k !== 'driver' || sel.business_type === 'restaurant').map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        {sel.has_branches && ur !== 'cfo' && <select value={ub} onChange={(e) => setUb(e.target.value)}><option value="">— الفرع —</option>{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>}
        <h4>الشاشات المسموحة</h4><Screens value={us} onChange={setUs} biz={sel.business_type} /><button className="pay" onClick={addUser}>إضافة مستخدم</button></div></div>}
  </div>);
}

import { useEffect, useState } from 'react';
import { db, tempClient } from './cloud';
type T = { id: string; name: string; business_type: string; has_branches: boolean; is_active: boolean };
const TYPES: [string, string][] = [['retail', 'محلات / تجزئة'], ['supermarket', 'سوبر ماركت'], ['pharmacy', 'صيدلية'], ['mall', 'مول'], ['restaurant', 'مطعم / كافيه'], ['other', 'أخرى']];
const ROLES: [string, string][] = [['cfo', 'المدير المالي العام'], ['accountant', 'محاسب فرع'], ['branch_manager', 'مدير فرع'], ['cashier', 'كاشير'], ['storekeeper', 'أمين مخزن']];
export default function Admin() {
  const [ts, setTs] = useState<T[]>([]); const [sel, setSel] = useState<T | null>(null); const [msg, setMsg] = useState('');
  const [branches, setBranches] = useState<any[]>([]); const [users, setUsers] = useState<any[]>([]);
  const [n, setN] = useState(''); const [bt, setBt] = useState('retail'); const [hb, setHb] = useState(false);
  const [bn, setBn] = useState(''); const [ue, setUe] = useState(''); const [up, setUp] = useState(''); const [un, setUn] = useState(''); const [ur, setUr] = useState('cashier'); const [ub, setUb] = useState('');
  const loadT = async () => { const { data } = await db().from('tenants').select('*').order('created_at', { ascending: false }); setTs(data || []); };
  const loadSel = async (t: T) => { setSel(t); const b = await db().from('branches').select('*').eq('tenant_id', t.id).order('name'); setBranches(b.data || []); const u = await db().from('profiles').select('user_id,full_name,role,branch_ids,is_active').eq('tenant_id', t.id); setUsers(u.data || []); };
  useEffect(() => { loadT(); }, []);
  const err = (e: any) => setMsg(e?.message || String(e));
  const addTenant = async () => {
    if (!n.trim()) return; const { data: t, error } = await db().from('tenants').insert({ name: n.trim(), business_type: bt, has_branches: hb }).select().single(); if (error) return err(error);
    // فرع أساسي + مخزن الفرع تلقائياً (الشركة ذات الفرع الواحد تشتغل بيه مباشرة)
    await addBranchTo(t.id, hb ? 'الفرع الرئيسي' : 'الفرع'); setN(''); setMsg('اتضافت الشركة'); await loadT(); loadSel(t);
  };
  const addBranchTo = async (tid: string, name: string) => {
    const { data: b, error } = await db().from('branches').insert({ tenant_id: tid, name }).select().single(); if (error) return err(error);
    const w = await db().from('warehouses').insert({ tenant_id: tid, branch_id: b.id, name: 'مخزن ' + name, kind: 'branch' }); if (w.error) err(w.error);
  };
  const addBranch = async () => { if (!sel || !bn.trim()) return; await addBranchTo(sel.id, bn.trim()); setBn(''); loadSel(sel); };
  const toggleBranches = async () => { if (!sel) return; const { error } = await db().from('tenants').update({ has_branches: !sel.has_branches }).eq('id', sel.id); if (error) return err(error); const t = { ...sel, has_branches: !sel.has_branches }; await loadT(); loadSel(t); };
  const toggleActive = async () => { if (!sel) return; const { error } = await db().from('tenants').update({ is_active: !sel.is_active }).eq('id', sel.id); if (error) return err(error); const t = { ...sel, is_active: !sel.is_active }; await loadT(); loadSel(t); };
  const addUser = async () => {
    if (!sel || !ue || up.length < 6) return setMsg('الإيميل وكلمة سر 6 حروف على الأقل');
    if (ur !== 'cfo' && ur !== 'storekeeper' && sel.has_branches && !ub) return setMsg('اختار الفرع للمستخدم');
    const tc = tempClient(); const { data, error } = await tc.auth.signUp({ email: ue.trim(), password: up });
    if (error || !data.user) return err(error || new Error('فشل إنشاء الحساب (تأكد إن تأكيد الإيميل مقفول في Supabase Auth)'));
    const bids = ub ? [ub] : ur === 'cfo' ? [] : branches.slice(0, 1).map((b) => b.id);
    const { error: e2 } = await db().from('profiles').upsert({ user_id: data.user.id, tenant_id: sel.id, role: ur, full_name: un || ue, branch_ids: bids }); if (e2) return err(e2);
    setUe(''); setUp(''); setUn(''); setMsg('اتضاف المستخدم'); loadSel(sel);
  };
  const setActive = async (uid: string, v: boolean) => { await db().from('profiles').update({ is_active: v }).eq('user_id', uid); if (sel) loadSel(sel); };
  return (<div className="pos"><h3>إدارة النظام (السوبر أدمن)</h3>{msg && <div className="msg" onClick={() => setMsg('')}>{msg}</div>}
    <div className="card"><h4>شركة جديدة (مول / سلسلة / صيدلية)</h4><input placeholder="اسم الشركة" value={n} onChange={(e) => setN(e.target.value)} />
      <select value={bt} onChange={(e) => setBt(e.target.value)}>{TYPES.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
      <label><input type="checkbox" checked={hb} onChange={(e) => setHb(e.target.checked)} /> لها أكثر من فرع</label><button className="pay" onClick={addTenant}>إضافة</button></div>
    <div className="card"><h4>الشركات</h4>{ts.map((t) => <div key={t.id}><button className={sel?.id === t.id ? 'on' : ''} onClick={() => loadSel(t)}>{t.name}</button> {TYPES.find((x) => x[0] === t.business_type)?.[1]} {t.has_branches ? '— فروع متعددة' : '— فرع واحد'} {t.is_active ? '' : '— موقوفة'}</div>)}</div>
    {sel && <div className="card"><h4>{sel.name}</h4><div className="row"><button onClick={toggleBranches}>{sel.has_branches ? 'تحويل لفرع واحد' : 'تفعيل الفروع المتعددة'}</button><button onClick={toggleActive}>{sel.is_active ? 'إيقاف الشركة' : 'تفعيل الشركة'}</button></div>
      <h4>الفروع</h4>{branches.map((b) => <div key={b.id}>{b.name}</div>)}
      {sel.has_branches && <div className="row"><input placeholder="اسم فرع جديد" value={bn} onChange={(e) => setBn(e.target.value)} /><button onClick={addBranch}>إضافة فرع</button></div>}
      <h4>المستخدمين</h4>{users.map((u) => <div key={u.user_id}>{u.full_name} — {ROLES.find((r) => r[0] === u.role)?.[1] || u.role} {u.is_active ? '' : '(موقوف)'} <button onClick={() => setActive(u.user_id, !u.is_active)}>{u.is_active ? 'إيقاف' : 'تفعيل'}</button></div>)}
      <div className="row"><input placeholder="الاسم" value={un} onChange={(e) => setUn(e.target.value)} /><input placeholder="الإيميل" value={ue} onChange={(e) => setUe(e.target.value)} /><input placeholder="كلمة السر" type="password" value={up} onChange={(e) => setUp(e.target.value)} />
        <select value={ur} onChange={(e) => setUr(e.target.value)}>{ROLES.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        {sel.has_branches && ur !== 'cfo' && <select value={ub} onChange={(e) => setUb(e.target.value)}><option value="">— الفرع —</option>{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>}
        <button className="pay" onClick={addUser}>إضافة مستخدم</button></div></div>}
  </div>);
}

import { useEffect, useState } from 'react';
import { db } from './cloud';
import { MODULES, defaultScreens, type Role } from '../core';
export const ROLES: [Role, string][] = [['cfo', 'المدير المالي العام'], ['accountant', 'محاسب'], ['branch_manager', 'مدير فرع'], ['cashier', 'موظف مبيعات (كاشير)'], ['storekeeper', 'موظف مخزن'], ['driver', 'طيار توصيل (مطاعم)']];
/** المحركات (مطعم/مقاولات) مش بتظهر خالص إلا لو السوبر أدمن فعّلها للشركة */
export const Screens = ({ value, onChange, biz, engines }: { value: string[]; onChange: (v: string[]) => void; biz?: string; engines?: string[] }) => (<div>{MODULES.filter((m) => (m.key !== 'restaurant' || (biz === 'restaurant' && (engines || []).includes('restaurant'))) && (m.key !== 'contracting' || (biz === 'contracting' && (engines || []).includes('contracting')))).map((m) => <div key={m.key}><b>{m.name}</b><div className="row">{m.screens.map((s) => <label key={s.key}><input type="checkbox" checked={value.includes(s.key)} onChange={(e) => onChange(e.target.checked ? [...value, s.key] : value.filter((x) => x !== s.key))} /> {s.name}</label>)}</div></div>)}</div>);
interface Br { id: string; name: string }
/** تعيين الموظفين بالإيميل (دخول جوجل) + الدور والفرع والشاشات. بيشتغل للدعم (أي شركة) وللمدير المالي (شركته). */
export default function Team({ tenantId, biz, engines, hasBranches, branches, isSuper }: { tenantId: string; biz: string; engines: string[]; hasBranches: boolean; branches: Br[]; isSuper: boolean }) {
  const [users, setUsers] = useState<any[]>([]); const [inv, setInv] = useState<any[]>([]); const [msg, setMsg] = useState(''); const [edit, setEdit] = useState<string | null>(null); const [es, setEs] = useState<string[]>([]); const [eb, setEb] = useState<string[]>([]);
  const [em, setEm] = useState(''); const [nm, setNm] = useState(''); const [role, setRole] = useState<Role>('cashier'); const [br, setBr] = useState<string[]>([]); const [sc, setSc] = useState<string[]>(defaultScreens('cashier'));
  const load = async () => { setUsers((await db().from('profiles').select('user_id,full_name,email,username,role,branch_ids,screens,is_active').eq('tenant_id', tenantId)).data || []); setInv((await db().from('invites').select('*').eq('tenant_id', tenantId).is('claimed_at', null)).data || []); };
  useEffect(() => { load(); setEdit(null); }, [tenantId]);
  const roles = ROLES.filter(([k]) => (isSuper || k !== 'cfo') && (k !== 'driver' || (biz === 'restaurant' && engines.includes('restaurant'))));
  const add = async () => {
    const e = em.trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return setMsg('اكتب إيميل جوجل صحيح');
    if (!['cfo', 'storekeeper', 'driver'].includes(role) && hasBranches && !br.length) return setMsg('اختار الفرع للموظف');
    const { error } = await db().from('invites').upsert({ email: e, tenant_id: tenantId, role, full_name: nm.trim() || null, branch_ids: br.length ? br : (role === 'cfo' || !hasBranches ? branches.slice(0, role === 'cfo' ? 0 : 1).map((b) => b.id) : []), screens: sc });
    if (error) return setMsg(error.message.includes('row-level') ? 'الإيميل ده مستخدم لشركة تانية' : error.message);
    setEm(''); setNm(''); setMsg('اتضاف. أول ما يدخل بحساب جوجل ده هيتفعّل تلقائي.'); load();
  };
  const upd = async (u: any, patch: { active?: boolean; screens?: string[]; branches?: string[] }) => {
    const args = { p_user: u.user_id, p_branch_ids: patch.branches ?? null, p_screens: patch.screens ?? null, p_active: patch.active ?? null, p_set_screens: !!patch.screens, p_set_branches: !!patch.branches };
    const r = isSuper ? await db().from('profiles').update({ ...(patch.active !== undefined && { is_active: patch.active }), ...(patch.screens && { screens: patch.screens }), ...(patch.branches && { branch_ids: patch.branches }) }).eq('user_id', u.user_id) : await db().rpc('nv_team_update', args);
    if (r.error) return setMsg(r.error.message); setEdit(null); load();
  };
  const delInv = async (e: string) => { await db().from('invites').delete().eq('email', e); load(); };
  const bname = (ids: string[]) => branches.filter((b) => ids?.includes(b.id)).map((b) => b.name).join('، ');
  return (<div className="card"><h4>الموظفين والصلاحيات</h4>{msg && <div className="msg" onClick={() => setMsg('')}>{msg}</div>}
    {users.map((u) => <div key={u.user_id} className="card"><div>{u.full_name} — <span dir="ltr">{u.email || u.username}</span> — {ROLES.find((r) => r[0] === u.role)?.[1] || u.role} {u.is_active ? '' : '(موقوف)'} {u.branch_ids?.length ? '— ' + bname(u.branch_ids) : ''}</div>
      {(isSuper || !['cfo', 'super_admin'].includes(u.role)) && <div className="row"><button onClick={() => upd(u, { active: !u.is_active })}>{u.is_active ? 'إيقاف' : 'تفعيل'}</button><button onClick={() => { setEdit(edit === u.user_id ? null : u.user_id); setEs(u.screens || defaultScreens(u.role)); setEb(u.branch_ids || []); }}>الشاشات والفرع</button></div>}
      {edit === u.user_id && <>{hasBranches && <div className="row">الفروع: {branches.map((b) => <label key={b.id}><input type="checkbox" checked={eb.includes(b.id)} onChange={(e) => setEb(e.target.checked ? [...eb, b.id] : eb.filter((x) => x !== b.id))} /> {b.name}</label>)}</div>}<Screens value={es} onChange={setEs} biz={biz} engines={engines} /><button className="pay" onClick={() => upd(u, { screens: es, branches: hasBranches ? eb : undefined })}>حفظ</button></>}</div>)}
    {inv.length > 0 && <><h4>دعوات لسه ما دخلتش</h4>{inv.map((i) => <div key={i.email} className="row"><span dir="ltr">{i.email}</span><span>{ROLES.find((r) => r[0] === i.role)?.[1]}</span><button className="danger" onClick={() => delInv(i.email)}>حذف</button></div>)}</>}
    <div className="card"><h4>إضافة موظف (إيميل جوجل)</h4><input placeholder="الاسم" value={nm} onChange={(e) => setNm(e.target.value)} /><input dir="ltr" type="email" placeholder="الإيميل (حساب جوجل)" value={em} onChange={(e) => setEm(e.target.value)} />
      <select value={role} onChange={(e) => { setRole(e.target.value as Role); setSc(defaultScreens(e.target.value as Role)); }}>{roles.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
      {hasBranches && role !== 'cfo' && <div className="row">الفرع: {branches.map((b) => <label key={b.id}><input type="checkbox" checked={br.includes(b.id)} onChange={(e) => setBr(e.target.checked ? [...br, b.id] : br.filter((x) => x !== b.id))} /> {b.name}</label>)}</div>}
      <h4>الشاشات المسموحة</h4><Screens value={sc} onChange={setSc} biz={biz} engines={engines} /><button className="pay" onClick={add}>إضافة</button></div></div>);
}

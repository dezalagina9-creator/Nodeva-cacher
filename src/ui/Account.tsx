import { useT } from './i18n';
import { useState } from 'react';
import { fmt, subBanner, subscriptionAmount } from '../core';
import { db } from './cloud';
import { setMyPassword, hasOfflinePassword, rememberUsername, type Ctx } from './session';
import { useEffect } from 'react';
const D = (s: string | null) => (s ? new Date(s).toLocaleDateString('ar-EG') : '—');
/** حسابي: حالة الاشتراك والدفع بالتحويل البنكي + حذف الحساب (مطلوب من أبل) */
export default function Account({ ctx, onDeleted, onRefresh }: { ctx: Ctx; onDeleted: () => void; onRefresh: () => void }) {
  const sub = ctx.sub; const [months, setMonths] = useState(1); const [ref, setRef] = useState(''); const [note, setNote] = useState(''); const [msg, setMsg] = useState(''); const [confirm, setConfirm] = useState(false);
  const [wa, setWa] = useState(''); const [pw, setPw] = useState(''); const [pmsg, setPmsg] = useState('');
  useEffect(() => { db().rpc('nv_contact').then(({ data }) => setWa(((data as any)?.whatsapp || '').replace(/\D/g, ''))).catch(() => {}); }, []);
  const waLink = (text: string) => `https://wa.me/${wa}?text=${encodeURIComponent(text)}`;
  const savePw = async () => { setPmsg(''); try { await setMyPassword(ctx.email, pw); setPw(''); setPmsg('اتحفظت كلمة السر. تقدر تدخل بيها بالإيميل، وبدون إنترنت كمان.'); } catch (e: any) { setPmsg(e.message); } };
  const isOwner = ctx.profile.role === 'cfo'; const price = sub ? subscriptionAmount(sub.price_per_branch, sub.planned_branches, months) : 0; const b = sub ? subBanner(sub.state, sub.days_left) : 'none';
  const send = async () => { setMsg(''); const { error } = await db().rpc('nv_request_payment', { p_months: months, p_reference: ref, p_note: note || null }); if (error) return setMsg(error.message === 'reference_required' ? 'اكتب رقم عملية التحويل' : error.message); setRef(''); setNote(''); setMsg('اتبعت طلبك. هيتفعّل الاشتراك بعد مراجعة التحويل.'); onRefresh(); };
  const del = async () => { const { error } = await db().rpc('nv_delete_account'); if (error) return setMsg(error.message === 'forbidden' ? 'حساب مدير المنصة مينفعش يتحذف من هنا' : error.message); await db().auth.signOut(); onDeleted(); };
  return (<div className="pos">
    <UsernameCard ctx={ctx} />
    <RadiusCard />
    <div className="card"><h3>الدخول بالإيميل وكلمة السر</h3><p>حدد كلمة سر عشان تقدر تدخل بإيميلك <b dir="ltr">{ctx.email}</b> من غير جوجل، وبدون إنترنت (للمحلات اللي مفيهاش نت). لازم تحددها وإنت أونلاين مرة واحدة.</p>
      <div className="row"><input type="password" autoComplete="new-password" placeholder="كلمة سر جديدة (6 على الأقل)" value={pw} onChange={(e) => setPw(e.target.value)} /><button className="pay" disabled={pw.length < 6 || !navigator.onLine} onClick={savePw}>حفظ كلمة السر</button>{hasOfflinePassword(ctx.email) && <span className="chip ready">مفعّل على الجهاز ده</span>}</div>{pmsg && <div className="msg">{pmsg}</div>}</div>
    {sub && <div className="card"><h3>الاشتراك</h3>
      <div className="row"><span className={'chip ' + (sub.state === 'expired' || sub.state === 'suspended' ? 'cancelled' : sub.state === 'trial' ? 'new' : 'ready')}>{sub.state === 'trial' ? 'تجربة مجانية' : sub.state === 'active' ? 'مشترك' : sub.state === 'expired' ? 'منتهي' : 'موقوف'}</span>
        {sub.days_left != null && sub.state !== 'expired' && <span>باقي {sub.days_left} يوم</span>}<small>ينتهي: {D(sub.state === 'trial' ? sub.trial_ends_at : sub.subscription_until)}</small></div>
      {(b === 'trial_warn' || b === 'renew_warn' || b === 'expired') && <div className="msg">{b === 'expired' ? 'الاشتراك انتهى. حوّل المبلغ وابعت رقم العملية عشان يتفعّل تاني. بياناتك محفوظة.' : 'الاشتراك قرّب يخلص. حوّل المبلغ قبل الانتهاء عشان ما يتوقفش الشغل.'}</div>}
      {sub.last_request && <div className="row"><span className={'chip ' + (sub.last_request.status === 'pending' ? 'new' : sub.last_request.status === 'approved' ? 'ready' : 'cancelled')}>آخر طلب: {sub.last_request.status === 'pending' ? 'قيد المراجعة' : sub.last_request.status === 'approved' ? 'اتفعّل' : 'مرفوض'}</span><small dir="ltr">{sub.last_request.reference}</small></div>}
      {isOwner ? <>
        <h3>الدفع بالتحويل البنكي</h3><p style={{ whiteSpace: 'pre-wrap' }}>{sub.bank_info || '—'}</p>
        <div className="row"><label>المدة <select value={months} onChange={(e) => setMonths(Number(e.target.value))}>{[1, 3, 6, 12].map((m) => <option key={m} value={m}>{m} شهر</option>)}</select></label><b>المبلغ: {fmt(price, ctx.currency)}</b><small>({sub.planned_branches} فرع × {months} شهر)</small></div>
        <input dir="ltr" placeholder="رقم عملية التحويل / المرجع" value={ref} onChange={(e) => setRef(e.target.value)} /><input placeholder="ملاحظة (اختياري)" value={note} onChange={(e) => setNote(e.target.value)} />
        <button className="pay" disabled={!ref.trim()} onClick={send}>أرسلت التحويل</button>
        {wa && <div className="row"><a className="pay" style={{ textDecoration: 'none', padding: '10px 14px' }} href={waLink(`عايز أدفع اشتراك ${ctx.tenantCode || ''} (${months} شهر)`)} target="_blank" rel="noreferrer">ادفع / تواصل معانا على واتساب</a></div>}</> : <p>الاشتراك بيديره صاحب العمل.</p>}</div>}
    {msg && <div className="msg">{msg}</div>}
    {isOwner && wa && <div className="card"><h3>تغيير نوع النشاط</h3><p>تغيير النشاط بيمسح كل البيانات القديمة، وبيتم عن طريق الدعم.</p><a href={waLink(`عايز أغيّر نوع النشاط لـ ${ctx.tenantCode || ''}`)} target="_blank" rel="noreferrer">اطلب التغيير على واتساب</a></div>}
    <div className="card"><h3>حذف الحساب</h3><p>حذف حسابك نهائي. لو انت صاحب العمل الوحيد، الشركة هتتوقف.</p>
      {!confirm ? <button className="danger" onClick={() => setConfirm(true)}>حذف حسابي</button> : <div className="row"><b>متأكد؟</b><button className="danger" onClick={del}>أيوه، احذف</button><button onClick={() => setConfirm(false)}>لأ</button></div>}</div></div>);
}

type UState = 'idle' | 'checking' | 'ok' | 'taken' | 'invalid' | 'saved';
/** اسم المستخدم: بيتفحص وإنت بتكتب. لو مكرر أو غير صالح بيظهر تحت الخانة بالأحمر */
function UsernameCard({ ctx }: { ctx: Ctx }) {
  const [cur, setCur] = useState(''); const [v, setV] = useState(''); const [st, setSt] = useState<UState>('idle');
  useEffect(() => { db().from('profiles').select('username').eq('user_id', ctx.profile.user_id).maybeSingle().then(({ data }) => { const u = (data as any)?.username || ''; if (u && !/[@]/.test(u) && /^[a-z0-9._-]{3,30}$/.test(u)) { setCur(u); setV(u); } }); }, []);
  useEffect(() => { const x = v.trim().toLowerCase(); if (!x || x === cur) { setSt('idle'); return; } setSt('checking'); const id = setTimeout(async () => { const { data, error } = await db().rpc('nv_username_check', { p_username: x }); setSt(error ? 'invalid' : (data as UState)); }, 400); return () => clearTimeout(id); }, [v]);
  const save = async () => { const { data } = await db().rpc('nv_set_username', { p_username: v.trim().toLowerCase() }); if (data === 'ok') { setCur(v.trim().toLowerCase()); rememberUsername(ctx.email, v); setSt('saved'); } else setSt((data as UState) || 'invalid'); };
  return (<div className="card"><h3>اسم المستخدم</h3><p>تقدر تدخل باسم المستخدم بدل الإيميل (مع كلمة السر). الإيميل: <b dir="ltr">{ctx.email}</b></p>
    <input dir="ltr" autoCapitalize="none" autoCorrect="off" placeholder="اسم المستخدم (حروف إنجليزي وأرقام، 3 على الأقل)" value={v} onChange={(e) => setV(e.target.value.replace(/\s/g, ''))} style={st === 'taken' || st === 'invalid' ? { borderColor: 'var(--bad)' } : undefined} />
    {(st === 'taken' || st === 'invalid') && <div className="hint-bad">{st === 'taken' ? 'الاسم مكرر أو غير نشط أو غير مفعّل، اكتب اسم جديد' : 'الاسم لازم يكون 3 إلى 30 حرف إنجليزي أو رقم أو . _ -'}</div>}
    {st === 'ok' && <div className="hint-ok">الاسم متاح</div>}{st === 'saved' && <div className="hint-ok">اتحفظ اسم المستخدم</div>}
    <button className="pay" disabled={st !== 'ok' || !navigator.onLine} onClick={save}>حفظ اسم المستخدم</button></div>);
}

function RadiusCard() {
  const t = useT(); const get = () => { try { return localStorage.getItem('nv_radius') || '10'; } catch { return '10'; } }; const [v, setV] = useState(get());
  const set = (x: string) => { setV(x); try { localStorage.setItem('nv_radius', x); } catch { /* ignore */ } };
  return (<div className="card"><b>{t('محيط البحث عن المحلات')}</b><small> {t('بيتطبق على البحث في دليل المحلات حواليك.')}</small><div className="row">{['1', '3', '5', '10', '25', 'all'].map((k) => <button key={k} type="button" className={v === k ? 'on' : ''} onClick={() => set(k)}>{k === 'all' ? t('الكل') : k + ' ' + t('كم')}</button>)}</div></div>);
}

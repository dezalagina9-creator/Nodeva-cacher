import { useMemo, useState } from 'react';
import { ACTIVITIES, ACTIVITY_GROUPS, businessTypeFor, TRIAL_DAYS, CODE_RE, loginToEmail, looksLikePhone } from '../core';
import { db } from './cloud';
import { loadContext, type Ctx } from './session';
import { Mark } from './Logo';
import { useLang } from './i18n';
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 20);
const ERR: Record<string, string> = { code_taken: 'كود الشركة مستخدم، جرّب كود تاني', bad_code: 'الكود حروف إنجليزي وأرقام وشرطة (2 إلى 20)', bad_branches: 'عدد الفروع من 1 إلى 50', already_has_company: 'الحساب ده عنده شركة فعلاً. سجّل دخول.' };
/** تسجيل صاحب عمل جديد: تجربة 15 يوم من غير دفع */
export default function Signup({ onCtx, onBack }: { onCtx: (c: Ctx) => void; onBack: () => void }) {
  const l = useLang(); const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [owner, setOwner] = useState(''); const [name, setName] = useState(''); const [code, setCode] = useState(''); const [edited, setEdited] = useState(false);
  const [acts, setActs] = useState<string[]>([]); const [br, setBr] = useState('1'); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const biz = useMemo(() => businessTypeFor(acts), [acts]);
  const toggle = (k: string) => setActs((a) => (a.includes(k) ? a.filter((x) => x !== k) : [...a, k]));
  const go = async () => {
    setMsg(''); const c = code.trim().toLowerCase();
    let ident = ''; try { ident = loginToEmail(email); if (!looksLikePhone(email) && !/^\S+@\S+\.\S+$/.test(ident)) throw 0; } catch { return setMsg('اكتب إيميل صحيح أو رقم تليفون'); } if (pw.length < 6) return setMsg('كلمة السر 6 حروف على الأقل'); if (!name.trim()) return setMsg('اكتب اسم نشاطك'); if (!CODE_RE.test(c)) return setMsg(ERR.bad_code); if (!acts.length) return setMsg('اختار نشاط واحد على الأقل'); const n = Math.floor(Number(br)); if (!(n >= 1 && n <= 50)) return setMsg(ERR.bad_branches);
    setBusy(true);
    try {
      let { data, error } = await db().auth.signUp({ email: ident, password: pw });
      if (error && /already/i.test(error.message)) { const r = await db().auth.signInWithPassword({ email: ident, password: pw }); if (r.error) throw new Error('الإيميل ده مسجّل قبل كده. اكتب كلمة السر الصح أو ادخل من شاشة الدخول.'); data = r.data as any; error = null; }
      if (error) throw error;
      if (!data.session) { const r = await db().auth.signInWithPassword({ email: ident, password: pw }); if (r.error) throw new Error('لازم تأكّد الإيميل الأول (اتبعتلك رسالة)، وبعدين ادخل.'); }
      const { error: e2 } = await db().rpc('nv_signup_company', { p_name: name.trim(), p_code: c, p_activities: acts, p_biz: biz, p_branches: n, p_owner_name: owner.trim() || null });
      if (e2) throw new Error(ERR[e2.message] || e2.message);
      onCtx(await loadContext(ident));
    } catch (e: any) { setMsg(e.message || String(e)); } finally { setBusy(false); }
  };
  return (<div className="login"><div className="box" style={{ width: 'min(560px,100%)' }}>
    <div className="brand"><Mark size={56} /><div className="name">ابدأ تجربة مجانية {TRIAL_DAYS} يوم</div><div className="tag">من غير بطاقة ولا دفع دلوقتي</div></div>
    <input type="text" dir="ltr" autoComplete="username" placeholder="الإيميل أو رقم التليفون" value={email} onChange={(e) => setEmail(e.target.value)} /><input type="password" autoComplete="new-password" placeholder="كلمة السر (6 على الأقل)" value={pw} onChange={(e) => setPw(e.target.value)} />
    <input placeholder="اسمك" value={owner} onChange={(e) => setOwner(e.target.value)} />
    <input placeholder="اسم النشاط / الشركة" value={name} onChange={(e) => { setName(e.target.value); if (!edited) setCode(slug(e.target.value)); }} />
    <input dir="ltr" placeholder="كود النشاط (إنجليزي، بيدخل بيه الموظفين)" value={code} onChange={(e) => { setCode(e.target.value); setEdited(true); }} />
    <h3>نوع النشاط (اختار واحد أو أكتر)</h3>
    {ACTIVITY_GROUPS.map((g) => <div key={g.key}><b>{l === 'ar' ? g.ar : g.en}</b><div className="row" style={{ marginTop: 4 }}>{ACTIVITIES.filter((a) => a.group === g.key).map((a) => <button type="button" key={a.key} className={acts.includes(a.key) ? 'on' : ''} onClick={() => toggle(a.key)}>{l === 'ar' ? a.ar : a.en}</button>)}</div></div>)}
    <label>عدد الفروع <input type="number" min="1" max="50" style={{ width: 90 }} value={br} onChange={(e) => setBr(e.target.value)} /></label>
    {msg && <div className="msg">{msg}</div>}
    <button className="pay" disabled={busy} onClick={go}>{busy ? '…' : `ابدأ التجربة (${TRIAL_DAYS} يوم)`}</button><button type="button" onClick={onBack}>رجوع</button></div></div>);
}

import { useState } from 'react';
import { resetStart, resetFinish, type Ctx } from './session';
import { useT } from './i18n';
/** نسيت كلمة السر: (1) الإيميل ← (2) الكود اللي وصل على الإيميل + كلمة سر جديدة */
export default function Forgot({ onBack, onCtx }: { onBack: () => void; onCtx: (c: Ctx) => void }) {
  const t = useT(); const [step, setStep] = useState<1 | 2>(1); const [email, setEmail] = useState(''); const [code, setCode] = useState(''); const [pw, setPw] = useState(''); const [pw2, setPw2] = useState(''); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const send = async () => { setMsg(''); setBusy(true); try { await resetStart(email); setStep(2); } catch (e: any) { setMsg(t(e.message)); } setBusy(false); };
  const fin = async () => { setMsg(''); if (pw !== pw2) return setMsg(t('كلمتين السر مش متطابقين')); setBusy(true); try { onCtx(await resetFinish(email, code, pw)); } catch (e: any) { setMsg(t(e.message)); } setBusy(false); };
  return (<div className="login"><form className="box" onSubmit={(e) => { e.preventDefault(); step === 1 ? send() : fin(); }}>
    <div className="brand"><div className="name">{t('نسيت كلمة السر')}</div><div className="tag">{step === 1 ? t('اكتب الإيميل المسجّل وهنبعتلك كود') : t('اكتب الكود اللي وصلك وحدد كلمة سر جديدة')}</div></div>
    {step === 1 ? <>
      <input dir="ltr" type="email" autoComplete="email" autoCapitalize="none" placeholder={t('البريد الإلكتروني')} value={email} onChange={(e) => setEmail(e.target.value)} />
      <button className="pay" type="submit" disabled={busy || !email.includes('@')}>{busy ? '…' : t('تأكيد')}</button></> : <>
      <small dir="ltr">{email}</small>
      <input dir="ltr" inputMode="numeric" autoComplete="one-time-code" placeholder={t('الكود (من الإيميل)')} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 10))} />
      <input type="password" autoComplete="new-password" placeholder={t('كلمة السر الجديدة (6 على الأقل)')} value={pw} onChange={(e) => setPw(e.target.value)} />
      <input type="password" autoComplete="new-password" placeholder={t('أعد كتابة كلمة السر')} value={pw2} onChange={(e) => setPw2(e.target.value)} />
      <button className="pay" type="submit" disabled={busy || code.length < 6 || pw.length < 6}>{busy ? '…' : t('حفظ ودخول')}</button>
      <button type="button" disabled={busy} onClick={send}>{t('ابعت الكود تاني')}</button></>}
    {msg && <div className="msg">{msg}</div>}<button type="button" onClick={onBack}>{t('رجوع لتسجيل الدخول')}</button></form></div>);
}

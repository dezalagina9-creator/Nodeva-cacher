import { useMemo, useState } from 'react';
import { ACTIVITIES, ACTIVITY_GROUPS, businessTypeFor, recommendedModules } from '../core';
import ModulePicker from './ModulePicker';
import { db } from './cloud';
import { AnimatedLogo } from './Logo';
import { useLang } from './i18n';
/** أول دخول للمالك: يختار نوع النشاط (مرة واحدة). تغييره بعد كده بيتم من الدعم وبيمسح البيانات القديمة. */
export default function Activity({ name, onDone, onOut }: { name: string; onDone: () => void; onOut: () => void }) {
  const l = useLang(); const [acts, setActs] = useState<string[]>([]); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false); const biz = useMemo(() => businessTypeFor(acts), [acts]); const [step, setStep] = useState<1 | 2>(1); const [mods, setMods] = useState<string[]>([]);
  const toggle = (k: string) => setActs((a) => (a.includes(k) ? a.filter((x) => x !== k) : [...a, k]));
  const next = () => { if (!acts.length) return setMsg('اختار نشاط واحد على الأقل'); setMsg(''); setMods(recommendedModules(acts)); setStep(2); };
  const go = async () => { setBusy(true); const { error } = await db().rpc('nv_set_activities', { p_activities: acts, p_biz: biz }); if (error && !/already_set/.test(error.message)) { setBusy(false); return setMsg(error.message); } const r2 = await db().rpc('nv_set_modules', { p_modules: mods }); setBusy(false); if (r2.error) return setMsg(r2.error.message); onDone(); };
  if (step === 2) return (<div className="login"><div className="box" style={{ width: 'min(560px,100%)' }}>
    <div className="brand"><AnimatedLogo size={64} /><div className="name">{l === 'ar' ? 'إيه اللي نظامك محتاجه؟' : 'What does your business need?'}</div><div className="tag">{l === 'ar' ? 'فعّل بس المديولات اللي هتستخدمها. تقدر تغيّرها بعد كده من إعدادات النشاط.' : 'Turn on only the modules you will use. You can change this later in settings.'}</div></div>
    <ModulePicker value={mods} onChange={setMods} />
    {msg && <div className="msg">{msg}</div>}
    <button className="pay" disabled={busy} onClick={go}>{busy ? '…' : (l === 'ar' ? 'ابدأ' : 'Start')}</button><button type="button" onClick={() => setStep(1)}>{l === 'ar' ? 'رجوع' : 'Back'}</button></div></div>);
  return (<div className="login"><div className="box" style={{ width: 'min(560px,100%)' }}>
    <div className="brand"><AnimatedLogo size={64} /><div className="name">{name}</div><div className="tag">إيه مجال نشاطك؟ (اختار اللي بتقدّمه شركتك أو محلك)</div></div>
    <div className="msg">تنبيه: نوع النشاط بيتحدد مرة واحدة. لو غيّرته بعد كده، بيتم مسح كل البيانات القديمة، ولازم تتواصل مع الدعم.</div>
    {ACTIVITY_GROUPS.map((g) => <div key={g.key}><b>{l === 'ar' ? g.ar : g.en}</b><div className="row" style={{ marginTop: 4 }}>{ACTIVITIES.filter((a) => a.group === g.key).map((a) => <button type="button" key={a.key} className={acts.includes(a.key) ? 'on' : ''} onClick={() => toggle(a.key)}>{l === 'ar' ? a.ar : a.en}</button>)}</div></div>)}
    {msg && <div className="msg">{msg}</div>}
    <button className="pay" disabled={!acts.length} onClick={next}>{l === 'ar' ? 'التالي' : 'Next'}</button><button type="button" onClick={onOut}>خروج</button></div></div>);
}

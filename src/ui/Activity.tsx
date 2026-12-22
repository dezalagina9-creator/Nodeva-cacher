import { useMemo, useState } from 'react';
import { ACTIVITIES, ACTIVITY_GROUPS, businessTypeFor } from '../core';
import { db } from './cloud';
import { AnimatedLogo } from './Logo';
import { useLang } from './i18n';
/** أول دخول للمالك: يختار نوع النشاط (مرة واحدة). تغييره بعد كده بيتم من الدعم وبيمسح البيانات القديمة. */
export default function Activity({ name, onDone, onOut }: { name: string; onDone: () => void; onOut: () => void }) {
  const l = useLang(); const [acts, setActs] = useState<string[]>([]); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false); const biz = useMemo(() => businessTypeFor(acts), [acts]);
  const toggle = (k: string) => setActs((a) => (a.includes(k) ? a.filter((x) => x !== k) : [...a, k]));
  const go = async () => { if (!acts.length) return setMsg('اختار نشاط واحد على الأقل'); setBusy(true); const { error } = await db().rpc('nv_set_activities', { p_activities: acts, p_biz: biz }); setBusy(false); if (error) return setMsg(error.message); onDone(); };
  return (<div className="login"><div className="box" style={{ width: 'min(560px,100%)' }}>
    <div className="brand"><AnimatedLogo size={64} /><div className="name">{name}</div><div className="tag">إيه مجال نشاطك؟ (اختار اللي بتقدّمه شركتك أو محلك)</div></div>
    <div className="msg">تنبيه: نوع النشاط بيتحدد مرة واحدة. لو غيّرته بعد كده، بيتم مسح كل البيانات القديمة، ولازم تتواصل مع الدعم.</div>
    {ACTIVITY_GROUPS.map((g) => <div key={g.key}><b>{l === 'ar' ? g.ar : g.en}</b><div className="row" style={{ marginTop: 4 }}>{ACTIVITIES.filter((a) => a.group === g.key).map((a) => <button type="button" key={a.key} className={acts.includes(a.key) ? 'on' : ''} onClick={() => toggle(a.key)}>{l === 'ar' ? a.ar : a.en}</button>)}</div></div>)}
    {msg && <div className="msg">{msg}</div>}
    <button className="pay" disabled={busy || !acts.length} onClick={go}>{busy ? '…' : 'تأكيد'}</button><button type="button" onClick={onOut}>خروج</button></div></div>);
}

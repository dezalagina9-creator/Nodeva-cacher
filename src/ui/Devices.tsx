import { useEffect, useRef, useState } from 'react';
import { db } from './cloud';
import { useT, useLang } from './i18n';
import type { Ctx } from './session';

const DEV_KEY = 'nv_device_id';
const kindNow = (): 'phone' | 'computer' | 'tablet' => { const u = navigator.userAgent; return /iPad|Tablet/i.test(u) ? 'tablet' : /Android.+Mobile|iPhone|Mobile/i.test(u) ? 'phone' : 'computer'; };
const nameNow = () => { const u = navigator.userAgent; const os = /Windows/i.test(u) ? 'Windows' : /Android/i.test(u) ? 'Android' : /iPhone|iPad|iOS/i.test(u) ? 'iOS' : /Mac/i.test(u) ? 'Mac' : /Linux/i.test(u) ? 'Linux' : 'Device'; return `${os} ${kindNow() === 'computer' ? 'PC' : kindNow() === 'tablet' ? 'Tablet' : 'Phone'}`; };
export const speak = (text: string, lang: 'ar' | 'en') => { try { const s = window.speechSynthesis; if (!s) return; const u = new SpeechSynthesisUtterance(text); u.lang = lang === 'ar' ? 'ar-EG' : 'en-US'; s.cancel(); s.speak(u); } catch { /* ignore */ } };

/** يستقبل لحظياً أي ربط جهاز جديد على نفس النشاط، يعرض إشعار ويقرأه بصوت (على كل الأجهزة المفتوحة) */
export function DeviceAlerts({ tid }: { tid: string }) {
  const t = useT(); const lang = useLang(); const [msg, setMsg] = useState('');
  useEffect(() => {
    if (!navigator.onLine) return;
    const ch = db().channel('dl-' + tid).on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'device_links', filter: `tenant_id=eq.${tid}` }, (p: any) => {
      const r = p.new; if (r?.status !== 'linked' || p.old?.status === 'linked') return;
      const m = (lang === 'ar' ? 'تم ربط جهاز ' : 'Device linked: ') + r.name; setMsg(m); speak(m, lang); setTimeout(() => setMsg(''), 8000);
    }).subscribe();
    return () => { db().removeChannel(ch); };
  }, [tid, lang]);
  if (!msg) return null;
  return <div className="toast" role="status" onClick={() => setMsg('')}>✓ {msg}<small> {t('اضغط للإغلاق')}</small></div>;
}

type Dev = { id: string; name: string; kind: string; status: string; code: string; created_at: string; last_seen: string; user_id: string };
export default function Devices({ ctx }: { ctx: Ctx }) {
  const t = useT(); const lang = useLang(); const tid = ctx.profile.tenant_id!; const [rows, setRows] = useState<Dev[]>([]); const [code, setCode] = useState(''); const [msg, setMsg] = useState(''); const [mine, setMine] = useState<Dev | null>(null); const [busy, setBusy] = useState(false); const [pin, setPin] = useState('');
  const me = useRef(localStorage.getItem(DEV_KEY) || '');
  const load = async () => { const { data } = await db().from('device_links').select('*').order('created_at', { ascending: false }).limit(100); const list = (data as Dev[]) || []; setRows(list); setMine(list.find((x) => x.id === me.current) || null); };
  useEffect(() => { load(); const ch = db().channel('dlist-' + tid).on('postgres_changes', { event: '*', schema: 'public', table: 'device_links', filter: `tenant_id=eq.${tid}` }, () => load()).subscribe(); return () => { db().removeChannel(ch); }; }, []);
  useEffect(() => { if (!mine || mine.status !== 'linked') return; const id = setInterval(() => db().from('device_links').update({ last_seen: new Date().toISOString() }).eq('id', mine.id), 60000); return () => clearInterval(id); }, [mine?.id, mine?.status]);
  const show = async () => {
    setBusy(true); const c = String(Math.floor(100000 + Math.random() * 900000)); const id = crypto.randomUUID();
    const { error } = await db().from('device_links').insert({ id, tenant_id: tid, code: c, name: nameNow(), kind: kindNow() }); setBusy(false);
    if (error) return setMsg(error.message); me.current = id; localStorage.setItem(DEV_KEY, id); setPin(c); load();
  };
  const link = async () => { setBusy(true); const { data, error } = await db().rpc('nv_link_device', { p_code: code }); setBusy(false); if (error) return setMsg(error.message.includes('bad_code') ? t('الكود غلط أو انتهت صلاحيته (10 دقايق). اطلب كود جديد.') : error.message); setCode(''); setMsg(t('تم الربط: ') + data); };
  const del = async (id: string) => { if (!window.confirm(t('فك ربط الجهاز ده؟'))) return; await db().from('device_links').delete().eq('id', id); if (id === me.current) { localStorage.removeItem(DEV_KEY); me.current = ''; setPin(''); } load(); };
  const linked = rows.filter((r) => r.status === 'linked'); const ago = (d: string) => { const m = Math.round((Date.now() - new Date(d).getTime()) / 60000); return m < 2 ? t('متصل الآن') : m < 60 ? `${m} ${t('دقيقة')}` : new Date(d).toLocaleString(lang === 'en' ? 'en-GB' : 'ar-EG'); };
  return (<div className="pos"><h3>{t('ربط الأجهزة')}</h3>{msg && <div className="msg" onClick={() => setMsg('')}>{msg}</div>}
    <div className="card"><b>{t('اربط جهاز تاني بالنشاط')}</b><small> {t('مثلاً كمبيوتر المحل: افتحه على نفس الحساب، اضغط «اعرض الكود»، وبعدين اكتب الكود هنا من الموبايل. لو الكمبيوتر معندوش واي فاي، شغّل نقطة اتصال (Hotspot) من الموبايل.')}</small>
      <div className="row"><input dir="ltr" inputMode="numeric" maxLength={6} placeholder="000000" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} style={{ width: 120, fontSize: 20, letterSpacing: 4, textAlign: 'center' }} /><button className="pay" disabled={busy || code.length !== 6} onClick={link}>{t('اربط')}</button></div></div>
    <div className="card"><b>{t('الجهاز ده')}</b>{mine?.status === 'linked' ? <div className="row"><span>✓ {t('مربوط باسم')} {mine.name}</span><button onClick={() => del(mine.id)}>{t('فك الربط')}</button></div>
      : pin && mine ? <div><div style={{ fontSize: 38, letterSpacing: 8, fontWeight: 700, textAlign: 'center' }} dir="ltr">{pin}</div><small>{t('اكتب الكود ده من الموبايل المربوط (صالح 10 دقايق). الشاشة هتتحدّث لوحدها لما يتم الربط.')}</small></div>
      : <button disabled={busy} onClick={show}>{t('اعرض كود الربط')}</button>}</div>
    <div className="card"><b>{t('الأجهزة المربوطة')} ({linked.length})</b>{linked.length === 0 ? <div><small>{t('لا يوجد أجهزة مربوطة.')}</small></div> : <table><thead><tr><th>{t('الجهاز')}</th><th>{t('آخر ظهور')}</th><th /></tr></thead><tbody>{linked.map((r) => <tr key={r.id}><td>{r.name}{r.id === me.current && ' ★'}</td><td>{ago(r.last_seen)}</td><td><button onClick={() => del(r.id)}>×</button></td></tr>)}</tbody></table>}</div></div>);
}

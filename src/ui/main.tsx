import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { allowedScreens, MODULES, usernameFromEmail } from '../core';
import { loadCfg, saveCfg, clearCfg, resetClient, db, isBaked } from './cloud';
import { signIn, signOut, offlineLogin, setDevicePin, hasDevicePin, cachedEmail, loadContext, type Ctx } from './session';
import Pos from './Pos'; import Reports from './Reports'; import Admin from './Admin'; import Products from './Products'; import Invoices from './Invoices'; import Stocktake from './Stocktake'; import BarcodePrint from './BarcodePrint'; import Hr from './Hr'; import Hardware from './Hardware'; import StockView from './StockView';
import { useAdmsBridge } from './bridge';
import './style.css';

function Setup({ done }: { done: () => void }) {
  const [url, setUrl] = useState(''); const [key, setKey] = useState('');
  return (<div className="card"><h3>إعداد الاتصال</h3><p>الصق رابط مشروع Supabase والمفتاح العام (anon / publishable). ده مرة واحدة على الجهاز.</p>
    <input dir="ltr" placeholder="https://xxxx.supabase.co" value={url} onChange={(e) => setUrl(e.target.value)} /><input dir="ltr" placeholder="anon / publishable key" value={key} onChange={(e) => setKey(e.target.value)} />
    <button className="pay" disabled={!url || !key} onClick={() => { saveCfg({ url, key }); resetClient(); done(); }}>حفظ</button></div>);
}
function Login({ onCtx, reset }: { onCtx: (c: Ctx) => void; reset: () => void }) {
  const [email, setEmail] = useState(usernameFromEmail(cachedEmail())); const [pw, setPw] = useState(''); const [pin, setPin] = useState(''); const [msg, setMsg] = useState(''); const [needPin, setNeedPin] = useState<Ctx | null>(null);
  const off = !navigator.onLine;
  const go = async () => {
    setMsg('');
    try {
      if (off) return onCtx(await offlineLogin(email.trim(), pw));   // أوفلاين: الخانة التانية هي الرقم السري
      const c = await signIn(email.trim(), pw);
      if (c.profile.role !== 'cfo' && c.profile.role !== 'super_admin' && !hasDevicePin(c.email)) setNeedPin(c); else onCtx(c);
    } catch (e: any) { setMsg(e.message); }
  };
  if (needPin) return (<div className="card"><h3>رقم سري للجهاز</h3><p>اختار رقم من 4 إلى 8 أرقام تدخل بيه من غير إنترنت.</p><input inputMode="numeric" type="password" value={pin} onChange={(e) => setPin(e.target.value)} /><button className="pay" onClick={async () => { try { await setDevicePin(needPin.email, pin); onCtx(needPin); } catch (e: any) { setMsg(e.message); } }}>حفظ</button>{msg && <div className="msg">{msg}</div>}</div>);
  return (<div className="card"><img src="./icon-192.png" alt="" width="72" height="72" style={{ borderRadius: 16, alignSelf: 'center' }} /><h3 style={{ textAlign: 'center' }}>نو ديفا كاشير</h3><input dir="ltr" placeholder="اسم المستخدم (مثال: ahmed@mall1)" value={email} onChange={(e) => setEmail(e.target.value)} /><input type="password" placeholder={off ? 'الرقم السري للجهاز (أوفلاين)' : 'كلمة السر'} value={pw} onChange={(e) => setPw(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && go()} />
    <button className="pay" onClick={go}>دخول</button>{msg && <div className="msg">{msg}</div>}{!isBaked && <small onClick={reset}>تغيير إعدادات الاتصال</small>}</div>);
}
function App() {
  const [cfg, setCfg] = useState(!!loadCfg()); const [ctx, setCtx] = useState<Ctx | null>(null); const [tab, setTab] = useState(''); const [boot, setBoot] = useState(true);
  useEffect(() => { (async () => { try { if (cfg && navigator.onLine) { const { data } = await db().auth.getSession(); if (data.session?.user.email) setCtx(await loadContext(data.session.user.email)); } } catch { /* login */ } setBoot(false); })(); }, [cfg]);
  useAdmsBridge(ctx);
  const role = ctx?.profile.role;
  const allowed = ctx ? allowedScreens(role!, ctx.profile.screens) : [];
  const tabs: [string, string][] = !ctx ? [] : role === 'super_admin' ? [['admin', 'الشركات والمستخدمين']] : MODULES.flatMap((m) => m.screens.filter((s) => allowed.includes(s.key) && !(s.key.startsWith('rep_') && s.key !== 'rep_sales')).map((s) => [s.key, s.key === 'rep_sales' ? 'التقارير' : s.name] as [string, string]));
  useEffect(() => { if (ctx && !tabs.find((t) => t[0] === tab)) setTab(tabs[0]?.[0] || ''); }, [ctx]);
  if (!cfg) return <Setup done={() => setCfg(true)} />; if (boot) return <div className="card">جاري التحميل…</div>;
  if (!ctx) return <Login onCtx={setCtx} reset={() => { clearCfg(); resetClient(); setCfg(false); }} />;
  return (<div><div className="bar top"><img src="./icon-192.png" alt="" width="28" height="28" style={{ borderRadius: 6 }} /><b>{ctx.profile.full_name}</b>{tabs.map(([k, n]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{n}</button>)}<button onClick={async () => { await signOut(); setCtx(null); }}>خروج</button></div>
    {tab === 'pos' && <Pos ctx={ctx} />}{tab === 'invoices' && <Invoices />}{tab === 'rep_sales' && <Reports ctx={ctx} allowed={allowed} />}{tab === 'products' && <Products ctx={ctx} />}{tab === 'stock' && <StockView ctx={ctx} />}{tab === 'stocktake' && <Stocktake ctx={ctx} />}{tab === 'barcode_print' && <BarcodePrint ctx={ctx} />}{tab.startsWith('hr_') && <Hr ctx={ctx} screen={tab as any} />}{tab === 'hardware' && <Hardware />}{tab === 'admin' && <Admin />}{!tabs.length && <div className="card">دورك مفيش له شاشات.</div>}</div>);
}
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);

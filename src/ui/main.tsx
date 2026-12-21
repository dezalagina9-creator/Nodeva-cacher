import { StrictMode, lazy, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { parseGuestCode, subBanner, allowedScreens, screensForBusiness, MODULES, usernameFromEmail } from '../core';
import { loadCfg, saveCfg, clearCfg, resetClient, db, isBaked } from './cloud';
import { signIn, signOut, offlineLogin, setDevicePin, hasDevicePin, cachedEmail, loadContext, type Ctx } from './session';
import Pos from './Pos'; import Reports from './Reports'; import Admin from './Admin'; import Products from './Products'; import Invoices from './Invoices'; import Stocktake from './Stocktake'; import BarcodePrint from './BarcodePrint'; import Hr from './Hr'; import Parties from './Parties'; import Hardware from './Hardware'; import StockView from './StockView';
import { Mark, AnimatedLogo } from './Logo'; import Account from './Account'; import Signup from './Signup'; import Projects from './Projects';
import { useT, useLang, setLang, startAutoTranslate } from './i18n';
import { useAdmsBridge } from './bridge';
import './style.css';
const Restaurant = lazy(() => import('./Restaurant'));
const CustomerApp = lazy(() => import('../order/main').then((m) => ({ default: m.CustomerApp })));
import CameraScanner from './CameraScanner';
interface Guest { code: string; table: string; at: number }
function GuestEntry({ onGuest, onBack }: { onGuest: (g: Guest) => void; onBack: () => void }) {
  const [txt, setTxt] = useState(''); const [msg, setMsg] = useState(''); const [cam, setCam] = useState(true);
  const go = (c: string) => { const g = parseGuestCode(c); if (!g) return setMsg('ده مش كود طاولة صالح. امسح الـ QR المطبوع على طاولتك.'); onGuest({ ...g, at: Date.now() }); };
  return (<div className="login"><div className="box"><h3>دخول كزائر</h3><p>امسح QR الموجود على طاولتك. الجلسة بتنتهي بعد 30 دقيقة.</p>{cam ? <CameraScanner onCode={go} onClose={() => setCam(false)} /> : <button onClick={() => setCam(true)}>افتح الكاميرا</button>}<input dir="ltr" placeholder="أو اكتب كود الطاولة" value={txt} onChange={(e) => setTxt(e.target.value)} /><button className="pay" disabled={!txt} onClick={() => go(txt)}>دخول</button>{msg && <div className="msg">{msg}</div>}<button onClick={onBack}>رجوع</button></div></div>);
}

const LangBtn = ({ cls = 'lang' }: { cls?: string }) => { const l = useLang(); return <button className={cls} onClick={() => setLang(l === 'ar' ? 'en' : 'ar')}>{l === 'ar' ? 'English' : 'عربي'}</button>; };
function DeliveryEntry({ onPick, onBack }: { onPick: (code: string) => void; onBack: () => void }) {
  const [list, setList] = useState<{ name: string; code: string }[] | null>(null); const [q, setQ] = useState('');
  useEffect(() => { db().rpc('rs_list_restaurants').then(({ data }) => setList((data as any[]) || [])); }, []);
  const f = (list || []).filter((r) => r.name.toLowerCase().includes(q.toLowerCase()) || r.code.includes(q.toLowerCase()));
  return (<div className="login"><div className="box"><h3>اطلب لحد البيت</h3><p>اختار المطعم، وبعدها تحدد مكانك على الخريطة وتتابع طلبك.</p><input placeholder="ابحث باسم المطعم أو كوده" value={q} onChange={(e) => setQ(e.target.value)} />
    {list === null ? <p>جاري التحميل…</p> : f.length ? f.map((r) => <button key={r.code} onClick={() => onPick(r.code)}>{r.name}</button>) : <div className="msg">مفيش مطاعم متاحة للتوصيل دلوقتي.</div>}<button onClick={onBack}>رجوع</button></div></div>);
}
function Setup({ done }: { done: () => void }) {
  const [url, setUrl] = useState(''); const [key, setKey] = useState('');
  return (<div className="card"><h3>إعداد الاتصال</h3><p>الصق رابط مشروع Supabase والمفتاح العام (anon / publishable). ده مرة واحدة على الجهاز.</p>
    <input dir="ltr" placeholder="https://xxxx.supabase.co" value={url} onChange={(e) => setUrl(e.target.value)} /><input dir="ltr" placeholder="anon / publishable key" value={key} onChange={(e) => setKey(e.target.value)} />
    <button className="pay" disabled={!url || !key} onClick={() => { saveCfg({ url, key }); resetClient(); done(); }}>حفظ</button></div>);
}
function Login({ onCtx, reset, onGuest, onDelivery, onSignup }: { onCtx: (c: Ctx) => void; reset: () => void; onGuest: () => void; onDelivery: () => void; onSignup: () => void }) {
  const t = useT();
  const [email, setEmail] = useState(usernameFromEmail(cachedEmail())); const [pw, setPw] = useState(''); const [pin, setPin] = useState(''); const [msg, setMsg] = useState(''); const [needPin, setNeedPin] = useState<Ctx | null>(null); const [busy, setBusy] = useState(false);
  const off = !navigator.onLine;
  const go = async () => {
    setMsg(''); setBusy(true);
    try {
      if (off) return onCtx(await offlineLogin(email.trim(), pw));   // أوفلاين: الخانة التانية هي الرقم السري
      const c = await signIn(email.trim(), pw);
      if (c.profile.role !== 'cfo' && c.profile.role !== 'super_admin' && !hasDevicePin(c.email)) setNeedPin(c); else onCtx(c);
    } catch (e: any) { setMsg(t(e.message)); } finally { setBusy(false); }
  };
  if (needPin) return (<div className="login"><div className="box"><h3>{t('رقم سري للجهاز')}</h3><p>اختار رقم من 4 إلى 8 أرقام تدخل بيه من غير إنترنت.</p><input inputMode="numeric" type="password" value={pin} onChange={(e) => setPin(e.target.value)} /><button className="pay" onClick={async () => { try { await setDevicePin(needPin.email, pin); onCtx(needPin); } catch (e: any) { setMsg(e.message); } }}>{t('حفظ')}</button>{msg && <div className="msg">{msg}</div>}</div></div>);
  return (<div className="login"><form className="box" onSubmit={(e) => { e.preventDefault(); go(); }}>
    <div className="brand"><AnimatedLogo size={96} loop /><div className="name">{t('نوديفا ون')}</div><div className="tag">{t('نظام واحد للمحلات والمولات والمطاعم')}</div></div>
    <input dir="ltr" autoComplete="username" autoCapitalize="none" placeholder={t('اسم المستخدم أو رقم التليفون (مثال: ahmed@mall1)')} value={email} onChange={(e) => setEmail(e.target.value)} />
    <input type="password" autoComplete="current-password" placeholder={off ? t('الرقم السري للجهاز (أوفلاين)') : t('كلمة السر')} value={pw} onChange={(e) => setPw(e.target.value)} />
    <button className="pay" type="submit" disabled={busy || !email || !pw}>{busy ? '…' : t('دخول')}</button>{msg && <div className="msg">{msg}</div>}
    <div className="row" style={{ justifyContent: 'center' }}><button type="button" onClick={onGuest}>{t('أنا زائر في المطعم')}</button><button type="button" onClick={onDelivery}>{t('اطلب توصيل لبيتي')}</button></div><button type="button" className="amber" onClick={onSignup}>{t('صاحب عمل؟ ابدأ تجربة مجانية 15 يوم')}</button><LangBtn />{!isBaked && <small onClick={reset}>{t('تغيير إعدادات الاتصال')}</small>}</form></div>);
}
function App() {
  const t = useT(); useLang();
  const [cfg, setCfg] = useState(!!loadCfg()); const [ctx, setCtx] = useState<Ctx | null>(null); const [tab, setTab] = useState(''); const [boot, setBoot] = useState(true); const [splash, setSplash] = useState(true); useEffect(() => { const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches; const id = setTimeout(() => setSplash(false), reduce ? 500 : 3000); return () => clearTimeout(id); }, []); const [guest, setGuest] = useState<Guest | null>(null); const [gScan, setGScan] = useState(false); const [view, setView] = useState<'login' | 'delivery' | 'signup'>('login'); const [dcode, setDcode] = useState<string | null>(null);
  useEffect(() => { (async () => { try { if (cfg && navigator.onLine) { const { data } = await db().auth.getSession(); if (data.session?.user.email) setCtx(await loadContext(data.session.user.email)); } } catch { /* login */ } setBoot(false); })(); }, [cfg]);
  useAdmsBridge(ctx);
  const role = ctx?.profile.role;
  const allowed = ctx ? screensForBusiness(allowedScreens(role!, ctx.profile.screens), ctx.businessType) : [];
  const blocked = !!ctx && role !== 'super_admin' && (ctx.sub?.state === 'expired' || ctx.sub?.state === 'suspended');
  const tabs: [string, string][] = !ctx ? [] : blocked ? [['account', 'حسابي والاشتراك']] : role === 'super_admin' ? [['admin', 'الشركات والمستخدمين']] : MODULES.flatMap((m) => m.screens.filter((s) => allowed.includes(s.key) && !(s.key.startsWith('rep_') && s.key !== 'rep_sales')).map((s) => [s.key, s.key === 'rep_sales' ? 'التقارير' : s.name] as [string, string]));
  const allTabs: [string, string][] = ctx && role !== 'super_admin' && !blocked ? [...tabs, ['account', 'حسابي']] : tabs;
  useEffect(() => { if (ctx && !allTabs.find((x) => x[0] === tab)) setTab(allTabs[0]?.[0] || ''); }, [ctx]);
  if (splash || boot) return <div className="splash"><AnimatedLogo size={150} /><div className="nm">{t('نوديفا ون')}</div><div className="sb">Nodeva One</div></div>;
  if (!cfg) return <Setup done={() => setCfg(true)} />; if (boot) return <div className="card">{t('جاري التحميل…')}</div>;
  if (dcode) return <Suspense fallback={<div className="card">{t('جاري التحميل…')}</div>}><CustomerApp code={dcode} table={null} onExit={() => setDcode(null)} /></Suspense>;
  if (!ctx && view === 'delivery') return <DeliveryEntry onPick={setDcode} onBack={() => setView('login')} />;
  if (!ctx && view === 'signup') return <Signup onCtx={(c) => { setCtx(c); setView('login'); }} onBack={() => setView('login')} />;
  if (guest) return <Suspense fallback={<div className="card">{t('جاري التحميل…')}</div>}><CustomerApp code={guest.code} table={guest.table} startedMs={guest.at} onExit={() => setGuest(null)} /></Suspense>;
  if (!ctx && gScan) return <GuestEntry onGuest={(g) => { setGuest(g); setGScan(false); }} onBack={() => setGScan(false)} />;
  if (!ctx) return <Login onGuest={() => setGScan(true)} onDelivery={() => setView('delivery')} onSignup={() => setView('signup')} onCtx={setCtx} reset={() => { clearCfg(); resetClient(); setCfg(false); }} />;
  return (<div><div className="top"><Mark size={30} /><b>{ctx.profile.full_name}</b>{allTabs.map(([k, n]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{t(n)}</button>)}<span className="sp" /><LangBtn /><button onClick={async () => { await signOut(); setCtx(null); }}>{t('خروج')}</button></div>
    {ctx.sub && !blocked && role !== 'super_admin' && (() => { const b = subBanner(ctx.sub!.state, ctx.sub!.days_left); return b === 'none' ? null : <div className="msg" style={{ margin: 8, cursor: 'pointer' }} onClick={() => setTab('account')}>{b === 'trial' ? `تجربة مجانية: باقي ${ctx.sub!.days_left} يوم` : b === 'trial_warn' ? `التجربة قربت تخلص (باقي ${ctx.sub!.days_left} يوم). دوس هنا للاشتراك.` : `الاشتراك هيخلص بعد ${ctx.sub!.days_left} يوم. دوس هنا للتجديد.`}</div>; })()}
    {tab === 'account' && <Account ctx={ctx} onRefresh={async () => setCtx(await loadContext(ctx.email))} onDeleted={() => { setCtx(null); setTab(''); }} />}{tab === 'ct_projects' && <Projects ctx={ctx} />}
    {tab === 'pos' && <Pos ctx={ctx} />}{tab === 'invoices' && <Invoices />}{tab === 'rep_sales' && <Reports ctx={ctx} allowed={allowed} />}{tab === 'products' && <Products ctx={ctx} />}{tab === 'parties' && <Parties ctx={ctx} />}{tab === 'stock' && <StockView ctx={ctx} />}{tab === 'stocktake' && <Stocktake ctx={ctx} />}{tab === 'barcode_print' && <BarcodePrint ctx={ctx} />}{tab.startsWith('hr_') && <Hr ctx={ctx} screen={tab as any} />}{tab === 'hardware' && <Hardware />}{tab === 'admin' && <Admin />}
    {tab.startsWith('rs_') && <Suspense fallback={<div className="card">{t('جاري التحميل…')}</div>}><Restaurant ctx={ctx} screen={tab as any} /></Suspense>}{!tabs.length && <div className="card">{t('دورك مفيش له شاشات.')}</div>}</div>);
}
startAutoTranslate();
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);

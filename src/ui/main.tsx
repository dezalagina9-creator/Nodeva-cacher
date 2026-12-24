import { StrictMode, lazy, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { parseGuestCode, subBanner, allowedScreens, screensForBusiness, MODULES } from '../core';
import { loadCfg, saveCfg, clearCfg, resetClient, db, isBaked } from './cloud';
import { googleSignIn, appleSignIn, listenNativeAuth } from './oauth'; import { signIn, signOut, offlineLogin, hasOfflinePassword, cachedEmail, loadContext, refreshSub, type Ctx } from './session';
import Pos from './Pos'; import Reports from './Reports'; import Admin from './Admin'; import Products from './Products'; import Invoices from './Invoices'; import Stocktake from './Stocktake'; import BarcodePrint from './BarcodePrint'; import Hr from './Hr'; import Parties from './Parties'; import Hardware from './Hardware'; import AppShell from './AppShell';
import Devices, { DeviceAlerts } from './Devices';
import StockView from './StockView'; import Warehouses from './Warehouses'; import Dashboard from './Dashboard'; import Purchasing from './Purchasing'; import LowStockAlert from './LowStockAlert';
import { Mark, AnimatedLogo } from './Logo'; import Account from './Account'; import Activity from './Activity'; import OwnerSettings from './OwnerSettings'; import Projects from './Projects';
import Forgot from './Forgot'; import Debts from './Debts'; import PaymentSettings from './PaymentSettings'; import Discover from './Discover'; import PublicProfile from './PublicProfile'; import Services from './Services';
import { useT, useLang, setLang, startAutoTranslate } from './i18n';
import { useAdmsBridge } from './bridge';
import './style.css';
const StoreDesigner = lazy(() => import('./StoreDesigner'));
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
function GoogleG() { return (<svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.7 2.4 30.2 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.8 6.1C12.3 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h12.4c-.5 2.9-2.1 5.3-4.5 6.9l7.3 5.7c4.3-4 6.9-9.9 6.9-16.6z"/><path fill="#FBBC05" d="M10.4 28.7c-.5-1.4-.8-2.9-.8-4.7s.3-3.2.8-4.7l-7.8-6.1C1 16.4 0 20.1 0 24s1 7.6 2.6 10.8l7.8-6.1z"/><path fill="#34A853" d="M24 48c6.2 0 11.4-2 15.2-5.5l-7.3-5.7c-2 1.4-4.7 2.2-7.9 2.2-6.3 0-11.7-4.1-13.6-9.8l-7.8 6.1C6.5 42.6 14.6 48 24 48z"/></svg>); }
function Login({ onCtx, reset }: { onCtx: (c: Ctx) => void; reset: () => void; onNoInvite: () => void }) {
  const t = useT();
  const [email, setEmail] = useState(cachedEmail()); const [pw, setPw] = useState(''); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false); const [more, setMore] = useState(!navigator.onLine || hasOfflinePassword(cachedEmail()));
  const off = !navigator.onLine; const [forgot, setForgot] = useState(false);
  const fail = (e: any) => { if (e?.message === 'NO_INVITE') return onNoInvite(); const m = String(e?.message || e); setMsg(/provider is not enabled|Unsupported provider/i.test(m) ? t('الدخول بالطريقة دي لسه مش مفعّل. استخدم جوجل.') : t(m)); };
  const goGoogle = async (apple = false) => { setMsg(''); setBusy(true); try { await (apple ? appleSignIn() : googleSignIn()); const { data } = await db().auth.getSession(); if (data.session?.user.email) onCtx(await loadContext(data.session.user.email)); } catch (e: any) { fail(e); } finally { setBusy(false); } };
  const goPw = async () => { setMsg(''); setBusy(true); try { onCtx(off ? await offlineLogin(email.trim(), pw) : await signIn(email.trim(), pw)); } catch (e: any) { fail(e); } finally { setBusy(false); } };
  if (forgot) return <Forgot onBack={() => setForgot(false)} onCtx={onCtx} />;
  return (<div className="login"><form className="box" onSubmit={(e) => { e.preventDefault(); goPw(); }}>
    <div className="brand"><AnimatedLogo size={96} loop /><div className="name">{t('نوديفا ون')}</div><div className="tag">{t('نظام واحد للمحلات والمولات والمطاعم')}</div></div>
    <input dir="ltr" autoComplete="username" autoCapitalize="none" autoCorrect="off" placeholder={t('اسم المستخدم أو البريد الإلكتروني')} value={email} onChange={(e) => setEmail(e.target.value)} />
    <input type="password" autoComplete="current-password" placeholder={t('كلمة السر')} value={pw} onChange={(e) => setPw(e.target.value)} />
    <button className="pay" type="submit" disabled={busy || !email || !pw}>{busy ? '…' : t('تسجيل الدخول')}</button>
    <button type="button" className="linkbtn" onClick={() => setForgot(true)} disabled={off}>{t('نسيت كلمة السر؟')}</button>
    {off && <small>{t('مفيش إنترنت: ادخل بالإيميل وكلمة السر اللي حددتها قبل كده.')}</small>}
    <button type="button" className="gbtn" disabled={busy || off} onClick={() => goGoogle()}><GoogleG /><span>{t('تسجيل الدخول بجوجل')}</span></button>
    <button type="button" className="gbtn abtn" disabled={busy || off} onClick={() => goGoogle(true)}><span aria-hidden="true"></span><span>{t('تسجيل الدخول بـ Apple')}</span></button>
    {msg && <div className="msg">{msg}</div>}
    <LangBtn />{!isBaked && <small onClick={reset}>{t('تغيير إعدادات الاتصال')}</small>}</form></div>);
}
function NoInvite() { const [w, setW] = useState(''); useEffect(() => { db().rpc('nv_contact').then(({ data }) => setW(((data as any)?.whatsapp || '').replace(/\D/g, ''))).catch(() => {}); }, []); return (<div className="msg">حسابك لسه مش مفعّل في أي نشاط. تواصل مع الدعم عشان يفعّله بإيميلك.{w && <> <a href={`https://wa.me/${w}?text=${encodeURIComponent('عايز أفعّل حسابي على Nodeva One')}`} target="_blank" rel="noreferrer">واتساب الدعم</a></>}</div>); }
function LogoutBtn({ onOut, cls }: { onOut: () => void; cls?: string }) {
  const t = useT(); const [ask, setAsk] = useState(false);
  return (<><button type="button" className={cls} onClick={() => setAsk(true)}>{t('خروج')}</button>
    {ask && <div className="modal-bg" role="dialog" aria-modal="true" onClick={() => setAsk(false)}><div className="modal-card" onClick={(e) => e.stopPropagation()}><b>{t('تسجيل الخروج')}</b><p>{t('متأكد إنك عايز تخرج من حسابك؟')}</p><div className="row" style={{ justifyContent: 'center' }}><button type="button" className="pay" autoFocus onClick={() => { setAsk(false); onOut(); }}>{t('تأكيد')}</button><button type="button" onClick={() => setAsk(false)}>{t('إلغاء')}</button></div></div></div>}</>);
}
function Home({ name, ctx, noInv, onVisit, onWork, onOut }: { name: string; ctx: Ctx | null; noInv: boolean; onVisit: () => void; onWork: () => void; onOut: () => void }) {
  const t = useT(); const [owner, setOwner] = useState(false);
  return (<div className="login"><div className="box wide"><div className="brand"><AnimatedLogo size={72} /><div className="name">{name ? `${t('أهلًا')} ${name}` : t('نوديفا ون')}</div><div className="tag">{t('اختار إنت مين')}</div></div>
    <div className="cards"><button className="bigcard" onClick={onVisit}><span className="ic">🔎</span><b>{t('أنا زائر عادي')}</b><small>{t('أدوّر على مطعم أو محل أو خدمة')}</small></button>
      <button className="bigcard" onClick={() => (ctx ? onWork() : setOwner(true))}><span className="ic">🏪</span><b>{t('أدير نشاطي')}</b><small>{ctx ? t('ادخل لشغلك') : t('صاحب محل أو مطعم أو شركة أو مستشفى')}</small></button></div>
    {owner && !ctx && <NoInvite />}{noInv && !owner && <small>{t('لو صاحب نشاط وحسابك لسه مش مفعّل، اختار «أدير نشاطي».')}</small>}
    <LogoutBtn onOut={onOut} /><LangBtn /></div></div>);
}
function App() {
  const t = useT(); useLang();
  const [cfg, setCfg] = useState(!!loadCfg()); const [ctx, setCtx] = useState<Ctx | null>(null); const [tab, setTab] = useState(''); const [boot, setBoot] = useState(true); const [splash, setSplash] = useState(true); useEffect(() => { const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches; const id = setTimeout(() => setSplash(false), reduce ? 500 : 3000); return () => clearTimeout(id); }, []); const [guest, setGuest] = useState<Guest | null>(null); const [gScan, setGScan] = useState(false); const [noInv, setNoInv] = useState(false); const [view, setView] = useState<'login' | 'delivery'>('login'); const [dcode, setDcode] = useState<string | null>(null); const [visit, setVisit] = useState(false); const [work, setWork] = useState(false);
  useEffect(() => { (async () => { try { if (cfg && navigator.onLine) { const { data } = await db().auth.getSession(); if (data.session?.user.email) setCtx(await loadContext(data.session.user.email)); } } catch (e: any) { if (e?.message === 'NO_INVITE') setNoInv(true); } setBoot(false); })(); }, [cfg]);
  useEffect(() => listenNativeAuth(async () => { const { data } = await db().auth.getSession(); if (data.session?.user.email) setCtx(await loadContext(data.session.user.email)); }), []);
  useEffect(() => { if (!ctx) setWork(false); }, [ctx]);
  useEffect(() => { if (!ctx) return; const id = setInterval(() => setCtx((c) => (c ? refreshSub(c) : c)), 60000); const id2 = setInterval(async () => { if (!navigator.onLine) return; try { const r = await db().rpc('nv_my_subscription'); const sb = r.data as any; if (sb) setCtx((c) => (c ? refreshSub({ ...c, sub: { ...sb, base_state: sb.state } }) : c)); } catch { /* offline */ } }, 600000); return () => { clearInterval(id); clearInterval(id2); }; }, [!!ctx]);
  useAdmsBridge(ctx);
  const role = ctx?.profile.role;
  const allowed = ctx ? screensForBusiness(allowedScreens(role!, ctx.profile.screens), ctx.businessType, undefined, ctx.modules) : [];
  const blocked = !!ctx && role !== 'super_admin' && (ctx.sub?.state === 'expired' || ctx.sub?.state === 'suspended');
  const tabs: [string, string][] = !ctx ? [] : blocked ? [['account', 'حسابي والاشتراك']] : role === 'super_admin' ? [['admin', 'الشركات والمستخدمين']] : MODULES.flatMap((m) => m.screens.filter((s) => allowed.includes(s.key) && !(s.key.startsWith('rep_') && s.key !== 'rep_sales')).map((s) => [s.key, s.key === 'rep_sales' ? 'التقارير' : s.name] as [string, string]));
  const allTabs: [string, string][] = ctx && role !== 'super_admin' && !blocked ? [...tabs, ['account', 'حسابي']] : tabs;
  useEffect(() => { if (ctx && !allTabs.find((x) => x[0] === tab)) setTab(allTabs[0]?.[0] || ''); }, [ctx]);
  if (splash || boot) return <div className="splash"><AnimatedLogo size={150} /><div className="nm">{t('نوديفا ون')}</div><div className="sb">Nodeva One</div></div>;
  if (visit && !dcode) return <Discover onBack={() => setVisit(false)} onOrder={setDcode} />;
  if (noInv) return <Home name="" ctx={null} noInv onVisit={() => setVisit(true)} onWork={() => {}} onOut={async () => { await signOut(); setNoInv(false); }} />;
  if (!cfg) return <Setup done={() => setCfg(true)} />; if (boot) return <div className="card">{t('جاري التحميل…')}</div>;
  if (dcode) return <Suspense fallback={<div className="card">{t('جاري التحميل…')}</div>}><CustomerApp code={dcode} table={null} onExit={() => setDcode(null)} /></Suspense>;
  if (!ctx && view === 'delivery') return <DeliveryEntry onPick={setDcode} onBack={() => setView('login')} />;
  if (ctx && !work && !ctx.offline && ctx.profile.role !== 'super_admin' && !ctx.needsActivity) return <Home name={ctx.profile.full_name || ''} ctx={ctx} noInv={false} onVisit={() => setVisit(true)} onWork={() => setWork(true)} onOut={async () => { await signOut(); setCtx(null); }} />;
  if (ctx && ctx.needsActivity && !ctx.offline) return <Activity name={ctx.profile.full_name || ''} onDone={async () => setCtx(await loadContext(ctx.email))} onOut={async () => { await signOut(); setCtx(null); }} />;
  if (guest) return <Suspense fallback={<div className="card">{t('جاري التحميل…')}</div>}><CustomerApp code={guest.code} table={guest.table} startedMs={guest.at} onExit={() => setGuest(null)} /></Suspense>;
  if (!ctx && gScan) return <GuestEntry onGuest={(g) => { setGuest(g); setGScan(false); }} onBack={() => setGScan(false)} />;
  if (!ctx) return <Login onNoInvite={() => setNoInv(true)} onCtx={setCtx} reset={() => { clearCfg(); resetClient(); setCfg(false); }} />;
  return (<div className="app">
    {ctx.sub?.clock && <div className="msg" style={{ margin: 8 }}>{t('ساعة الجهاز اتغيّرت لورا. اظبط التاريخ والوقت وادخل أونلاين مرة عشان التطبيق يكمّل.')}</div>}{ctx.sub && !blocked && role !== 'super_admin' && (() => { const b = subBanner(ctx.sub!.state, ctx.sub!.days_left); return b === 'none' ? null : <div className="msg" style={{ margin: 8, cursor: 'pointer' }} onClick={() => setTab('account')}>{b === 'trial' ? `تجربة مجانية: باقي ${ctx.sub!.days_left} يوم` : b === 'trial_warn' ? `التجربة قربت تخلص (باقي ${ctx.sub!.days_left} يوم). دوس هنا للاشتراك.` : `الاشتراك هيخلص بعد ${ctx.sub!.days_left} يوم. دوس هنا للتجديد.`}</div>; })()}
    {!blocked && !ctx.offline && allowed.includes('pur_orders') && <LowStockAlert tid={ctx.profile.tenant_id!} onOpen={() => setTab('pur_orders')} />}
    {tab === 'account' && <Account ctx={ctx} onRefresh={async () => setCtx(await loadContext(ctx.email))} onDeleted={() => { setCtx(null); setTab(''); }} />}{tab === 'ct_projects' && <Projects ctx={ctx} />}
    {tab === 'pos' && <Pos ctx={ctx} />}{tab === 'invoices' && <Invoices />}{tab === 'rep_sales' && <Reports ctx={ctx} allowed={allowed} />}{tab === 'products' && <Products ctx={ctx} />}{tab === 'parties' && <Parties ctx={ctx} />}{tab === 'owner_settings' && <OwnerSettings ctx={ctx} />}{tab === 'pay_settings' && <PaymentSettings ctx={ctx} />}{tab === 'debts' && <Debts ctx={ctx} />}{tab === 'public_profile' && <PublicProfile ctx={ctx} />}{tab === 'store_designer' && <Suspense fallback={<div className="card">{t('جاري التحميل…')}</div>}><StoreDesigner ctx={ctx} /></Suspense>}{tab.startsWith('svc_') && <Services ctx={ctx} screen={tab as any} />}{tab === 'stock' && <StockView ctx={ctx} />}{tab === 'stocktake' && <Stocktake ctx={ctx} />}{tab === 'dashboard' && <Dashboard ctx={ctx} />}{tab === 'devices' && <Devices ctx={ctx} />}{!blocked && !ctx.offline && ctx.profile.tenant_id && <DeviceAlerts tid={ctx.profile.tenant_id} />}{tab === 'warehouses' && <Warehouses ctx={ctx} />}{tab === 'pur_orders' && <Purchasing ctx={ctx} />}{tab === 'barcode_print' && <BarcodePrint ctx={ctx} />}{tab.startsWith('hr_') && <Hr ctx={ctx} screen={tab as any} />}{tab === 'hardware' && <Hardware />}{tab === 'admin' && <Admin />}
    {tab.startsWith('rs_') && <Suspense fallback={<div className="card">{t('جاري التحميل…')}</div>}><Restaurant ctx={ctx} screen={tab as any} /></Suspense>}{!tabs.length && <div className="card">{t('دورك مفيش له شاشات.')}</div>}<AppShell name={ctx.profile.full_name || ''} sub={ctx.email} tabs={allTabs} tab={tab} setTab={setTab} extra={<><LangBtn /><LogoutBtn onOut={async () => { await signOut(); setCtx(null); setWork(false); }} /></>} /></div>);
}
startAutoTranslate();
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);

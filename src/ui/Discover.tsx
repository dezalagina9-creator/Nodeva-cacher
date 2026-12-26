import { getPosition, geoError } from './geo';
import { useEffect, useState, type ReactNode } from 'react';
import { DIR_SECTIONS, searchActivities, fmtKm, normalizeStore, type PubCategory, type DirSection } from '../core';
import { GI } from './icons';
import { pushBack, hasBack as navHas, goBack } from './nav';
import StoreFront, { type SProd, type SSvc } from './StoreFront';
import { db } from './cloud';
import { useLang } from './i18n';
interface Item { id: string; name: string; code: string | null; category: PubCategory; subcategory: string | null; logo_url: string | null; address: string | null; phone: string | null; whatsapp: string | null; delivers: boolean; hours: string | null; distance_km: number | null }
interface Prof extends Item { description: string | null; cover_url: string | null; lat: number | null; lng: number | null; show_catalog: boolean; activities: string[] | null; store: unknown }
const PAGE = 20;
const digits = (s: string | null) => (s || '').replace(/\D/g, '');
const RADIUS_KEY = 'nv_radius';
const getRadius = (): number | null => { try { const v = localStorage.getItem(RADIUS_KEY); return v === null ? 10 : v === 'all' ? null : Number(v) || 10; } catch { return 10; } };
const saveRadius = (r: number | null) => { try { localStorage.setItem(RADIUS_KEY, r == null ? 'all' : String(r)); } catch { /* ignore */ } };
interface Sel { acts: string[] | null; q: string; label: string; tone?: string }
/** تنقّل الدليل بيتحفظ طول الجلسة: لما تدخل صفحة الطلب وترجع تلاقي نفس المتجر مفتوح */
const NAV: { cat: string | null; sel: Sel | null; pick: string | null } = { cat: null, sel: null, pick: null };
const secOfAct = (k: string): DirSection | undefined => DIR_SECTIONS.find((s) => s.subs.some((b) => b.acts.includes(k)));
let navDir: 'fwd' | 'back' = 'fwd';
/** دليل الزوّار: بيشتغل من غير حساب. بطاقات الأقسام ← بطاقات أنواع المحلات ← بطاقات الأنشطة بالأقرب ← صفحة المتجر. */
export default function Discover({ onBack, onOrder, top, notice }: { onBack?: () => void; onOrder: (code: string) => void; top?: ReactNode; notice?: ReactNode }) {
  const l = useLang(); const [cat, setCatS] = useState<string | null>(NAV.cat); const [sel, setSelS] = useState<Sel | null>(NAV.sel); const [pick, setPickS] = useState<string | null>(NAV.pick);
  const setCat = (v: string | null) => { NAV.cat = v; setCatS(v); }; const setSel = (v: Sel | null) => { NAV.sel = v; setSelS(v); }; const setPick = (v: string | null) => { NAV.pick = v; setPickS(v); };
  const [pos, setPos] = useState<{ lat: number; lng: number } | null>(null); const [locMsg, setLocMsg] = useState(''); const [radius, setRadiusS] = useState<number | null>(getRadius()); const [q, setQ] = useState('');
  const setRadius = (r: number | null) => { setRadiusS(r); saveRadius(r); };
  const locate = async () => { setLocMsg(''); try { const x = await getPosition(); setPos({ lat: x.lat, lng: x.lng }); } catch (e) { setLocMsg(geoError(e) + ' هنعرض النتائج من غير ترتيب بالمسافة.'); } };
  useEffect(() => { if (!pos) locate(); }, []);
  useEffect(() => { const h = () => { setCatS(NAV.cat); setSelS(NAV.sel); setPickS(NAV.pick); }; window.addEventListener('nv-nav', h); return () => window.removeEventListener('nv-nav', h); }, []);
  const fwd = <T,>(f: (v: T) => void) => (v: T) => { const snap = { ...NAV }; pushBack(() => { Object.assign(NAV, snap); navDir = 'back'; window.dispatchEvent(new Event('nv-nav')); }); navDir = 'fwd'; f(v); };
  const back = () => { navDir = 'back'; if (navHas()) return goBack(); if (pick) return setPick(null); if (sel) return setSel(null); if (cat) return setCat(null); NAV.cat = NAV.sel = NAV.pick = null; onBack?.(); };
  const hasBack = !!(pick || sel || cat || onBack);
  const ar = l === 'ar'; const hits = q.trim().length >= 2 ? searchActivities(q) : [];
  const search = (
    <div className="dsearch"><span className="si"><GI k="search" size={18} /></span><input type="search" enterKeyHint="search" placeholder={ar ? 'ابحث: محل موبايل، حلاق، قطع غيار، صيدلية…' : 'Search: phone shop, barber, spare parts…'} value={q} onChange={(e) => setQ(e.target.value)} aria-label={ar ? 'بحث' : 'Search'} />
      {q.trim().length >= 2 && <div className="dres">{hits.map((h) => <button key={h.key} type="button" onClick={() => fwd(setSel)({ acts: [h.key], q: '', label: h[l], tone: secOfAct(h.key)?.tone })}><b>{h[l]}</b><small>{secOfAct(h.key)?.[l]}</small></button>)}
        <button type="button" className="all" onClick={() => fwd(setSel)({ acts: hits.length ? hits.map((h) => h.key) : null, q: q.trim(), label: q.trim() })}>{ar ? `كل نتائج «${q.trim()}»` : `All results for “${q.trim()}”`}</button></div>}</div>);
  if (pick) return <Detail id={pick} onBack={back} onOrder={onOrder} pos={pos} />;
  if (sel) return <List cat={null} acts={sel.acts} q0={sel.q} title={sel.label} tone={sel.tone} pos={pos} locMsg={locMsg} locate={locate} radius={radius} setRadius={setRadius} onBack={back} onPick={fwd(setPick)} />;
  const sec = cat ? DIR_SECTIONS.find((x) => x.key === cat) : undefined;
  if (sec) return (<Shell title={sec[l]} onBack={back}>{search}<RadiusBar radius={radius} setRadius={setRadius} />
    <button type="button" className="oall" style={{ ['--tone' as any]: sec.tone }} onClick={() => fwd(setSel)({ acts: sec.subs.flatMap((b) => b.acts), q: '', label: sec[l], tone: sec.tone })}><span className="oi"><GI k={sec.icon} size={22} duo /></span><b>{ar ? `كل ${sec.ar}` : `All ${sec.en}`}</b><span className="arr"><GI k="chevron" size={16} /></span></button>
    <div className="ogrid">{sec.subs.map((b) => <button key={b.key} type="button" className="ocard" style={{ ['--tone' as any]: sec.tone }} onClick={() => fwd(setSel)({ acts: b.acts, q: '', label: b[l], tone: sec.tone })}><span className="oi"><GI k={b.icon} size={26} duo /></span><b>{b[l]}</b></button>)}</div></Shell>);
  return (<Shell title={ar ? 'إيه اللي بتدور عليه؟' : 'What are you looking for?'} onBack={hasBack ? back : undefined} right={top}>{notice}{search}<RadiusBar radius={radius} setRadius={setRadius} />
    <div className="ogrid">{DIR_SECTIONS.map((c) => <button key={c.key} type="button" className="ocard" style={{ ['--tone' as any]: c.tone }} onClick={() => fwd(setCat)(c.key)}><span className="oi"><GI k={c.icon} size={28} duo /></span><b>{c[l]}</b><small>{c.subs.slice(0, 3).map((x) => x[l]).join(ar ? '، ' : ', ')}…</small></button>)}</div></Shell>);
}
function RadiusBar({ radius, setRadius }: { radius: number | null; setRadius: (r: number | null) => void }) {
  const l = useLang(); return (<div className="row rad"><small>{l === 'ar' ? 'المحيط حواليك:' : 'Within:'}</small>{[1, 3, 5, 10, 25].map((k) => <button key={k} type="button" className={radius === k ? 'on' : ''} onClick={() => setRadius(k)}>{k} {l === 'ar' ? 'كم' : 'km'}</button>)}<button type="button" className={radius == null ? 'on' : ''} onClick={() => setRadius(null)}>{l === 'ar' ? 'الكل' : 'All'}</button></div>);
}
function Shell({ title, onBack, right, children }: { title: string; onBack?: () => void; right?: ReactNode; children: ReactNode }) {
  const dir = navDir; useEffect(() => { navDir = 'fwd'; }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [title]);
  return (<div className="dpage"><div className="dbox" key={title} data-nav={dir}><div className="dhead">{onBack && <button type="button" className="dback" onClick={onBack} aria-label="رجوع"><GI k="chevron" size={20} /></button>}<h3>{title}</h3>{right && <div className="dright">{right}</div>}</div>{children}</div></div>);
}
function List({ cat, acts, q0, title, tone, pos, locMsg, locate, radius, setRadius, onBack, onPick }: { cat: PubCategory | null; acts: string[] | null; q0: string; title: string; tone?: string; pos: { lat: number; lng: number } | null; locMsg: string; locate: () => void; radius: number | null; setRadius: (r: number | null) => void; onBack: () => void; onPick: (id: string) => void }) {
  const ar = useLang() === 'ar'; const [rows, setRows] = useState<Item[]>([]); const [q, setQ] = useState(q0); const [more, setMore] = useState(false); const [busy, setBusy] = useState(true); const [err, setErr] = useState(''); const [onlyDeliver, setOnlyDeliver] = useState(false);
  const load = async (off: number, reset: boolean) => { setBusy(true); setErr(''); const { data, error } = await db().rpc('pub_search2', { p_category: cat, p_acts: acts, p_lat: pos?.lat ?? null, p_lng: pos?.lng ?? null, p_q: q.trim() || null, p_limit: PAGE, p_offset: off, p_radius_km: pos ? radius : null }); setBusy(false); if (error) return setErr('تعذّر التحميل. اتأكد من الإنترنت.');
    const list = (data as Item[]) || []; setRows((r) => (reset ? list : [...r, ...list])); setMore(list.length === PAGE); };
  useEffect(() => { const id = setTimeout(() => load(0, true), 250); return () => clearTimeout(id); }, [cat, acts?.join(','), pos?.lat, pos?.lng, q, radius]);
  const shown = onlyDeliver ? rows.filter((r) => r.delivers) : rows;
  return (<Shell title={title} onBack={onBack}>
    <input placeholder="ابحث بالاسم" value={q} onChange={(e) => setQ(e.target.value)} />
    <div className="row"><label><input type="checkbox" checked={onlyDeliver} onChange={(e) => setOnlyDeliver(e.target.checked)} /> فيه توصيل للمنزل بس</label>{!pos && <button type="button" onClick={locate}>رتّب بالأقرب ليّ</button>}</div>
    {pos ? <RadiusBar radius={radius} setRadius={setRadius} /> : null}{locMsg && <small>{locMsg}</small>}{err && <div className="msg">{err}</div>}
    {busy && !rows.length ? <div className="skel"><i /><i /><i /></div> : shown.length ? shown.map((r) => (<article key={r.id} className="shopc" style={{ ['--tone' as any]: tone || '#0f4c5c' }}>
      <div className="hd">{r.logo_url ? <img className="pic" src={r.logo_url} alt="" loading="lazy" width={64} height={64} /> : <span className="pic">{r.name.slice(0, 1)}</span>}
        <span className="nm"><b>{r.name}</b>{r.address && <small><GI k="pin" size={12} /> {r.address}</small>}</span></div>
      <div className="chips">{r.distance_km != null && <em>{fmtKm(r.distance_km)}</em>}{r.delivers && <em className="ok"><GI k="truck" size={12} /> توصيل</em>}{r.hours && <em>{r.hours}</em>}</div>
      <button type="button" className="go" onClick={() => onPick(r.id)}><GI k="store" size={18} /> {ar ? 'زيارة المتجر' : 'Visit store'}<span className="arr"><GI k="chevron" size={16} /></span></button></article>)) : !busy && <div className="msg">{pos && radius ? 'مفيش أنشطة في المحيط ده. جرّب محيط أكبر.' : 'مفيش أنشطة هنا لسه.'}</div>}
    {more && <button type="button" disabled={busy} onClick={() => load(rows.length, false)}>{busy ? '…' : 'عرض المزيد'}</button>}
  </Shell>);
}
function Detail({ id, onBack, onOrder, pos }: { id: string; onBack: () => void; onOrder: (code: string) => void; pos: { lat: number; lng: number } | null }) {
  const [p, setP] = useState<Prof | null | undefined>(undefined); const [prods, setProds] = useState<SProd[]>([]); const [svcs, setSvcs] = useState<SSvc[]>([]); const [more, setMore] = useState(false); const [busy, setBusy] = useState(false);
  const loadP = async (off: number) => { setBusy(true); const { data } = await db().rpc('pub_catalog', { p_id: id, p_limit: 30, p_offset: off }); setBusy(false); const d = (data as SProd[]) || []; setProds((x) => (off ? [...x, ...d] : d)); setMore(d.length === 30); };
  useEffect(() => { db().rpc('pub_profile', { p_id: id }).then(({ data }) => { setP((data as Prof) || null); if ((data as Prof)?.show_catalog) loadP(0); }); db().rpc('pub_services', { p_id: id }).then(({ data }) => setSvcs((data as SSvc[]) || [])); }, [id]);
  if (p === undefined) return <Shell title="…" onBack={onBack}><div className="skel"><i /><i /></div></Shell>;
  if (!p) return <Shell title="مش متاح" onBack={onBack}><div className="msg">النشاط ده مش متاح دلوقتي.</div></Shell>;
  const cfg = normalizeStore(p.store, p.activities || []);
  return (<Shell title={p.name} onBack={onBack}><StoreFront d={{ ...p, id: p.id, description: p.description, show_catalog: p.show_catalog }} cfg={cfg} prods={prods} svcs={svcs} more={more} busy={busy} onMore={() => loadP(prods.length)} onOrder={onOrder} pos={pos} /></Shell>);
}

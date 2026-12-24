import { getPosition, geoError } from './geo';
import { useEffect, useState } from 'react';
import { PUB_CATEGORIES, ACTIVITY_GROUPS, searchActivities, shopCards, fmtKm, normalizeStore, type PubCategory } from '../core';
import { Ico } from './AppShell';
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
const TONES = ['#0f4c5c', '#9a3412', '#3f6212', '#6b21a8', '#075985', '#92400e', '#9f1239', '#115e59'];
const CAT_ICON: Record<string, string> = { restaurant: 'fork', shop: 'store', mall: 'building', pharmacy: 'coin', health: 'users', tourism: 'globe', other: 'gear' };
interface Sel { acts: string[] | null; q: string; label: string }
/** دليل الزوّار: بيشتغل من غير حساب. بطاقات الأقسام ← بطاقات أنواع المحلات ← قايمة مرتبة بالأقرب ← تفاصيل النشاط. */
export default function Discover({ onBack, onOrder }: { onBack: () => void; onOrder: (code: string) => void }) {
  const l = useLang(); const [cat, setCat] = useState<PubCategory | null>(null); const [sel, setSel] = useState<Sel | null>(null); const [pick, setPick] = useState<string | null>(null);
  const [pos, setPos] = useState<{ lat: number; lng: number } | null>(null); const [locMsg, setLocMsg] = useState(''); const [radius, setRadiusS] = useState<number | null>(getRadius()); const [q, setQ] = useState('');
  const setRadius = (r: number | null) => { setRadiusS(r); saveRadius(r); };
  const locate = async () => { setLocMsg(''); try { const x = await getPosition(); setPos({ lat: x.lat, lng: x.lng }); } catch (e) { setLocMsg(geoError(e) + ' هنعرض النتائج من غير ترتيب بالمسافة.'); } };
  useEffect(() => { if (!pos) locate(); }, []);
  const back = () => { if (pick) return setPick(null); if (sel) return setSel(null); if (cat) return setCat(null); onBack(); };
  const ar = l === 'ar'; const hits = q.trim().length >= 2 ? searchActivities(q) : [];
  const search = (
    <div className="dsearch"><input type="search" enterKeyHint="search" placeholder={ar ? 'ابحث: محل موبايل، حلاق، قطع غيار، صيدلية…' : 'Search: phone shop, barber, spare parts…'} value={q} onChange={(e) => setQ(e.target.value)} aria-label={ar ? 'بحث' : 'Search'} />
      {q.trim().length >= 2 && <div className="dres">{hits.map((h) => <button key={h.key} type="button" onClick={() => setSel({ acts: [h.key], q: '', label: h[l] })}><b>{h[l]}</b><small>{ACTIVITY_GROUPS.find((g) => g.key === h.group)?.[l]}</small></button>)}
        <button type="button" className="all" onClick={() => setSel({ acts: hits.length ? hits.map((h) => h.key) : null, q: q.trim(), label: q.trim() })}>{ar ? `كل نتائج «${q.trim()}»` : `All results for “${q.trim()}”`}</button></div>}</div>);
  if (pick) return <Detail id={pick} onBack={back} onOrder={onOrder} pos={pos} />;
  if (sel) return <List cat={null} acts={sel.acts} q0={sel.q} title={sel.label} pos={pos} locMsg={locMsg} locate={locate} radius={radius} setRadius={setRadius} onBack={back} onPick={setPick} />;
  if (cat === 'shop') return (<Shell title={ar ? 'المحلات' : 'Shops'} onBack={back}>{search}<RadiusBar radius={radius} setRadius={setRadius} />
    {shopCards().map((g) => <section key={g.group.key} className="dgrp"><h4>{g.group[l]}</h4><div className="dcards">{g.acts.map((a, i) => <button key={a.key} type="button" className="dcard" style={{ background: TONES[(i + g.group.key.length) % TONES.length] }} onClick={() => setSel({ acts: [a.key], q: '', label: a[l] })}><b>{a[l]}</b></button>)}</div></section>)}</Shell>);
  if (cat) { const c = PUB_CATEGORIES.find((x) => x.key === cat); return <List cat={cat} acts={null} q0="" title={c ? c[l] : ''} pos={pos} locMsg={locMsg} locate={locate} radius={radius} setRadius={setRadius} onBack={back} onPick={setPick} />; }
  return (<Shell title={ar ? 'إيه اللي بتدور عليه؟' : 'What are you looking for?'} onBack={back}>{search}<RadiusBar radius={radius} setRadius={setRadius} />
    <div className="dcards big">{PUB_CATEGORIES.map((c, i) => <button key={c.key} className="dcard" style={{ background: TONES[i % TONES.length] }} onClick={() => setCat(c.key)}><Ico k={CAT_ICON[c.key] || 'store'} size={30} /><b>{c[l]}</b></button>)}</div></Shell>);
}
function RadiusBar({ radius, setRadius }: { radius: number | null; setRadius: (r: number | null) => void }) {
  const l = useLang(); return (<div className="row rad"><small>{l === 'ar' ? 'المحيط حواليك:' : 'Within:'}</small>{[1, 3, 5, 10, 25].map((k) => <button key={k} type="button" className={radius === k ? 'on' : ''} onClick={() => setRadius(k)}>{k} {l === 'ar' ? 'كم' : 'km'}</button>)}<button type="button" className={radius == null ? 'on' : ''} onClick={() => setRadius(null)}>{l === 'ar' ? 'الكل' : 'All'}</button></div>);
}
function Shell({ title, onBack, children }: { title: string; onBack: () => void; children: React.ReactNode }) {
  return (<div className="login"><div className="box wide"><div className="row"><button type="button" onClick={onBack}>رجوع</button><h3 style={{ margin: 0 }}>{title}</h3></div>{children}</div></div>);
}
function List({ cat, acts, q0, title, pos, locMsg, locate, radius, setRadius, onBack, onPick }: { cat: PubCategory | null; acts: string[] | null; q0: string; title: string; pos: { lat: number; lng: number } | null; locMsg: string; locate: () => void; radius: number | null; setRadius: (r: number | null) => void; onBack: () => void; onPick: (id: string) => void }) {
  const [rows, setRows] = useState<Item[]>([]); const [q, setQ] = useState(q0); const [more, setMore] = useState(false); const [busy, setBusy] = useState(true); const [err, setErr] = useState(''); const [onlyDeliver, setOnlyDeliver] = useState(false);
  const load = async (off: number, reset: boolean) => { setBusy(true); setErr(''); const { data, error } = await db().rpc('pub_search2', { p_category: cat, p_acts: acts, p_lat: pos?.lat ?? null, p_lng: pos?.lng ?? null, p_q: q.trim() || null, p_limit: PAGE, p_offset: off, p_radius_km: pos ? radius : null }); setBusy(false); if (error) return setErr('تعذّر التحميل. اتأكد من الإنترنت.');
    const list = (data as Item[]) || []; setRows((r) => (reset ? list : [...r, ...list])); setMore(list.length === PAGE); };
  useEffect(() => { const id = setTimeout(() => load(0, true), 250); return () => clearTimeout(id); }, [cat, acts?.join(','), pos?.lat, pos?.lng, q, radius]);
  const shown = onlyDeliver ? rows.filter((r) => r.delivers) : rows;
  return (<Shell title={title} onBack={onBack}>
    <input placeholder="ابحث بالاسم" value={q} onChange={(e) => setQ(e.target.value)} />
    <div className="row"><label><input type="checkbox" checked={onlyDeliver} onChange={(e) => setOnlyDeliver(e.target.checked)} /> فيه توصيل للمنزل بس</label>{!pos && <button type="button" onClick={locate}>رتّب بالأقرب ليّ</button>}</div>
    {pos ? <RadiusBar radius={radius} setRadius={setRadius} /> : null}{locMsg && <small>{locMsg}</small>}{err && <div className="msg">{err}</div>}
    {busy && !rows.length ? <div className="skel"><i /><i /><i /></div> : shown.length ? shown.map((r) => (<button key={r.id} type="button" className="plc" onClick={() => onPick(r.id)}>
      {r.logo_url ? <img src={r.logo_url} alt="" loading="lazy" width={48} height={48} /> : <span className="lg">{r.name.slice(0, 1)}</span>}
      <span className="tx"><b>{r.name}</b><small>{r.address || ''}</small></span>
      <span className="bd">{r.distance_km != null && <em>{fmtKm(r.distance_km)}</em>}{r.delivers && <em className="ok">توصيل</em>}</span></button>)) : !busy && <div className="msg">{pos && radius ? 'مفيش أنشطة في المحيط ده. جرّب محيط أكبر.' : 'مفيش أنشطة هنا لسه.'}</div>}
    {more && <button type="button" disabled={busy} onClick={() => load(rows.length, false)}>{busy ? '…' : 'عرض المزيد'}</button>}
  </Shell>);
}
function Detail({ id, onBack, onOrder, pos }: { id: string; onBack: () => void; onOrder: (code: string) => void; pos: { lat: number; lng: number } | null }) {
  const [p, setP] = useState<Prof | null | undefined>(undefined); const [prods, setProds] = useState<SProd[]>([]); const [svcs, setSvcs] = useState<SSvc[]>([]); const [more, setMore] = useState(false); const [busy, setBusy] = useState(false);
  const loadP = async (off: number) => { setBusy(true); const { data } = await db().rpc('pub_catalog', { p_id: id, p_limit: 30, p_offset: off }); setBusy(false); const d = (data as SProd[]) || []; setProds((x) => (off ? [...x, ...d] : d)); setMore(d.length === 30); };
  useEffect(() => { db().rpc('pub_profile', { p_id: id }).then(({ data }) => { setP((data as Prof) || null); if ((data as Prof)?.show_catalog && (data as Prof).category !== 'restaurant') loadP(0); }); db().rpc('pub_services', { p_id: id }).then(({ data }) => setSvcs((data as SSvc[]) || [])); }, [id]);
  if (p === undefined) return <Shell title="…" onBack={onBack}><div className="skel"><i /><i /></div></Shell>;
  if (!p) return <Shell title="مش متاح" onBack={onBack}><div className="msg">النشاط ده مش متاح دلوقتي.</div></Shell>;
  const cfg = normalizeStore(p.store, p.activities || []);
  return (<Shell title={p.name} onBack={onBack}><StoreFront d={{ ...p, id: p.id, description: p.description, show_catalog: p.show_catalog }} cfg={cfg} prods={prods} svcs={svcs} more={more} busy={busy} onMore={() => loadP(prods.length)} onOrder={onOrder} pos={pos} /></Shell>);
}

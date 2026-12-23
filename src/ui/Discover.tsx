import { useEffect, useState } from 'react';
import { PUB_CATEGORIES, SHOP_SUBS, fmt, fmtKm, type PubCategory } from '../core';
import { db } from './cloud';
import { useLang } from './i18n';
interface Item { id: string; name: string; code: string | null; category: PubCategory; subcategory: string | null; logo_url: string | null; address: string | null; phone: string | null; whatsapp: string | null; delivers: boolean; hours: string | null; distance_km: number | null }
interface Prof extends Item { description: string | null; cover_url: string | null; lat: number | null; lng: number | null; show_catalog: boolean }
interface Prod { id: string; name: string; price: number; category: string | null; unit: string }
const PAGE = 20;
const digits = (s: string | null) => (s || '').replace(/\D/g, '');
/** دليل الزوّار: بيشتغل من غير حساب. تصنيفات ← قايمة مرتبة بالأقرب ← تفاصيل النشاط. الطلب من المطعم بيفتح صفحة الطلب الموجودة. */
export default function Discover({ onBack, onOrder }: { onBack: () => void; onOrder: (code: string) => void }) {
  const l = useLang(); const [cat, setCat] = useState<PubCategory | null>(null); const [sub, setSub] = useState<string | null>(null); const [pick, setPick] = useState<string | null>(null);
  const [pos, setPos] = useState<{ lat: number; lng: number } | null>(null); const [locMsg, setLocMsg] = useState('');
  const locate = () => { setLocMsg(''); if (!navigator.geolocation) return setLocMsg('الجهاز مش بيدعم تحديد الموقع'); navigator.geolocation.getCurrentPosition((p) => setPos({ lat: p.coords.latitude, lng: p.coords.longitude }), () => setLocMsg('مقدرناش نعرف مكانك. هنعرض النتائج من غير ترتيب بالمسافة.'), { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }); };
  const back = () => { if (pick) return setPick(null); if (sub) return setSub(null); if (cat) return setCat(null); onBack(); };
  const catName = PUB_CATEGORIES.find((c) => c.key === cat);
  if (pick) return <Detail id={pick} onBack={back} onOrder={onOrder} pos={pos} />;
  if (cat === 'shop' && !sub) return (<Shell title="محلات" onBack={back}><p>اختار نوع المحل:</p><div className="cards">{SHOP_SUBS.map((g) => <button key={g.key} className="bigcard" onClick={() => setSub(g.key)}><b>{l === 'ar' ? g.ar : g.en}</b></button>)}<button className="bigcard" onClick={() => setSub('')}><b>{l === 'ar' ? 'كل المحلات' : 'All shops'}</b></button></div></Shell>);
  if (cat) return <List cat={cat} sub={sub || null} title={catName ? (l === 'ar' ? catName.ar : catName.en) : ''} pos={pos} locMsg={locMsg} locate={locate} onBack={back} onPick={setPick} />;
  return (<Shell title="إيه اللي بتدور عليه؟" onBack={back}><div className="cards">{PUB_CATEGORIES.map((c) => <button key={c.key} className="bigcard" onClick={() => { setCat(c.key); if (!pos) locate(); }}><span className="ic">{c.icon}</span><b>{l === 'ar' ? c.ar : c.en}</b></button>)}</div></Shell>);
}
function Shell({ title, onBack, children }: { title: string; onBack: () => void; children: React.ReactNode }) {
  return (<div className="login"><div className="box wide"><div className="row"><button type="button" onClick={onBack}>رجوع</button><h3 style={{ margin: 0 }}>{title}</h3></div>{children}</div></div>);
}
function List({ cat, sub, title, pos, locMsg, locate, onBack, onPick }: { cat: PubCategory; sub: string | null; title: string; pos: { lat: number; lng: number } | null; locMsg: string; locate: () => void; onBack: () => void; onPick: (id: string) => void }) {
  const [rows, setRows] = useState<Item[]>([]); const [q, setQ] = useState(''); const [more, setMore] = useState(false); const [busy, setBusy] = useState(true); const [err, setErr] = useState(''); const [onlyDeliver, setOnlyDeliver] = useState(false); const [radius, setRadius] = useState<number | null>(null);
  const load = async (off: number, reset: boolean) => { setBusy(true); setErr(''); const { data, error } = await db().rpc('pub_search', { p_category: cat, p_sub: sub || null, p_lat: pos?.lat ?? null, p_lng: pos?.lng ?? null, p_q: q.trim() || null, p_limit: PAGE, p_offset: off, p_radius_km: pos ? radius : null }); setBusy(false); if (error) return setErr('تعذّر التحميل. اتأكد من الإنترنت.'); const d = (data as Item[]) || []; setRows((r) => (reset ? d : [...r, ...d])); setMore(d.length === PAGE); };
  useEffect(() => { const id = setTimeout(() => load(0, true), 250); return () => clearTimeout(id); }, [cat, sub, pos?.lat, pos?.lng, q, radius]);
  const shown = onlyDeliver ? rows.filter((r) => r.delivers) : rows;
  return (<Shell title={title} onBack={onBack}>
    <input placeholder="ابحث بالاسم" value={q} onChange={(e) => setQ(e.target.value)} />
    <div className="row"><label><input type="checkbox" checked={onlyDeliver} onChange={(e) => setOnlyDeliver(e.target.checked)} /> فيه توصيل للمنزل بس</label>{!pos && <button type="button" onClick={locate}>رتّب بالأقرب ليّ</button>}</div>
    {pos && <div className="row"><small>المحيط:</small>{[1, 3, 5, 10, 25].map((k) => <button key={k} type="button" className={radius === k ? 'on' : ''} onClick={() => setRadius(k)}>{k} كم</button>)}<button type="button" className={radius == null ? 'on' : ''} onClick={() => setRadius(null)}>الكل</button></div>}{locMsg && <small>{locMsg}</small>}{err && <div className="msg">{err}</div>}
    {busy && !rows.length ? <div className="skel"><i /><i /><i /></div> : shown.length ? shown.map((r) => (<button key={r.id} type="button" className="plc" onClick={() => onPick(r.id)}>
      {r.logo_url ? <img src={r.logo_url} alt="" loading="lazy" width={48} height={48} /> : <span className="lg">{r.name.slice(0, 1)}</span>}
      <span className="tx"><b>{r.name}</b><small>{r.address || ''}</small></span>
      <span className="bd">{r.distance_km != null && <em>{fmtKm(r.distance_km)}</em>}{r.delivers && <em className="ok">توصيل</em>}</span></button>)) : !busy && <div className="msg">{radius ? 'مفيش أنشطة في المحيط ده. جرّب محيط أكبر.' : 'مفيش أنشطة في القسم ده لسه.'}</div>}
    {more && <button type="button" disabled={busy} onClick={() => load(rows.length, false)}>{busy ? '…' : 'عرض المزيد'}</button>}
  </Shell>);
}
function Detail({ id, onBack, onOrder, pos }: { id: string; onBack: () => void; onOrder: (code: string) => void; pos: { lat: number; lng: number } | null }) {
  const [p, setP] = useState<Prof | null | undefined>(undefined); const [prods, setProds] = useState<Prod[]>([]); const [more, setMore] = useState(false); const [busy, setBusy] = useState(false);
  const loadP = async (off: number) => { setBusy(true); const { data } = await db().rpc('pub_catalog', { p_id: id, p_limit: 30, p_offset: off }); setBusy(false); const d = (data as Prod[]) || []; setProds((x) => (off ? [...x, ...d] : d)); setMore(d.length === 30); };
  useEffect(() => { db().rpc('pub_profile', { p_id: id }).then(({ data }) => { setP((data as Prof) || null); if ((data as Prof)?.show_catalog && (data as Prof).category !== 'restaurant') loadP(0); }); }, [id]);
  if (p === undefined) return <Shell title="…" onBack={onBack}><div className="skel"><i /><i /></div></Shell>;
  if (!p) return <Shell title="مش متاح" onBack={onBack}><div className="msg">النشاط ده مش متاح دلوقتي.</div></Shell>;
  const map = p.lat != null && p.lng != null ? `https://www.google.com/maps/dir/?api=1${pos ? `&origin=${pos.lat},${pos.lng}` : ''}&destination=${p.lat},${p.lng}` : null;
  return (<Shell title={p.name} onBack={onBack}>
    {p.cover_url && <img src={p.cover_url} alt="" loading="lazy" style={{ width: '100%', maxHeight: 180, objectFit: 'cover', borderRadius: 10 }} />}
    {p.description && <p>{p.description}</p>}
    <div className="row">{p.delivers ? <em className="ok">فيه توصيل للمنزل</em> : <em>مفيش توصيل</em>}{p.hours && <em>{p.hours}</em>}</div>
    {p.address && <div>{p.address}</div>}
    <div className="row">{p.phone && <a className="btnlink" href={`tel:${digits(p.phone)}`}>اتصال</a>}{p.whatsapp && <a className="btnlink" href={`https://wa.me/${digits(p.whatsapp)}`} target="_blank" rel="noreferrer">واتساب</a>}{map && <a className="btnlink" href={map} target="_blank" rel="noreferrer">الاتجاهات</a>}</div>
    {p.category === 'restaurant' && p.code && <button className="pay" onClick={() => onOrder(p.code!)}>شوف المنيو واطلب</button>}
    {p.category !== 'restaurant' && p.show_catalog && (prods.length ? <div><b>المنتجات</b>{prods.map((x) => <div key={x.id} className="prow"><span>{x.name}</span><b>{fmt(x.price)}</b></div>)}{more && <button type="button" disabled={busy} onClick={() => loadP(prods.length)}>{busy ? '…' : 'عرض المزيد'}</button>}</div> : busy ? <div className="skel"><i /><i /></div> : <small>مفيش منتجات معروضة.</small>)}
  </Shell>);
}

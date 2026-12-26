import { useEffect, useMemo, useState } from 'react';
import { TEMPLATES, CTA_LABEL, SECTION_LABEL, fmt, bookingForm, nightsBetween, type StoreConfig, type SectionKey, type BookForm } from '../core';
import { db } from './cloud';
import MapView from './MapView';
export interface StoreData { id?: string; name: string; code: string | null; description: string | null; logo_url: string | null; cover_url: string | null; phone: string | null; whatsapp: string | null; address: string | null; lat: number | null; lng: number | null; hours: string | null; delivers: boolean; show_catalog: boolean; category: string; activities?: string[] }
export interface SProd { id: string; name: string; price: number; category: string | null; unit: string; image_url?: string | null }
export interface SSvc { id: string; name: string; price: number; duration_min: number }
const digits = (s: string | null) => (s || '').replace(/\D/g, '');
const safeImg = (u?: string | null) => (u && /^https:\/\//i.test(u) ? u : '');
const ERR: Record<string, string> = { bad_name: 'اكتب اسمك (حرفين على الأقل)', bad_phone: 'رقم التليفون غير صحيح', bad_time: 'اختار ميعاد صحيح في المستقبل', too_many: 'عندك طلبات كتير النهاردة. هنتواصل معاك قريب.', busy: 'النشاط عليه طلبات كتير دلوقتي. جرّب بعد شوية أو كلّمهم تليفون.', unavailable: 'النشاط مش بيستقبل طلبات دلوقتي', need_date: 'اختار تاريخ الوصول والمغادرة' };
const localInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
interface Props { d: StoreData; cfg: StoreConfig; prods: SProd[]; svcs: SSvc[]; more?: boolean; busy?: boolean; onMore?: () => void; onOrder?: (code: string) => void; pos?: { lat: number; lng: number } | null; preview?: boolean }
/** المتجر العام: بيتغيّر شكله حسب القالب اللي صاحب النشاط اختاره (متجري ← الإعدادات). نفس المكوّن بيتستخدم للمعاينة الحية. */
export default function StoreFront({ d, cfg, prods, svcs, more, busy, onMore, onOrder, pos, preview }: Props) {
  const [q, setQ] = useState(''); const [cat, setCat] = useState(''); const [pickd, setPickd] = useState<Record<string, boolean>>({}); const [book, setBook] = useState<SSvc | 'any' | null>(null);
  const tpl = TEMPLATES.find((t) => t.key === cfg.template)!; const wa = digits(d.whatsapp) || digits(d.phone); const tel = digits(d.phone) || digits(d.whatsapp);
  const cats = useMemo(() => [...new Set(prods.map((p) => p.category).filter(Boolean) as string[])], [prods]);
  const shown = prods.filter((p) => (!cat || p.category === cat) && (!q.trim() || p.name.includes(q.trim())));
  const msg = (t: string) => `https://wa.me/${wa}?text=${encodeURIComponent(t)}`;
  const dir = d.lat != null && d.lng != null ? `https://www.google.com/maps/dir/?api=1${pos ? `&origin=${pos.lat},${pos.lng}` : ''}&destination=${d.lat},${d.lng}` : null;
  const quoteItems = prods.filter((p) => pickd[p.id]);
  const form = useMemo(() => bookingForm(d.activities || []), [d.activities]);
  const [resume, setResume] = useState(() => (d.id ? lsGet(bkKey(d.id)) : ''));
  const cta = () => {
    if (preview) return <span className="sf-cta">{CTA_LABEL[cfg.cta]}</span>;
    if (cfg.cta === 'order' && d.code && onOrder) return <button type="button" className="sf-cta" onClick={() => onOrder(d.code!)}>{CTA_LABEL.order}</button>;
    if (cfg.cta === 'book') return <button type="button" className="sf-cta" onClick={() => setBook('any')}>{CTA_LABEL.book}</button>;
    if (cfg.cta === 'call' && tel) return <a className="sf-cta" href={`tel:${tel}`}>{CTA_LABEL.call}</a>;
    if (wa) return <a className="sf-cta" href={msg(cfg.cta === 'quote' ? `السلام عليكم، عايز عرض سعر من ${d.name}` : `السلام عليكم، عايز أستفسر من ${d.name}`)} target="_blank" rel="noreferrer">{cfg.cta === 'quote' ? CTA_LABEL.quote : CTA_LABEL.whatsapp}</a>;
    return null;
  };
  const price = (n: number) => (n > 0 ? fmt(n) : 'حسب المعاينة');
  const Prod = (p: SProd) => {
    const img = safeImg(p.image_url); const isCat = cfg.template === 'catalog' && !preview;
    return (<div key={p.id} className={`sf-pc${isCat && pickd[p.id] ? ' sel' : ''}`}><div className="sf-pimg">{img ? <img src={img} alt={p.name} loading="lazy" decoding="async" /> : <span className="sf-ph">{p.name.slice(0, 1)}</span>}{isCat && <label className="sf-chk"><input type="checkbox" aria-label="ضيف لطلب عرض السعر" checked={!!pickd[p.id]} onChange={(e) => setPickd({ ...pickd, [p.id]: e.target.checked })} /></label>}</div>
      <b>{p.name}</b>{p.category && <small className="sf-pcat">{p.category}</small>}
      <span className="sf-prc"><em>{fmt(p.price)}</em><small>/ {p.unit}</small></span>
      {!preview && cfg.template === 'resto' && d.code && onOrder && <button type="button" className="sf-add" onClick={() => onOrder(d.code!)}>اطلب</button>}
      {!preview && cfg.template === 'pharma' && wa && <a className="sf-add" href={msg(`السلام عليكم، هل ${p.name} متوفر؟`)} target="_blank" rel="noreferrer">اسأل عن التوفر</a>}
      {!preview && (cfg.template === 'boutique' || cfg.template === 'market' || cfg.template === 'showcase') && wa && <a className="sf-add" href={msg(`السلام عليكم، عايز أطلب ${p.name} من ${d.name}`)} target="_blank" rel="noreferrer">اطلب</a>}</div>);
  };
  const block = (s: SectionKey) => {
    if (!cfg.sections[s]) return null;
    switch (s) {
      case 'offer': return cfg.announcement ? <div key={s} className="sf-offer">{cfg.announcement}</div> : null;
      case 'about': return d.description ? <section key={s} className="sf-sec"><h4>{SECTION_LABEL.about}</h4><p>{d.description}</p></section> : null;
      case 'products': return d.show_catalog ? (<section key={s} className="sf-sec"><h4>{SECTION_LABEL.products}</h4>
        <input className="sf-search" placeholder={cfg.template === 'pharma' ? 'ابحث عن دواء أو منتج' : 'ابحث بالاسم'} value={q} onChange={(e) => setQ(e.target.value)} />
        {cats.length > 1 && <div className="sf-cats"><button type="button" className={!cat ? 'on' : ''} onClick={() => setCat('')}>الكل</button>{cats.map((c) => <button key={c} type="button" className={cat === c ? 'on' : ''} onClick={() => setCat(c)}>{c}</button>)}</div>}
        {cfg.layout === 'showroom' ? <Showroom list={shown} wa={wa} name={d.name} preview={!!preview} /> : <div className="sf-grid">{shown.map(Prod)}</div>}
        {!shown.length && <small>{busy ? 'جاري التحميل…' : 'مفيش منتجات معروضة لسه.'}</small>}
        {more && onMore && <button type="button" disabled={busy} onClick={onMore}>{busy ? '…' : 'عرض المزيد'}</button>}</section>) : null;
      case 'services': return svcs.length || preview ? (<section key={s} className="sf-sec"><h4>{SECTION_LABEL.services}</h4><div className="sf-list">{svcs.map((v) => (<div key={v.id} className="sf-sv"><span className="sf-nm"><b>{v.name}</b>{v.duration_min > 0 && v.duration_min < 1440 && <small>{v.duration_min} دقيقة</small>}</span><span className="sf-pp"><em>{price(v.price)}</em>{!preview && (cfg.cta === 'book' || cfg.template === 'booking') && <button type="button" onClick={() => setBook(v)}>احجز</button>}</span></div>))}{!svcs.length && <small>الخدمات اللي هتضيفها من شاشة الخدمات هتظهر هنا.</small>}</div></section>) : null;
      case 'gallery': return cfg.gallery.length ? <section key={s} className="sf-sec"><h4>{SECTION_LABEL.gallery}</h4><div className="sf-gal">{cfg.gallery.map((u) => <img key={u} src={u} alt="" loading="lazy" />)}</div></section> : null;
      case 'hours': return d.hours ? <section key={s} className="sf-sec"><h4>{SECTION_LABEL.hours}</h4><p>{d.hours}</p></section> : null;
      case 'contact': return (d.phone || d.whatsapp) ? <section key={s} className="sf-sec"><h4>{SECTION_LABEL.contact}</h4><div className="row">{tel && <a className="btnlink" href={preview ? undefined : `tel:${tel}`}>اتصال</a>}{wa && <a className="btnlink" href={preview ? undefined : msg(`السلام عليكم من دليل نوديفا: ${d.name}`)} target="_blank" rel="noreferrer">واتساب</a>}</div><small dir="ltr">{d.phone}</small></section> : null;
      case 'map': return d.lat != null && d.lng != null ? <section key={s} className="sf-sec"><h4>{SECTION_LABEL.map}</h4>{d.address && <p>{d.address}</p>}{!preview && <MapView pins={[{ id: 'x', lat: d.lat, lng: d.lng, label: d.name, color: cfg.accent }]} height={180} />}{dir && !preview && <a className="btnlink" href={dir} target="_blank" rel="noreferrer">الاتجاهات</a>}</section> : null;
    }
  };
  const cover = safeImg(d.cover_url); const logo = safeImg(d.logo_url);
  return (<div className={`sf sf-${cfg.template}`} style={{ ['--ac' as any]: cfg.accent }}>
    <header className="sf-hero" style={cover ? { backgroundImage: `linear-gradient(180deg,#0000 30%,#000a),url("${cover}")` } : undefined}>
      <div className="sf-id">{logo ? <img src={logo} alt="" className="sf-logo" /> : <span className="sf-logo lg">{d.name.slice(0, 1)}</span>}<div><h2>{d.name}</h2>{cfg.tagline && <p>{cfg.tagline}</p>}</div></div>
    </header>
    <div className="sf-badges">{d.delivers && <span>توصيل للمنزل</span>}{cfg.badges.map((b) => <span key={b}>{b}</span>)}</div>
    <div className="sf-actions">{cta()}{dir && !preview && <a className="sf-sec2" href={dir} target="_blank" rel="noreferrer">الاتجاهات</a>}</div>
    {tpl.sections.map(block)}
    {quoteItems.length > 0 && wa && <div className="sf-bar"><b>{quoteItems.length} صنف</b><a className="sf-cta" href={msg(`السلام عليكم، عايز عرض سعر على:\n${quoteItems.map((p) => '- ' + p.name + ' (' + p.unit + ')').join('\n')}`)} target="_blank" rel="noreferrer">ابعت طلب عرض السعر</a></div>}
    {book && <BookSheet d={d} cfg={cfg} form={form} svcs={svcs} first={book === 'any' ? null : book} onClose={() => setBook(null)} wa={wa} />}
    {resume && !book && !preview && <div className="modal-bg" role="dialog" aria-modal="true"><div className="modal-card" style={{ textAlign: 'start', maxWidth: 420 }}><BookingDone d={d} track={resume} wa={wa} onClose={() => { lsDel(bkKey(d.id)); setResume(''); }} /></div></div>}
  </div>);
}
const bkKey = (id?: string) => `nv-bk-${id || ''}`;
const lsGet = (k: string) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const lsSet = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* بدون تخزين */ } };
const lsDel = (k: string) => { try { localStorage.removeItem(k); } catch { /* بدون تخزين */ } };
const today = () => localInput(new Date()).slice(0, 10);
const addDays = (n: number) => localInput(new Date(Date.now() + n * 86400000)).slice(0, 10);
function BookSheet({ d, cfg, form, svcs, first, onClose, wa }: { d: StoreData; cfg: StoreConfig; form: BookForm; svcs: SSvc[]; first: SSvc | null; onClose: () => void; wa: string }) {
  const [f, setF] = useState({ svc: first?.id || (form.mode === 'stay' && svcs[0] ? svcs[0].id : ''), name: '', phone: '', at: localInput(new Date(Date.now() + 86400000)), note: '' });
  const [x, setX] = useState<Record<string, string>>(form.mode === 'stay' ? { checkin: addDays(1), checkout: addDays(2), rooms: '1', guests: '2' } : {});
  const [msg, setMsg] = useState(''); const [track, setTrack] = useState(''); const [busy, setBusy] = useState(false);
  const sv = svcs.find((v) => v.id === f.svc); const nights = form.mode === 'stay' ? nightsBetween(x.checkin || '', x.checkout || '') : 1; const units = Math.max(1, Number(x.rooms || 1));
  const est = sv && nights > 0 ? sv.price * nights * units : 0; const dep = Math.round(est * (cfg.deposit_pct || 0) / 100);
  const send = async () => {
    if (!d.id) return setMsg('ده وضع مراجعة: الإرسال متعطّل.'); setMsg('');
    for (const fl of form.fields) if (fl.req && !(x[fl.k] || '').trim()) return setMsg(`اكتب: ${fl.label}`);
    if (form.mode === 'stay' && nights < 1) return setMsg(ERR.need_date);
    setBusy(true);
    const details = Object.fromEntries(Object.entries(x).filter(([, v]) => v !== ''));
    const { data, error } = await db().rpc('pub_request_booking2', { p_id: d.id, p_service: f.svc || null, p_name: f.name, p_phone: f.phone, p_at: new Date(f.at).toISOString(), p_note: f.note || null, p_details: details });
    setBusy(false); if (error || !data) { const k = Object.keys(ERR).find((z) => (error?.message || '').includes(z)); return setMsg(k ? ERR[k] : 'تعذّر إرسال الطلب. جرّب تاني.'); }
    const t = (data as any).track as string; lsSet(bkKey(d.id), t); setTrack(t);
  };
  const fld = (fl: BookForm['fields'][number]) => { const v = x[fl.k] || ''; const on = (e: { target: { value: string } }) => setX({ ...x, [fl.k]: e.target.value });
    return (<label key={fl.k}>{fl.label}{fl.req ? ' *' : ''}{fl.type === 'area' ? <textarea maxLength={160} value={v} onChange={on} /> : fl.type === 'select' ? <select value={v} onChange={on}><option value="">—</option>{fl.opts!.map((o) => <option key={o}>{o}</option>)}</select> : <input type={fl.type === 'number' ? 'number' : fl.type === 'date' ? 'date' : 'text'} min={fl.type === 'date' ? (fl.k === 'checkout' ? x.checkin || today() : today()) : fl.type === 'number' ? 1 : undefined} inputMode={fl.type === 'number' ? 'numeric' : undefined} maxLength={fl.type === 'text' ? 120 : undefined} value={v} onChange={on} />}</label>); };
  return (<div className="modal-bg" role="dialog" aria-modal="true"><div className="modal-card" style={{ textAlign: 'start', maxWidth: 420, maxHeight: '92vh', overflowY: 'auto' }}>
    {track ? <BookingDone d={d} track={track} wa={wa} onClose={() => { lsDel(bkKey(d.id)); onClose(); }} /> : <>
      <b>{form.title} في {d.name}</b>
      {svcs.length > 0 && <label>{form.svcLabel}<select value={f.svc} onChange={(e) => setF({ ...f, svc: e.target.value })}>{form.mode !== 'stay' && <option value="">أي خدمة / استفسار</option>}{svcs.map((s) => <option key={s.id} value={s.id}>{s.name}{s.price > 0 ? ` — ${fmt(s.price)}${form.mode === 'stay' ? ' / ليلة' : ''}` : ''}</option>)}</select></label>}
      <input placeholder="اسمك" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /><input dir="ltr" inputMode="tel" placeholder="رقم التليفون" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
      {form.mode !== 'stay' && <label>الميعاد المناسب<input type="datetime-local" value={f.at} onChange={(e) => setF({ ...f, at: e.target.value })} /></label>}
      {form.fields.map(fld)}
      <textarea placeholder="ملاحظات (اختياري)" maxLength={300} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
      {est > 0 && <div className="card"><b>الإجمالي {fmt(est)}</b>{form.mode === 'stay' && <small> ({nights} ليلة × {units} غرفة)</small>}{dep > 0 && <div>العربون المطلوب ({cfg.deposit_pct}%): <b>{fmt(dep)}</b></div>}</div>}
      {msg && <div className="msg">{msg}</div>}<small>الطلب بيوصل للنشاط ويتأكد منه. السعر النهائي بيحسبه السيرفر.</small><div className="row"><button type="button" className="pay" disabled={busy} onClick={send}>{busy ? '…' : form.sendLabel}</button><button type="button" onClick={onClose}>إلغاء</button></div></>}
  </div></div>);
}

/** تأكيد الحجز + دفع العربون (بوابة التاجر نفسه). بيتفتح بعد الإرسال وبعد الرجوع من البوابة، وبيتابع حالة الدفع لحد ما يتأكد. */
function BookingDone({ d, track, wa, onClose }: { d: StoreData; track: string; wa: string; onClose: () => void }) {
  const [st, setSt] = useState<any>(null); const [pm, setPm] = useState<any>(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [gone, setGone] = useState(false);
  useEffect(() => { let on = true; let n = 0; const f = async () => { const r = await db().rpc('pub_booking_status', { p_track: track }); if (!on) return; if (!r.data) setGone(true); else setSt(r.data); n++; };
    f(); const i = setInterval(() => { if (n < 40) f(); }, 4000); return () => { on = false; clearInterval(i); }; }, [track]);
  useEffect(() => { if (d.id) db().rpc('get_store_public_payment_methods', { p_store_id: d.id }).then((r: any) => setPm(r.data)); }, [d.id]);
  const pay = async (g: 'kashier' | 'paymob') => { setBusy(true); setErr(''); const { data, error } = await db().functions.invoke('create-store-checkout', { body: { track, gateway: g, return_url: location.origin + location.pathname } }); setBusy(false); if (error || !(data as any)?.url) return setErr('تعذّر فتح بوابة الدفع. كلّم النشاط أو جرّب بعد شوية.'); window.location.href = (data as any).url; };
  if (gone) return (<><b>الحجز مش موجود</b><div className="row"><button type="button" onClick={onClose}>إغلاق</button></div></>);
  if (!st) return <small>جاري التحميل…</small>;
  const gw = pm?.kashier ? 'kashier' : pm?.paymob ? 'paymob' : null; const due = Number(st.amount_due || 0); const paid = st.pay_status === 'paid';
  const det = st.details || {}; const rows: [string, string][] = ([['checkin', 'الوصول'], ['checkout', 'المغادرة'], ['rooms', 'الغرف'], ['guests', 'النزلاء'], ['device', 'الجهاز'], ['problem', 'المشكلة'], ['interest', 'اللي يهمك'], ['budget', 'الميزانية'], ['pay', 'طريقة الشراء'], ['requests', 'طلبات خاصة']] as [string, string][]).filter(([k]) => det[k]).map(([k, l]) => [l, String(det[k])]);
  return (<><b>{paid ? 'تم الحجز والدفع' : 'وصل طلب الحجز'}</b><p>رقم الحجز: <b dir="ltr">{track.slice(0, 8).toUpperCase()}</b> · {st.title}</p>
    {rows.length > 0 && <div className="card">{rows.map(([l, v]) => <div key={l}><small>{l}:</small> {v}</div>)}</div>}
    {Number(st.total) > 0 && <p>الإجمالي {fmt(Number(st.total))}{due > 0 && <> · العربون {fmt(due)} {paid ? <em className="ok">(مدفوع)</em> : '(لسه ما اتدفعش)'}</>}</p>}
    {!paid && due > 0 && gw && <button type="button" className="pay" disabled={busy} onClick={() => pay(gw)}>{busy ? '…' : `ادفع العربون ${fmt(due)} بالفيزا / المحفظة`}</button>}
    {!paid && due > 0 && !gw && <small>الدفع الأونلاين مش متاح عند النشاط دلوقتي. هيتواصل معاك لتأكيد الحجز.</small>}
    {err && <div className="msg">{err}</div>}
    <small>{st.status === 'requested' ? `${d.name} هيراجع الطلب ويأكده معاك على التليفون. لو الحجز مش هيتأكد، العربون بيرجعلك من النشاط.` : st.status === 'booked' ? 'الحجز اتأكد.' : st.status === 'cancelled' ? 'الحجز اتلغى.' : ''}</small>
    <div className="row">{wa && <a className="btnlink" href={`https://wa.me/${wa}?text=${encodeURIComponent('السلام عليكم، بخصوص حجز رقم ' + track.slice(0, 8).toUpperCase())}`} target="_blank" rel="noreferrer">كلّمهم واتساب</a>}<button type="button" className="pay" onClick={onClose}>تمام</button></div></>);
}

/** معرض العرض: سهمين يقلّبوا بين المنتجات على المسرح الكبير، شريط مصغّرات، وحقيبة تتبعت طلب واتساب */
function Showroom({ list, wa, name, preview }: { list: SProd[]; wa: string; name: string; preview: boolean }) {
  const [i, setI] = useState(0); const [bag, setBag] = useState<Record<string, number>>({}); const n = list.length; const cur = list[Math.min(i, Math.max(0, n - 1))];
  const items = list.filter((p) => bag[p.id] > 0); const total = items.reduce((a, p) => a + p.price * bag[p.id], 0);
  if (!cur) return null; const img = safeImg(cur.image_url); const go = (d: number) => setI((x) => (x + d + n) % n);
  const text = `السلام عليكم، عايز أطلب من ${name}:\n${items.map((p) => `- ${p.name} × ${bag[p.id]}`).join('\n')}\nالإجمالي: ${fmt(total)}`;
  return (<div className="sf-show"><div className="sf-stage" onKeyDown={(e) => { if (e.key === 'ArrowRight') go(-1); if (e.key === 'ArrowLeft') go(1); }} tabIndex={0}>
    <button type="button" className="sf-arr" aria-label="السابق" onClick={() => go(1)}>›</button>
    {img ? <img src={img} alt={cur.name} /> : <span className="sf-ph big">{cur.name.slice(0, 1)}</span>}
    <button type="button" className="sf-arr" aria-label="التالي" onClick={() => go(-1)}>‹</button></div>
    <div className="sf-info"><b>{cur.name}</b><span><em>{fmt(cur.price)}</em><small> / {cur.unit}</small></span>
      {!preview && <button type="button" className="sf-cta" onClick={() => setBag({ ...bag, [cur.id]: (bag[cur.id] || 0) + 1 })}>أضف للحقيبة{bag[cur.id] ? ` (${bag[cur.id]})` : ''}</button>}</div>
    <div className="sf-thumbs">{list.map((p, k) => { const t = safeImg(p.image_url); return <button type="button" key={p.id} className={k === i ? 'on' : ''} onClick={() => setI(k)} aria-label={p.name}>{t ? <img src={t} alt="" loading="lazy" /> : p.name.slice(0, 1)}</button>; })}</div>
    {items.length > 0 && wa && <div className="sf-bar"><b>{items.reduce((a, p) => a + bag[p.id], 0)} · {fmt(total)}</b><a className="sf-cta" href={`https://wa.me/${wa}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">اطلب الحقيبة على واتساب</a></div>}</div>);
}

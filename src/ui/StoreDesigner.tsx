import { useEffect, useMemo, useState } from 'react';
import { TEMPLATES, ACCENTS, CTA_LABEL, SECTION_LABEL, mergedProfile, normalizeStore, templateSections, activityName, pubCategoryFor, type StoreConfig, type StoreTemplate, type CtaKind, type SectionKey } from '../core';
import { db } from './cloud';
import { ImagePick } from './media';
import StoreFront, { type SProd, type SSvc, type StoreData } from './StoreFront';
import type { Ctx } from './session';
/** «متجري»: صاحب النشاط يختار تصميم متجره (قالب/لون/أقسام/صور/نصوص) ويشوف المعاينة الحية قبل الحفظ. */
export default function StoreDesigner({ ctx }: { ctx: Ctx }) {
  const tid = ctx.profile.tenant_id!; const acts = ctx.activities || []; const prof = useMemo(() => mergedProfile(acts), [acts.join(',')]);
  const [d, setD] = useState<StoreData | null>(null); const [cfg, setCfg] = useState<StoreConfig | null>(null); const [listed, setListed] = useState(false);
  const [prods, setProds] = useState<SProd[]>([]); const [svcs, setSvcs] = useState<SSvc[]>([]); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false); const [badgesTxt, setBadgesTxt] = useState(''); const [full, setFull] = useState(false);
  useEffect(() => {
    db().from('public_profiles').select('*').eq('tenant_id', tid).maybeSingle().then(({ data }) => {
      const r: any = data || {}; setListed(!!r.listed);
      setD({ name: ctx.settings?.storeName || ctx.branches[0]?.name || 'نشاطي', code: ctx.tenantCode, description: r.description || null, logo_url: r.logo_url || null, cover_url: r.cover_url || null, phone: r.phone || null, whatsapp: r.whatsapp || null, address: r.address || null, lat: r.lat ?? null, lng: r.lng ?? null, hours: r.hours || null, delivers: !!r.delivers, show_catalog: r.show_catalog ?? true, category: r.category || pubCategoryFor(ctx.businessType) });
      const c = normalizeStore(r.store, acts); setCfg(c); setBadgesTxt(c.badges.join('، '));
    });
    db().from('tenants').select('name').eq('id', tid).maybeSingle().then(({ data }) => data?.name && setD((x) => (x ? { ...x, name: data.name } : x)));
    db().from('products').select('id,name,price,category,unit,image_url').eq('is_active', true).eq('is_public', true).order('category', { nullsFirst: false }).limit(12).then(({ data }) => setProds(((data as any[]) || []).map((p) => ({ ...p, price: Number(p.price) }))));
    db().from('svc_services').select('id,name,price,duration_min').eq('is_active', true).order('name').limit(12).then(({ data }) => setSvcs(((data as any[]) || []).map((s) => ({ ...s, price: Number(s.price) }))));
  }, [tid]);
  if (!d || !cfg) return <div className="card">جاري التحميل…</div>;
  const tpl = TEMPLATES.find((t) => t.key === cfg.template)!; const rec = prof.template;
  const set = (patch: Partial<StoreConfig>) => setCfg({ ...cfg, ...patch });
  const pickTemplate = (t: StoreTemplate) => { const ti = TEMPLATES.find((x) => x.key === t)!; set({ template: t, layout: ti.layout, sections: templateSections(t), cta: t === 'resto' ? 'order' : t === 'booking' ? 'book' : cfg.cta === 'order' || cfg.cta === 'book' ? 'whatsapp' : cfg.cta }); };
  const save = async () => {
    setBusy(true); setMsg(''); const store = normalizeStore({ ...cfg, badges: badgesTxt.split(/[،,]/).map((x) => x.trim()).filter(Boolean) }, acts);
    const { error } = await db().from('public_profiles').upsert({ tenant_id: tid, store, logo_url: d.logo_url, cover_url: d.cover_url, category: d.category, updated_at: new Date().toISOString() }, { onConflict: 'tenant_id' });
    setBusy(false); if (error) return setMsg(error.message); setCfg(store); setMsg(listed ? 'اتحفظ. المتجر بيظهر للزوّار بالشكل ده.' : 'اتحفظ. المتجر لسه مش ظاهر للزوّار: فعّله من «ملف النشاط العام».');
  };
  const sectionsHere = tpl.sections;
  const prev: StoreConfig = { ...cfg, badges: badgesTxt.split(/[،,]/).map((x) => x.trim()).filter(Boolean).slice(0, 4) };
  return (<div className="sd">
    <div className="card"><h3>متجري</h3>
      <p>نشاطك: <b>{acts.map((a) => activityName(a, 'ar')).join('، ') || '—'}</b>. اختار شكل المتجر اللي الزوّار هيشوفوه في الدليل. أي تغيير بيظهر في المعاينة فورًا، وبيتنشر لما تدوس «حفظ».</p>
      {!listed && <div className="msg">متجرك مش ظاهر في الدليل لسه. فعّل «اظهر نشاطي في الدليل العام» وأكّد الموقع من شاشة «ملف النشاط العام».</div>}
      <h4>1) شكل المتجر</h4>
      <div className="cards">{TEMPLATES.map((t) => <button key={t.key} type="button" className={`bigcard${cfg.template === t.key ? ' on' : ''}`} onClick={() => pickTemplate(t.key)} style={{ alignItems: 'flex-start', textAlign: 'start' }}><b>{t.ar}</b><small>{t.hint}</small>{t.key === rec && <em className="ok">مقترح لنشاطك</em>}</button>)}</div>
      <h4>2) اللون</h4>
      <div className="row">{ACCENTS.map((a) => <button key={a.hex} type="button" aria-label={a.ar} title={a.ar} onClick={() => set({ accent: a.hex })} style={{ width: 36, height: 36, borderRadius: 99, background: a.hex, border: cfg.accent === a.hex ? '3px solid var(--ink)' : '2px solid #fff', boxShadow: '0 0 0 1px var(--line)' }} />)}<label>لون مخصص <input type="color" value={cfg.accent} onChange={(e) => set({ accent: e.target.value })} /></label></div>
      <h4>3) الترتيب وزرار الإجراء</h4>
      <div className="row"><button type="button" className={cfg.layout === 'grid' ? 'on' : ''} onClick={() => set({ layout: 'grid' })}>شبكة صور</button><button type="button" className={cfg.layout === 'list' ? 'on' : ''} onClick={() => set({ layout: 'list' })}>قايمة</button><button type="button" className={cfg.layout === 'showroom' ? 'on' : ''} onClick={() => set({ layout: 'showroom' })}>معرض بالأسهم</button>
        <label>الزرار الرئيسي<select value={cfg.cta} onChange={(e) => set({ cta: e.target.value as CtaKind })}>{(Object.keys(CTA_LABEL) as CtaKind[]).map((k) => <option key={k} value={k}>{CTA_LABEL[k]}</option>)}</select></label>
        {(cfg.cta === 'book' || cfg.template === 'booking') && <label>عربون الحجز أونلاين (% من الإجمالي، 0 = بدون دفع أونلاين)<input type="number" min={0} max={100} step={5} inputMode="numeric" value={cfg.deposit_pct} onChange={(e) => set({ deposit_pct: Math.max(0, Math.min(100, Math.round(Number(e.target.value) || 0))) })} /></label>}</div>
      <h4>4) الأقسام اللي تظهر</h4>
      <div className="row">{sectionsHere.map((s: SectionKey) => <label key={s}><input type="checkbox" checked={!!cfg.sections[s]} onChange={(e) => set({ sections: { ...cfg.sections, [s]: e.target.checked } })} /> {SECTION_LABEL[s]}</label>)}</div>
      <h4>5) الكلام</h4>
      <input placeholder="جملة تعريفية تحت الاسم (مثال: أحدث موضة بأسعار الجملة)" maxLength={90} value={cfg.tagline} onChange={(e) => set({ tagline: e.target.value })} />
      <input placeholder="شريط العرض (مثال: خصم 20% لحد آخر الأسبوع)" maxLength={140} value={cfg.announcement} onChange={(e) => set({ announcement: e.target.value, sections: { ...cfg.sections, offer: !!e.target.value } })} />
      <input placeholder="شارات مميزة مفصولة بفاصلة (حد أقصى 4)" value={badgesTxt} onChange={(e) => setBadgesTxt(e.target.value)} />
      {prof.badges.length > 0 && <small>اقتراحات لنشاطك: {prof.badges.join('، ')}</small>}
      <h4>6) الصور</h4>
      <div className="row"><ImagePick tid={tid} folder="brand" label={d.logo_url ? 'غيّر اللوجو' : 'ارفع اللوجو'} max={512} onUrl={(u) => setD({ ...d, logo_url: u })} onError={setMsg} /><ImagePick tid={tid} folder="brand" label={d.cover_url ? 'غيّر صورة الغلاف' : 'ارفع صورة الغلاف'} onUrl={(u) => setD({ ...d, cover_url: u })} onError={setMsg} />
        {cfg.gallery.length < 8 && <ImagePick tid={tid} folder="gallery" label={`ضيف صورة للمعرض (${cfg.gallery.length}/8)`} onUrl={(u) => set({ gallery: [...cfg.gallery, u] })} onError={setMsg} />}</div>
      {cfg.gallery.length > 0 && <div className="sf-gal">{cfg.gallery.map((u) => <span key={u} style={{ position: 'relative' }}><img src={u} alt="" style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: 10 }} /><button type="button" aria-label="حذف الصورة" onClick={() => set({ gallery: cfg.gallery.filter((x) => x !== u) })} style={{ position: 'absolute', top: 4, insetInlineEnd: 4 }}>×</button></span>)}</div>}
      <h4>نشاطك محتاج إيه؟</h4>
      <ul>{prof.tips.map((t) => <li key={t}>{t}</li>)}{prof.needs.expiry && <li>الأصناف بتنتهي صلاحيتها: تتبّع الصلاحية مهم.</li>}{prof.needs.booking && <li>خدمات جاهزة لنشاطك عندك في شاشة «الخدمات» (زرار «ضيفها كلها»). طلبات الحجز من الزوّار بتظهر في «الحجوزات» بحالة «طلب جديد».</li>}{prof.needs.credit && <li>البيع الآجل متاح من الكاشير، وبيتسجّل في «الديون» وبحد ائتمان لكل عميل.</li>}</ul>
      {msg && <div className="msg">{msg}</div>}<button className="pay" disabled={busy} onClick={save}>{busy ? '…' : 'حفظ المتجر'}</button></div>
    <div className="card"><h3>المعاينة</h3><StoreFront d={d} cfg={prev} prods={prods} svcs={svcs} preview /></div>
    <div className="card"><h3>مراجعة المتجر كامل</h3><p>افتح متجرك بنفس الشكل الكامل اللي الزائر هيشوفه (المنتجات والخدمات والأزرار والخريطة) وراجعه قبل ما تنشره.</p><button type="button" className="pay" onClick={() => setFull(true)}>افتح متجري زي الزائر</button></div>
    {full && <div className="review" role="dialog" aria-modal="true"><div className="review-bar"><button type="button" onClick={() => setFull(false)}>رجوع للتعديل</button><small>وضع مراجعة: الحجز والطلب متعطّلين هنا</small></div><div className="review-body"><StoreFront d={{ ...d, id: undefined }} cfg={prev} prods={prods} svcs={svcs} pos={null} /></div></div>}
  </div>);
}

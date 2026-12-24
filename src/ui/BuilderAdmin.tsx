import { useEffect, useState } from 'react';
import { fmt, toMinor } from '../core';
import { db } from './cloud';
import { ImagePick } from './media';
import { useT } from './i18n';
import type { Ctx } from './session';

type Opt = { id: string; name: string; price: number; image_url: string | null; max_qty: number; is_available: boolean };
type Grp = { id: string; name: string; min_pick: number; max_pick: number; opts: Opt[] };
type Bld = { id: string; name: string; base_price: number; is_available: boolean; groups: Grp[] };

const PRESETS: Record<string, { name: string; base: number; groups: { name: string; min: number; max: number; opts: [string, number, number][] }[] }> = {
  burger: { name: 'برجر على ذوقك', base: 60, groups: [
    { name: 'الخبز', min: 1, max: 1, opts: [['بريوش', 0, 1], ['بطاطس', 0, 1], ['سمسم', 0, 1]] },
    { name: 'اللحم', min: 1, max: 3, opts: [['لحم بقري', 40, 3], ['دجاج مقرمش', 30, 2]] },
    { name: 'الجبنة', min: 0, max: 3, opts: [['شيدر', 8, 2], ['أمريكان', 8, 2], ['سويسري', 10, 2]] },
    { name: 'الإضافات', min: 0, max: 8, opts: [['خس', 0, 1], ['طماطم', 0, 1], ['مخلل', 0, 1], ['بصل مقلي', 5, 2], ['أفوكادو', 12, 1], ['بيض', 7, 1]] }] },
  pizza: { name: 'بيتزا على ذوقك', base: 70, groups: [
    { name: 'الحجم', min: 1, max: 1, opts: [['صغير', 0, 1], ['وسط', 25, 1], ['كبير', 50, 1]] },
    { name: 'الجبنة', min: 0, max: 3, opts: [['موتزاريلا', 10, 2], ['رومي', 12, 1]] },
    { name: 'الإضافات', min: 0, max: 10, opts: [['بيبروني', 15, 2], ['مشروم', 8, 1], ['زيتون', 6, 1], ['فلفل', 5, 1], ['بصل', 4, 1], ['ريحان', 3, 1]] }] },
};

/** مصمم «ابنِ طلبك»: المالك يحدد الخطوات (خبز/لحم/جبنة…) والإضافات وأسعارها، والعميل يركّب طلبه والسعر يتحسب في السيرفر */
export default function BuilderAdmin({ ctx }: { ctx: Ctx }) {
  const t = useT(); const tid = ctx.profile.tenant_id!; const [rows, setRows] = useState<Bld[]>([]); const [msg, setMsg] = useState(''); const [nm, setNm] = useState(''); const [bp, setBp] = useState('');
  const load = async () => {
    const [b, g, o] = await Promise.all([db().from('menu_builders').select('*').order('sort').order('name'), db().from('menu_builder_groups').select('*').order('sort').order('name'), db().from('menu_builder_options').select('*').order('sort').order('name')]);
    setRows((b.data || []).map((x: any) => ({ ...x, groups: (g.data || []).filter((y: any) => y.builder_id === x.id).map((y: any) => ({ ...y, opts: (o.data || []).filter((z: any) => z.group_id === y.id) })) })));
  };
  useEffect(() => { load(); }, []);
  const ok = (r: { error: any }) => { if (r.error) setMsg(r.error.message); load(); };
  const addBuilder = async () => { if (!nm.trim()) return; const r = await db().from('menu_builders').insert({ tenant_id: tid, name: nm.trim(), base_price: toMinor(bp || 0) }); setNm(''); setBp(''); ok(r); };
  const preset = async (k: string) => {
    const p = PRESETS[k]; const { data: b, error } = await db().from('menu_builders').insert({ tenant_id: tid, name: p.name, base_price: toMinor(p.base) }).select().single(); if (error) return setMsg(error.message);
    for (const [gi, g] of p.groups.entries()) { const { data: gr, error: e2 } = await db().from('menu_builder_groups').insert({ tenant_id: tid, builder_id: b.id, name: g.name, min_pick: g.min, max_pick: g.max, sort: gi }).select().single(); if (e2) return setMsg(e2.message);
      const { error: e3 } = await db().from('menu_builder_options').insert(g.opts.map(([name, price, max], i) => ({ tenant_id: tid, group_id: gr.id, name, price: toMinor(price), max_qty: max, sort: i }))); if (e3) return setMsg(e3.message); }
    setMsg(t('اتضاف القالب. عدّل الأسعار والأسماء زي ما تحب.')); load();
  };
  return (<div className="card"><h4>{t('ابنِ طلبك (برجر، بيتزا، ساندويتش…)')}</h4><small>{t('العميل بيركّب طلبه خطوة خطوة والسعر بيتحسب لحظياً. حدد الخطوات والإضافات وأسعارها.')}</small>
    {msg && <div className="msg" onClick={() => setMsg('')}>{msg}</div>}
    <div className="row"><button onClick={() => preset('burger')}>+ {t('قالب برجر')}</button><button onClick={() => preset('pizza')}>+ {t('قالب بيتزا')}</button></div>
    <div className="row"><input placeholder={t('اسم الصنف المركّب')} value={nm} onChange={(e) => setNm(e.target.value)} /><input dir="ltr" inputMode="decimal" style={{ width: 90 }} placeholder={t('السعر الأساسي')} value={bp} onChange={(e) => setBp(e.target.value)} /><button onClick={addBuilder}>{t('إضافة')}</button></div>
    {rows.map((b) => <Builder key={b.id} b={b} tid={tid} cur={ctx.currency} reload={load} say={setMsg} />)}</div>);
}

function Builder({ b, tid, cur, reload, say }: { b: Bld; tid: string; cur: string; reload: () => void; say: (m: string) => void }) {
  const t = useT(); const [gn, setGn] = useState(''); const [open, setOpen] = useState(false);
  const run = async (p: PromiseLike<{ error: any }>) => { const r = await p; if (r.error) say(r.error.message); reload(); };
  return (<div className="card"><div className="row"><b>{b.name}</b><small>{fmt(b.base_price, cur)}</small><span style={{ flex: 1 }} />
    <label><input type="checkbox" checked={b.is_available} onChange={(e) => run(db().from('menu_builders').update({ is_available: e.target.checked }).eq('id', b.id) as any)} /> {t('متاح')}</label>
    <button onClick={() => setOpen(!open)}>{open ? t('إخفاء') : t('تعديل')}</button>
    <button onClick={() => window.confirm(t('حذف؟')) && run(db().from('menu_builders').delete().eq('id', b.id) as any)}>×</button></div>
    {open && <>{b.groups.map((g) => <Group key={g.id} g={g} tid={tid} cur={cur} run={run} say={say} />)}
      <div className="row"><input placeholder={t('اسم خطوة جديدة (مثال: الصوصات)')} value={gn} onChange={(e) => setGn(e.target.value)} /><button onClick={() => { if (gn.trim()) { run(db().from('menu_builder_groups').insert({ tenant_id: tid, builder_id: b.id, name: gn.trim(), min_pick: 0, max_pick: 3, sort: b.groups.length }) as any); setGn(''); } }}>{t('إضافة خطوة')}</button></div></>}</div>);
}

function Group({ g, tid, cur, run, say }: { g: Grp; tid: string; cur: string; run: (p: PromiseLike<{ error: any }>) => void; say: (m: string) => void }) {
  const t = useT(); const [n, setN] = useState(''); const [p, setP] = useState(''); const [img, setImg] = useState('');
  return (<div style={{ borderInlineStart: '3px solid #cfe', paddingInlineStart: 8, margin: '6px 0' }}>
    <div className="row"><b>{g.name}</b><label>{t('أقل')} <input style={{ width: 46 }} inputMode="numeric" defaultValue={g.min_pick} onBlur={(e) => run(db().from('menu_builder_groups').update({ min_pick: Math.max(0, Number(e.target.value) || 0) }).eq('id', g.id) as any)} /></label>
      <label>{t('أكتر')} <input style={{ width: 46 }} inputMode="numeric" defaultValue={g.max_pick} onBlur={(e) => run(db().from('menu_builder_groups').update({ max_pick: Math.max(1, Number(e.target.value) || 1) }).eq('id', g.id) as any)} /></label>
      <button onClick={() => window.confirm(t('حذف؟')) && run(db().from('menu_builder_groups').delete().eq('id', g.id) as any)}>×</button></div>
    {g.opts.map((o) => <div key={o.id} className="row">{o.image_url && <img src={o.image_url} alt="" width={28} height={28} style={{ borderRadius: 6, objectFit: 'cover' }} />}<span>{o.name}</span><small>+{fmt(o.price, cur)} · {t('حتى')} {o.max_qty}</small>
      <label><input type="checkbox" checked={o.is_available} onChange={(e) => run(db().from('menu_builder_options').update({ is_available: e.target.checked }).eq('id', o.id) as any)} /> {t('متاح')}</label><button onClick={() => run(db().from('menu_builder_options').delete().eq('id', o.id) as any)}>×</button></div>)}
    <div className="row"><input placeholder={t('إضافة (مثال: أفوكادو)')} value={n} onChange={(e) => setN(e.target.value)} /><input dir="ltr" inputMode="decimal" style={{ width: 70 }} placeholder={t('السعر')} value={p} onChange={(e) => setP(e.target.value)} />
      <ImagePick tid={tid} folder="builder" max={600} label={img ? '✓ ' + t('صورة') : t('صورة')} onUrl={setImg} onError={say} />
      <button onClick={() => { if (n.trim()) { run(db().from('menu_builder_options').insert({ tenant_id: tid, group_id: g.id, name: n.trim(), price: toMinor(p || 0), image_url: img || null, sort: g.opts.length }) as any); setN(''); setP(''); setImg(''); } }}>{t('إضافة')}</button></div></div>);
}

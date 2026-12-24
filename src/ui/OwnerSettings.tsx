import { useEffect, useMemo, useState } from 'react';
import { fmt } from '../core';
import { db } from './cloud';
import type { Ctx } from './session';
import Team from './Team';
import ModulePicker from './ModulePicker';
import { OPTIONAL_MODULES } from '../core';
import { useT } from './i18n';
type Sec = 'prices' | 'salaries' | 'discounts' | 'team' | 'branches' | 'modules';
const num = (v: string) => { const n = Number(String(v).replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace('٫', '.')); return Number.isFinite(n) ? n : NaN; };
/** صفحة إعدادات النشاط للحساب الرئيسي: نسب الأسعار والرواتب، تخفيضات المنيو، الموظفين والصلاحيات، توزيع الموظفين على الفروع */
export default function OwnerSettings({ ctx }: { ctx: Ctx }) {
  const tt = useT();
  const rest = ctx.businessType === 'restaurant'; const multi = ctx.branches.length > 1;
  const [sec, setSec] = useState<Sec>('prices'); const [msg, setMsg] = useState('');
  const tabs: [Sec, string][] = [['prices', 'الأسعار'], ['salaries', 'الرواتب'], ...(rest ? [['discounts', 'التخفيضات'] as [Sec, string]] : []), ['modules', 'المديولات'], ['team', 'الموظفين والصلاحيات'], ...(multi ? [['branches', 'توزيع الموظفين على الفروع'] as [Sec, string]] : [])];
  return (<div className="pos"><h3>إعدادات النشاط</h3><div className="row">{tabs.map(([k, n]) => <button key={k} className={sec === k ? 'on' : ''} onClick={() => { setSec(k); setMsg(''); }}>{tt(n)}</button>)}</div>{msg && <div className="msg" onClick={() => setMsg('')}>{msg}</div>}
    {sec === 'modules' && <ModulesCard ctx={ctx} say={setMsg} />}{sec === 'prices' && <Prices ctx={ctx} rest={rest} say={setMsg} />}{sec === 'salaries' && <Salaries ctx={ctx} say={setMsg} />}{sec === 'discounts' && <Discounts ctx={ctx} say={setMsg} />}
    {sec === 'team' && <Team tenantId={ctx.profile.tenant_id!} biz={ctx.businessType} engines={ctx.engines} hasBranches={multi} branches={ctx.branches} isSuper={false} />}{sec === 'branches' && <BranchSplit ctx={ctx} say={setMsg} />}</div>);
}
function Picker<T extends { id: string; name: string }>({ rows, sel, setSel, extra }: { rows: T[]; sel: Set<string>; setSel: (s: Set<string>) => void; extra?: (r: T) => string }) {
  const [q, setQ] = useState(''); const f = useMemo(() => rows.filter((r) => !q || r.name.toLowerCase().includes(q.toLowerCase())).slice(0, 100), [rows, q]);
  const toggle = (id: string) => { const n = new Set(sel); n.has(id) ? n.delete(id) : n.add(id); setSel(n); };
  return (<div><div className="row"><input placeholder="بحث بالاسم" value={q} onChange={(e) => setQ(e.target.value)} /><button onClick={() => { const n = new Set(sel); f.forEach((r) => n.add(r.id)); setSel(n); }}>تحديد الظاهر</button><button onClick={() => setSel(new Set())}>مسح التحديد</button><b>المحدد: {sel.size}</b></div>
    <div style={{ maxHeight: 260, overflow: 'auto' }}>{f.map((r) => <label key={r.id} className="row"><input type="checkbox" checked={sel.has(r.id)} onChange={() => toggle(r.id)} /> {r.name} {extra && <small>{extra(r)}</small>}</label>)}{rows.length > 100 && !q && <small>معروض أول 100، استخدم البحث.</small>}</div></div>);
}
function Prices({ ctx, rest, say }: { ctx: Ctx; rest: boolean; say: (m: string) => void }) {
  const [target, setTarget] = useState<'products' | 'menu'>(rest && ctx.businessType === 'restaurant' ? 'menu' : 'products'); const [rows, setRows] = useState<any[]>([]); const [scope, setScope] = useState<'all' | 'cat' | 'pick'>('all'); const [cat, setCat] = useState(''); const [sel, setSel] = useState<Set<string>>(new Set()); const [pct, setPct] = useState(''); const [rd, setRd] = useState(1); const [ok, setOk] = useState(false); const [busy, setBusy] = useState(false);
  useEffect(() => { (async () => { const t = target === 'menu' ? 'menu_items' : 'products'; const { data } = await db().from(t).select(target === 'menu' ? 'id,name,price,category_id' : 'id,name,price,category').order('name').limit(5000); setRows((data || []).map((r: any) => ({ ...r, cat: target === 'menu' ? r.category_id : r.category }))); })(); }, [target]);
  const cats = useMemo(() => [...new Set(rows.map((r) => r.cat).filter(Boolean))] as string[], [rows]);
  const ids = scope === 'all' ? null : scope === 'cat' ? rows.filter((r) => r.cat === cat).map((r) => r.id) : [...sel];
  const count = ids ? ids.length : rows.length; const p = num(pct); const valid = Number.isFinite(p) && p !== 0 && p >= -90 && p <= 500 && count > 0 && (scope !== 'cat' || !!cat);
  const sample = rows[0] ? Math.max(1, Math.round(rows[0].price * (1 + p / 100) / rd) * rd) : 0;
  const apply = async () => { setBusy(true); const { data, error } = await db().rpc('nv_price_adjust', { p_percent: p, p_ids: ids, p_round: rd, p_target: target }); setBusy(false); setOk(false); if (error) return say(error.message); say(`اتعدّل سعر ${data} ${target === 'menu' ? 'وجبة' : 'صنف'} بنسبة ${p}%`); setPct(''); };
  return (<div className="card"><h4>زيادة / تخفيض الأسعار بنسبة مئوية</h4>
    {rest && <div className="row"><button className={target === 'products' ? 'on' : ''} onClick={() => setTarget('products')}>الأصناف</button><button className={target === 'menu' ? 'on' : ''} onClick={() => setTarget('menu')}>وجبات المنيو</button></div>}
    <div className="row"><button className={scope === 'all' ? 'on' : ''} onClick={() => setScope('all')}>كل الأصناف ({rows.length})</button><button className={scope === 'cat' ? 'on' : ''} onClick={() => setScope('cat')}>قسم معيّن</button><button className={scope === 'pick' ? 'on' : ''} onClick={() => setScope('pick')}>أصناف أختارها</button></div>
    {scope === 'cat' && <select value={cat} onChange={(e) => setCat(e.target.value)}><option value="">— القسم —</option>{cats.map((c) => <option key={c} value={c}>{c}</option>)}</select>}
    {scope === 'pick' && <Picker rows={rows} sel={sel} setSel={setSel} extra={(r) => fmt(r.price, ctx.currency)} />}
    <div className="row"><label>النسبة % (سالب = تخفيض) <input dir="ltr" inputMode="decimal" style={{ width: 90 }} value={pct} onChange={(e) => setPct(e.target.value)} placeholder="10" /></label>
      <label>تقريب السعر <select value={rd} onChange={(e) => setRd(Number(e.target.value))}><option value={1}>بدون (لأقرب قرش)</option><option value={50}>لأقرب 50 قرش</option><option value={100}>لأقرب جنيه</option></select></label></div>
    {valid && <small>هيتعدّل {count} {target === 'menu' ? 'وجبة' : 'صنف'}. مثال: {rows[0]?.name}: {fmt(rows[0]?.price || 0, ctx.currency)} ← {fmt(sample, ctx.currency)}</small>}
    {!ok ? <button className="pay" disabled={!valid} onClick={() => setOk(true)}>تطبيق</button> : <div className="row"><b>تأكيد تعديل {count} سعر بنسبة {p}%؟</b><button className="pay" disabled={busy} onClick={apply}>أيوه، طبّق</button><button onClick={() => setOk(false)}>إلغاء</button></div>}</div>);
}
function Salaries({ ctx, say }: { ctx: Ctx; say: (m: string) => void }) {
  const [rows, setRows] = useState<any[]>([]); const [all, setAll] = useState(true); const [sel, setSel] = useState<Set<string>>(new Set()); const [pct, setPct] = useState(''); const [ok, setOk] = useState(false);
  useEffect(() => { db().from('employees').select('id,name,salary').eq('is_active', true).order('name').limit(3000).then(({ data }) => setRows(data || [])); }, []);
  const p = num(pct); const count = all ? rows.length : sel.size; const valid = Number.isFinite(p) && p !== 0 && p >= -90 && p <= 300 && count > 0;
  const apply = async () => { const { data, error } = await db().rpc('nv_salary_adjust', { p_percent: p, p_ids: all ? null : [...sel] }); setOk(false); if (error) return say(error.message); say(`اتعدّل مرتب ${data} موظف بنسبة ${p}%`); setPct(''); db().from('employees').select('id,name,salary').eq('is_active', true).order('name').limit(3000).then(({ data: d }) => setRows(d || [])); };
  return (<div className="card"><h4>رفع المرتبات بنسبة مئوية</h4><div className="row"><button className={all ? 'on' : ''} onClick={() => setAll(true)}>كل الموظفين ({rows.length})</button><button className={!all ? 'on' : ''} onClick={() => setAll(false)}>موظفين أختارهم</button></div>
    {!all && <Picker rows={rows} sel={sel} setSel={setSel} extra={(r) => fmt(r.salary, ctx.currency)} />}
    <div className="row"><label>النسبة % <input dir="ltr" inputMode="decimal" style={{ width: 90 }} value={pct} onChange={(e) => setPct(e.target.value)} placeholder="10" /></label></div>
    {!ok ? <button className="pay" disabled={!valid} onClick={() => setOk(true)}>تطبيق</button> : <div className="row"><b>تأكيد تعديل مرتب {count} موظف بنسبة {p}%؟</b><button className="pay" onClick={apply}>أيوه، طبّق</button><button onClick={() => setOk(false)}>إلغاء</button></div>}</div>);
}
function Discounts({ ctx, say }: { ctx: Ctx; say: (m: string) => void }) {
  const [rows, setRows] = useState<any[]>([]); const [sel, setSel] = useState<Set<string>>(new Set()); const [pct, setPct] = useState('');
  const load = () => db().from('menu_items').select('id,name,price,discount_pct').order('name').limit(2000).then(({ data }) => setRows(data || [])); useEffect(() => { load(); }, []);
  const p = num(pct); const valid = Number.isFinite(p) && p >= 0 && p <= 90 && sel.size > 0;
  const apply = async () => { const { data, error } = await db().rpc('nv_set_discount', { p_ids: [...sel], p_pct: Math.round(p) }); if (error) return say(error.message); say(p === 0 ? `اتشال التخفيض من ${data} وجبة` : `اتحط تخفيض ${p}% على ${data} وجبة. بيظهر للزباين كلمة «تخفيض» والنسبة.`); setSel(new Set()); setPct(''); load(); };
  return (<div className="card"><h4>تخفيضات الوجبات</h4><small>اختار الوجبات وحط نسبة التخفيض. اكتب 0 لإلغاء التخفيض. بيظهر للزبون (في المطعم أو التوصيل) بجانب السعر.</small>
    <Picker rows={rows} sel={sel} setSel={setSel} extra={(r) => `${fmt(r.price, ctx.currency)}${r.discount_pct ? ` — تخفيض ${r.discount_pct}%` : ''}`} />
    <div className="row"><label>نسبة التخفيض % <input dir="ltr" inputMode="numeric" style={{ width: 80 }} value={pct} onChange={(e) => setPct(e.target.value)} placeholder="20" /></label><button className="pay" disabled={!valid} onClick={apply}>تطبيق على المحدد</button></div></div>);
}
function BranchSplit({ ctx, say }: { ctx: Ctx; say: (m: string) => void }) {
  const [rows, setRows] = useState<any[]>([]); const [q, setQ] = useState('');
  const load = () => db().from('employees').select('id,name,branch_id').eq('is_active', true).order('name').limit(2000).then(({ data }) => setRows(data || [])); useEffect(() => { load(); }, []);
  const move = async (id: string, b: string) => { const { error } = await db().from('employees').update({ branch_id: b || null }).eq('id', id); if (error) return say(error.message); load(); };
  const moveAll = async (b: string) => { const ids = rows.filter((r) => !q || r.name.includes(q)).map((r) => r.id); if (!ids.length) return; const { error } = await db().from('employees').update({ branch_id: b }).in('id', ids); if (error) return say(error.message); say(`اتنقل ${ids.length} موظف`); load(); };
  return (<div className="card"><h4>توزيع الموظفين على الفروع</h4><div className="row"><input placeholder="بحث بالاسم" value={q} onChange={(e) => setQ(e.target.value)} /><select defaultValue="" onChange={(e) => e.target.value && moveAll(e.target.value)}><option value="">نقل كل الظاهرين إلى فرع…</option>{ctx.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></div>
    <table><thead><tr><th>الموظف</th><th>الفرع</th></tr></thead><tbody>{rows.filter((r) => !q || r.name.includes(q)).slice(0, 200).map((r) => <tr key={r.id}><td>{r.name}</td><td><select value={r.branch_id || ''} onChange={(e) => move(r.id, e.target.value)}><option value="">— بدون —</option>{ctx.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></td></tr>)}</tbody></table></div>);
}

function ModulesCard({ ctx, say }: { ctx: Ctx; say: (m: string) => void }) {
  const t = useT(); const [sel, setSel] = useState<string[]>(ctx.modules ?? OPTIONAL_MODULES.map((m) => m.key)); const [busy, setBusy] = useState(false);
  const save = async () => { setBusy(true); const { error } = await db().rpc('nv_set_modules', { p_modules: sel }); setBusy(false); if (error) return say(error.message); say(t('اتحفظت المديولات. هيتحدّث التطبيق.')); setTimeout(() => window.location.reload(), 900); };
  return (<div className="card"><h4>{t('إيه اللي نظامك محتاجه؟')}</h4><small>{t('شغّل أو أوقف أي مديول. البيانات مش بتتمسح، بس الشاشات بتختفي أو تظهر.')}</small><ModulePicker value={sel} onChange={setSel} /><button className="pay" disabled={busy} onClick={save}>{t('حفظ')}</button></div>);
}

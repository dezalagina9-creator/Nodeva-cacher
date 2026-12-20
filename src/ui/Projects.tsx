import { useEffect, useState } from 'react';
import { fmt, toMinor, entryAmount, projectSummary, type EntryKind } from '../core';
import { db } from './cloud';
import type { Ctx } from './session';
const KINDS: [EntryKind, string][] = [['material', 'مواد'], ['labor', 'عمالة'], ['other', 'مصروفات أخرى'], ['income', 'دفعة من العميل']];
const ST: Record<string, string> = { active: 'شغّال', paused: 'موقوف', done: 'خلص' };
/** المقاولات: مشاريع بميزانية، تكاليف (مواد/عمالة/أخرى) ودفعات العميل، وربح المشروع */
export default function Projects({ ctx }: { ctx: Ctx }) {
  const [list, setList] = useState<any[]>([]); const [sel, setSel] = useState<any | null>(null); const [entries, setEntries] = useState<any[]>([]); const [msg, setMsg] = useState('');
  const [n, setN] = useState(''); const [cl, setCl] = useState(''); const [bd, setBd] = useState('');
  const [k, setK] = useState<EntryKind>('material'); const [d, setD] = useState(''); const [q, setQ] = useState('1'); const [u, setU] = useState(''); const [dt, setDt] = useState(new Date().toISOString().slice(0, 10));
  const canWrite = ['cfo', 'branch_manager'].includes(ctx.profile.role); const canEntry = canWrite || ctx.profile.role === 'accountant';
  const load = async () => setList((await db().from('projects').select('*').order('created_at', { ascending: false })).data || []);
  const loadE = async (p: any) => { setSel(p); setEntries((await db().from('project_entries').select('*').eq('project_id', p.id).order('entry_date', { ascending: false })).data || []); };
  useEffect(() => { load(); }, []);
  const ok = (e: any) => setMsg(e ? e.message : '');
  const sm = sel ? projectSummary(sel.budget, entries) : null; const cur = ctx.currency;
  return (<div className="pos">{msg && <div className="msg">{msg}</div>}
    {canWrite && <div className="card"><h3>مشروع جديد</h3><div className="row"><input placeholder="اسم المشروع" value={n} onChange={(e) => setN(e.target.value)} /><input placeholder="العميل" value={cl} onChange={(e) => setCl(e.target.value)} /><input inputMode="decimal" style={{ width: 120 }} placeholder="الميزانية" value={bd} onChange={(e) => setBd(e.target.value)} />
      <button className="pay" disabled={!n.trim()} onClick={async () => { const { error } = await db().from('projects').insert({ tenant_id: ctx.profile.tenant_id, name: n.trim(), client: cl.trim() || null, budget: toMinor(bd || 0) }); ok(error); setN(''); setCl(''); setBd(''); load(); }}>إضافة</button></div></div>}
    <div className="grid">{list.map((p) => <button key={p.id} className={'tile' + (sel?.id === p.id ? ' fresh' : '')} style={{ textAlign: 'start' }} onClick={() => loadE(p)}><b>{p.name}</b><small>{p.client || '—'}</small><span className="chip">{ST[p.status]}</span><span>الميزانية: {fmt(p.budget, cur)}</span></button>)}</div>
    {!list.length && <div className="card">مفيش مشاريع لسه.</div>}
    {sel && sm && <div className="card"><div className="row"><h3>{sel.name}</h3>{canWrite && <select value={sel.status} onChange={async (e) => { const { error } = await db().from('projects').update({ status: e.target.value }).eq('id', sel.id); ok(error); const p2 = { ...sel, status: e.target.value }; setSel(p2); load(); }}>{Object.entries(ST).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>}</div>
      <div className="grid"><div className="tile">التكاليف<b>{fmt(sm.cost, cur)}</b><small>مواد {fmt(sm.material, cur)} · عمالة {fmt(sm.labor, cur)} · أخرى {fmt(sm.other, cur)}</small></div><div className="tile">دفعات العميل<b>{fmt(sm.income, cur)}</b></div><div className="tile">الربح<b style={{ color: sm.profit < 0 ? 'var(--bad)' : 'var(--ok)' }}>{fmt(sm.profit, cur)}</b></div><div className="tile">المتبقي من الميزانية<b style={{ color: sm.overBudget ? 'var(--bad)' : undefined }}>{fmt(sm.budgetLeft, cur)}</b><small>اتصرف {sm.usedPct}%</small></div></div>
      {canEntry && <div className="row"><select value={k} onChange={(e) => setK(e.target.value as EntryKind)}>{KINDS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select><input placeholder="البيان (مثال: أسمنت)" value={d} onChange={(e) => setD(e.target.value)} /><input inputMode="decimal" style={{ width: 70 }} placeholder="الكمية" value={q} onChange={(e) => setQ(e.target.value)} /><input inputMode="decimal" style={{ width: 100 }} placeholder="سعر الوحدة" value={u} onChange={(e) => setU(e.target.value)} /><input type="date" value={dt} onChange={(e) => setDt(e.target.value)} />
        <button className="pay" disabled={!d.trim() || !(Number(q) > 0) || u === ''} onClick={async () => { const up = toMinor(u); const { error } = await db().from('project_entries').insert({ tenant_id: ctx.profile.tenant_id, project_id: sel.id, kind: k, description: d.trim(), qty: Number(q), unit_price: up, amount: entryAmount(Number(q), up), entry_date: dt }); ok(error); setD(''); setU(''); setQ('1'); loadE(sel); }}>تسجيل</button></div>}
      <table><thead><tr><th>التاريخ</th><th>النوع</th><th>البيان</th><th>الكمية</th><th>الإجمالي</th><th /></tr></thead><tbody>{entries.map((e) => <tr key={e.id}><td>{e.entry_date}</td><td>{KINDS.find((x) => x[0] === e.kind)?.[1]}</td><td>{e.description}</td><td>{e.qty}</td><td>{fmt(e.amount, cur)}</td><td>{canEntry && <button className="danger" onClick={async () => { if (window.confirm('حذف البند؟')) { await db().from('project_entries').delete().eq('id', e.id); loadE(sel); } }}>حذف</button>}</td></tr>)}</tbody></table></div>}</div>);
}

import { useEffect, useState, type ReactNode } from 'react';
import { MODULES } from '../core';
import { useT } from './i18n';

const P: Record<string, string> = {
  cart: 'M6 6h15l-1.5 9h-12z M6 6L5 3H2 M9 21a1 1 0 100-2 1 1 0 000 2 M18 21a1 1 0 100-2 1 1 0 000 2',
  box: 'M21 8l-9-5-9 5v8l9 5 9-5z M3 8l9 5 9-5 M12 13v8',
  chart: 'M4 20V10 M10 20V4 M16 20v-7 M22 20H2',
  users: 'M17 21v-2a4 4 0 00-4-4H7a4 4 0 00-4 4v2 M10 11a4 4 0 100-8 4 4 0 000 8 M21 21v-2a4 4 0 00-3-3.9 M16 3.1a4 4 0 010 7.8',
  fork: 'M7 3v8 M4 3v5a3 3 0 006 0V3 M7 11v10 M17 3c-2 2-3 5-3 8h3v10',
  gear: 'M12 15a3 3 0 100-6 3 3 0 000 6 M12 2v3 M12 19v3 M2 12h3 M19 12h3 M5 5l2 2 M17 17l2 2 M19 5l-2 2 M7 17l-2 2',
  menu: 'M3 6h18 M3 12h18 M3 18h18',
  user: 'M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2 M12 11a4 4 0 100-8 4 4 0 000 8',
  store: 'M3 9l1.5-5h15L21 9 M3 9h18v2a3 3 0 01-6 0 3 3 0 01-6 0 3 3 0 01-6 0z M5 13v8h14v-8',
  building: 'M4 21V3h10v18 M14 9h6v12 M8 7h2 M8 11h2 M8 15h2',
  coin: 'M12 21a9 9 0 100-18 9 9 0 000 18z M12 7v10 M9.5 10c0-1 1-1.5 2.5-1.5s2.5.6 2.5 1.6S13 12 12 12.2s-2.5 1-2.5 2.2 1 1.6 2.5 1.6 2.5-.5 2.5-1.5',
  calendar: 'M4 5h16v16H4z M4 10h16 M8 3v4 M16 3v4',
  dash: 'M3 3h8v8H3z M13 3h8v5h-8z M13 10h8v11h-8z M3 13h8v8H3z',
  out: 'M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4 M16 17l5-5-5-5 M21 12H9',
  globe: 'M12 21a9 9 0 100-18 9 9 0 000 18z M3 12h18 M12 3c3 3 3 15 0 18 M12 3c-3 3-3 15 0 18',
};
export const Ico = ({ k, size = 22 }: { k: string; size?: number }) => (<svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[k] || P.store} /></svg>);
const MOD_ICON: Record<string, string> = { sales: 'cart', inventory: 'box', purchasing: 'store', reports: 'chart', hr: 'users', restaurant: 'fork', contracting: 'building', finance: 'coin', services: 'calendar', settings: 'gear' };
const SCREEN_ICON: Record<string, string> = { pos: 'cart', dashboard: 'dash', rep_sales: 'chart', stock: 'box', account: 'user', public_profile: 'globe', store_designer: 'store', owner_settings: 'gear', debts: 'coin' };
const icoFor = (screen: string, mod?: string) => SCREEN_ICON[screen] || MOD_ICON[mod || ''] || 'store';
const SLOTS: { right: string[][]; left: string[][] } = { right: [['pos', 'rs_orders', 'svc_bookings', 'ct_projects'], ['stock', 'products', 'invoices', 'rs_menu', 'svc_services']], left: [['dashboard', 'rep_sales', 'debts'], []] };

interface Props { name: string; sub?: string; tabs: [string, string][]; tab: string; setTab: (k: string) => void; extra: ReactNode }
/** الهيكل الجديد: شريط سفلي (المستخدم في النص زي الآيفون) + قائمة جانبية مرتبة بالمديولات */
export default function AppShell({ name, sub, tabs, tab, setTab, extra }: Props) {
  const t = useT(); const [open, setOpen] = useState(false);
  useEffect(() => { document.body.classList.add('has-nav'); return () => document.body.classList.remove('has-nav'); }, []);
  useEffect(() => { setOpen(false); }, [tab]);
  const keys = tabs.map((x) => x[0]); const title = (k: string) => t(tabs.find((x) => x[0] === k)?.[1] || k);
  const pick = (c: string[]) => c.find((k) => keys.includes(k));
  const used = new Set<string>();
  const slot = (c: string[]) => { const k = pick(c.filter((x) => !used.has(x))); if (k) used.add(k); return k; };
  const r1 = slot(SLOTS.right[0]), r2 = slot(SLOTS.right[1]), l1 = slot(SLOTS.left[0]);
  const bar = [r1, r2].filter(Boolean) as string[]; const barL = [l1].filter(Boolean) as string[];
  const groups = [...MODULES.map((m) => ({ key: m.key, name: m.name, items: m.screens.filter((s) => keys.includes(s.key)).map((s) => s.key) })).filter((g) => g.items.length), ...(keys.includes('account') ? [{ key: 'me', name: 'حسابي', items: ['account'] }] : [])];
  const known = new Set(groups.flatMap((g) => g.items)); const rest = keys.filter((k) => !known.has(k)); if (rest.length) groups.push({ key: 'settings', name: 'أخرى', items: rest });
  const item = (k: string) => (<button key={k} type="button" className={'nav-i' + (tab === k ? ' on' : '')} onClick={() => setTab(k)} aria-label={title(k)}><Ico k={icoFor(k, groups.find((g) => g.items.includes(k))?.key)} /><span>{title(k)}</span></button>);
  return (<>
    <nav className="bnav" aria-label={t('التنقل')}>
      {bar.map(item)}
      <button type="button" className={'nav-c' + (tab === 'account' ? ' on' : '')} onClick={() => setTab('account')} aria-label={t('حسابي')}><span className="av">{(name || '؟').trim().slice(0, 1).toUpperCase()}</span><span>{t('أنا')}</span></button>
      {barL.map(item)}
      <button type="button" className={'nav-i' + (open ? ' on' : '')} onClick={() => setOpen(true)} aria-label={t('القائمة')}><Ico k="menu" /><span>{t('القائمة')}</span></button>
    </nav>
    {open && <div className="drw-bg" onClick={() => setOpen(false)} />}
    <aside className={'drw' + (open ? ' open' : '')} aria-hidden={!open}>
      <div className="drw-h"><span className="av lg">{(name || '؟').trim().slice(0, 1).toUpperCase()}</span><div><b>{name}</b>{sub && <small>{sub}</small>}</div><button type="button" className="drw-x" onClick={() => setOpen(false)} aria-label={t('إغلاق')}>×</button></div>
      <div className="drw-b">{groups.map((g) => (<section key={g.key}><h5>{t(g.name)}</h5>{g.items.map((k) => (<button key={k} type="button" className={'drw-i' + (tab === k ? ' on' : '')} onClick={() => setTab(k)}><Ico k={icoFor(k, g.key)} size={20} /><span>{title(k)}</span></button>))}</section>))}</div>
      <div className="drw-f">{extra}</div>
    </aside></>);
}

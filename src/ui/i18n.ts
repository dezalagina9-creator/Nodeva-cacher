import { useSyncExternalStore } from 'react';
import { EN_MORE } from './i18n.en';
import { EN_NEW } from './i18n.en2';
export type Lang = 'ar' | 'en';
const K = 'nodeva-lang';
let lang: Lang = (() => { try { const v = localStorage.getItem(K); if (v === 'ar' || v === 'en') return v; } catch { /* ignore */ } return 'ar'; })();
const subs = new Set<() => void>();
const apply = () => { document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'; };
apply();
export const getLang = (): Lang => lang;
export const setLang = (l: Lang) => { lang = l; try { localStorage.setItem(K, l); } catch { /* ignore */ } apply(); subs.forEach((f) => f()); };
export const useLang = (): Lang => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => lang);
/** القاموس: المفتاح هو النص العربي، والقيمة هي الإنجليزي. النص اللي مالوش ترجمة بيظهر زي ما هو. */
const EN: Record<string, string> = {
  'نوديفا ون': 'Nodeva One', 'نظام واحد للمحلات والمولات والمطاعم': 'One system for shops, malls and restaurants',
  'دخول': 'Sign in', 'خروج': 'Sign out', 'كلمة السر': 'Password', 'اسم المستخدم (مثال: ahmed@mall1)': 'Username (e.g. ahmed@mall1)',
  'الرقم السري للجهاز (أوفلاين)': 'Device PIN (offline)', 'جاري التحميل…': 'Loading…', 'حفظ': 'Save', 'رقم سري للجهاز': 'Device PIN',
  'اسم المستخدم أو كلمة السر غلط': 'Wrong username or password', 'تغيير إعدادات الاتصال': 'Change connection settings',
  'الشركات والمستخدمين': 'Companies & users', 'التقارير': 'Reports', 'دورك مفيش له شاشات.': 'Your role has no screens.',
  'المبيعات': 'Sales', 'المخازن': 'Inventory', 'الموظفين والحضور': 'HR & attendance', 'الإعدادات': 'Settings', 'المطعم': 'Restaurant',
  'الكاشير': 'Cashier', 'فواتير الوردية': 'Shift invoices', 'أرصدة المخزون': 'Stock balances', 'الجرد والهالك': 'Stocktake & damage', 'طباعة الباركود': 'Barcode printing', 'الأصناف': 'Products',
  'تقرير المبيعات': 'Sales report', 'تقرير المرتجعات': 'Returns report', 'تقرير الهالك': 'Damage report', 'تقرير المخزون': 'Stock report', 'تقرير الورديات': 'Shifts report',
  'الموظفين': 'Employees', 'أجهزة البصمة': 'Fingerprint devices', 'سجل الحضور والانصراف': 'Attendance log', 'الرواتب': 'Payroll', 'الأجهزة والطابعات': 'Devices & printers',
  'الطلبات والمطبخ': 'Orders & kitchen', 'المنيو': 'Menu', 'الطاولات و QR': 'Tables & QR', 'التوصيل والخريطة': 'Delivery & map', 'شاشة الطيار': 'Driver',
  'دخول كزائر (للعملاء)': 'Guest entry (customers)', 'اللغة': 'Language', 'جديد': 'New', 'بيتحضّر': 'Preparing', 'جاهز': 'Ready', 'في الطريق': 'On the way', 'اتسلّم': 'Delivered', 'ملغي': 'Cancelled',
  'صالة': 'Dine-in', 'توصيل': 'Delivery', 'استلام': 'Pickup', 'طاولة': 'Table',
};
Object.keys(EN_MORE).forEach((k) => { if (!(k in EN)) EN[k] = EN_MORE[k]; });
Object.keys(EN_NEW).forEach((k) => { if (!(k in EN)) EN[k] = EN_NEW[k]; });
export const tr = (ar: string, l: Lang = lang): string => (l === 'en' ? EN[ar] ?? ar : ar);
const AR = /[\u0600-\u06FF]/; const NOPART = new Set(['من', 'إلى', 'لا', 'لأ', 'نعم', 'اه', 'ايوه', 'أنا', 'الكل', 'عربي', 'خلص', 'فتح', 'متاح', 'مظبوط']);
let partRe: RegExp | null = null;
const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const part = () => partRe || (partRe = new RegExp('(?<![\\u0600-\\u06FF])(' + Object.keys(EN).filter((k) => AR.test(k) && !NOPART.has(k) && (k.length >= 4 || k === 'يوم')).sort((a, b) => b.length - a.length).map(esc).join('|') + ')(?![\\u0600-\\u06FF])', 'g'));
/** أنماط للنصوص اللي فيها أرقام/قيم متغيّرة */
const PATTERNS: [RegExp, (...m: string[]) => string][] = [
  [/باقي (\d+) يوم/g, (_m, n) => `${n} day(s) left`], [/(\d+) شهر/g, (_m, n) => `${n} month(s)`], [/طاولة (\S+)/g, (_m, n) => `Table ${n}`],
  [/ينتهي: /g, () => 'Ends: '], [/~(\d+) د/g, (_m, n) => `~${n} min`], [/(\d+) دقيقة/g, (_m, n) => `${n} min`],
];
/** ترجمة نص حر: مطابقة كاملة، وإلا الأنماط، وإلا استبدال العبارات المعروفة جوّه النص (الأطول الأول). */
export const trText = (s: string): string => {
  if (!AR.test(s)) return s; const t = s.trim(); if (EN[t]) return s.replace(t, EN[t]);
  let o = s; for (const [re, f] of PATTERNS) o = o.replace(re, f as any);
  return o.replace(part(), (m) => EN[m] ?? m);
};
let started = false; const orig = new WeakMap<Node, { ar: string; out: string }>(); const ATTRS = ['placeholder', 'title', 'aria-label', 'alt', 'value'] as const; const attrOrig = new WeakMap<Element, Record<string, { ar: string; out: string }>>();
const doText = (n: Text) => { const cur = n.nodeValue || ''; const rec = orig.get(n); if (rec && rec.out === cur) return; if (!AR.test(cur)) return; const out = trText(cur); orig.set(n, { ar: cur, out }); if (out !== cur) n.nodeValue = out; };
const doAttrs = (e: Element) => { for (const a of ATTRS) { if (a === 'value' && !(e instanceof HTMLInputElement && (e.type === 'button' || e.type === 'submit'))) continue; const v = e.getAttribute(a); if (!v || !AR.test(v)) continue; const m = attrOrig.get(e) || {}; if (m[a] && m[a].out === v) continue; const out = trText(v); m[a] = { ar: v, out }; attrOrig.set(e, m); if (out !== v) e.setAttribute(a, out); } };
const walk = (root: Node) => { if (root.nodeType === 3) return doText(root as Text); if (root.nodeType !== 1) return; const el = root as Element; if (['SCRIPT', 'STYLE', 'TEXTAREA'].includes(el.tagName)) return; doAttrs(el); el.childNodes.forEach(walk); };
const restore = (root: Node) => { if (root.nodeType === 3) { const r = orig.get(root); if (r && (root as Text).nodeValue === r.out) (root as Text).nodeValue = r.ar; return; } if (root.nodeType !== 1) return; const el = root as Element; const m = attrOrig.get(el); if (m) for (const a in m) if (el.getAttribute(a) === m[a].out) el.setAttribute(a, m[a].ar); el.childNodes.forEach(restore); };
const mo = new MutationObserver((ms) => { if (lang !== 'en') return; for (const m of ms) { if (m.type === 'characterData') walk(m.target); else if (m.type === 'attributes') doAttrs(m.target as Element); else m.addedNodes.forEach(walk); } });
/** طبقة الترجمة الشاملة: بتترجم أي نص عربي ظاهر (نصوص، placeholder، title) + alert/confirm، وترجّع الأصل لما اللغة ترجع عربي. */
export const startAutoTranslate = () => {
  if (started || typeof document === 'undefined') return; started = true;
  const w = window as any; for (const k of ['alert', 'confirm', 'prompt'] as const) { const f = w[k]?.bind(w); if (f) w[k] = (m?: any, ...r: any[]) => f(lang === 'en' && typeof m === 'string' ? trText(m) : m, ...r); }
  const run = () => { if (lang === 'en') { walk(document.body); mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] }); } else { mo.disconnect(); restore(document.body); } };
  subs.add(() => queueMicrotask(run)); if (document.body) run(); else addEventListener('DOMContentLoaded', run);
};
export const useT = () => { const l = useLang(); return (ar: string) => tr(ar, l); };
export const ST_AR: Record<string, string> = { new: 'جديد', preparing: 'بيتحضّر', ready: 'جاهز', out: 'في الطريق', delivered: 'اتسلّم', cancelled: 'ملغي' };
export const KIND_AR: Record<string, string> = { dine_in: 'صالة', delivery: 'توصيل', pickup: 'استلام' };

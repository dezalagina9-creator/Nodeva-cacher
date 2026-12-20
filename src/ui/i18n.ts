import { useSyncExternalStore } from 'react';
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
export const tr = (ar: string, l: Lang = lang): string => (l === 'en' ? EN[ar] ?? ar : ar);
export const useT = () => { const l = useLang(); return (ar: string) => tr(ar, l); };
export const ST_AR: Record<string, string> = { new: 'جديد', preparing: 'بيتحضّر', ready: 'جاهز', out: 'في الطريق', delivered: 'اتسلّم', cancelled: 'ملغي' };
export const KIND_AR: Record<string, string> = { dine_in: 'صالة', delivery: 'توصيل', pickup: 'استلام' };

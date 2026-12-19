import { createClient, type SupabaseClient } from '@supabase/supabase-js';
// إعدادات الاتصال بتتكتب مرة واحدة من شاشة الإعداد (الرابط والمفتاح العام anon فقط — مفيش أسرار في التطبيق)
const K = 'nodeva-cfg';
export interface Cfg { url: string; key: string }
export const loadCfg = (): Cfg | null => { try { const v = JSON.parse(localStorage.getItem(K) || 'null'); return v?.url && v?.key ? v : null; } catch { return null; } };
export const saveCfg = (c: Cfg) => localStorage.setItem(K, JSON.stringify({ url: c.url.trim().replace(/\/$/, ''), key: c.key.trim() }));
export const clearCfg = () => localStorage.removeItem(K);
let cli: SupabaseClient | null = null;
export const db = (): SupabaseClient => { if (!cli) { const c = loadCfg(); if (!c) throw new Error('no-config'); cli = createClient(c.url, c.key, { auth: { persistSession: true, autoRefreshToken: true } }); } return cli; };
export const resetClient = () => { cli = null; };
/** عميل منفصل لإنشاء مستخدمين من غير ما يبدّل جلسة السوبر أدمن */
export const tempClient = (): SupabaseClient => { const c = loadCfg()!; return createClient(c.url, c.key, { auth: { persistSession: false, autoRefreshToken: false } }); };
export const online = () => navigator.onLine;

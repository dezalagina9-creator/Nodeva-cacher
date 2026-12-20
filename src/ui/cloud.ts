import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { BAKED_URL, BAKED_KEY } from './baked';
// إعدادات الاتصال بتتكتب مرة واحدة من شاشة الإعداد (الرابط والمفتاح العام anon فقط — مفيش أسرار في التطبيق)
const K = 'nodeva-cfg';
export interface Cfg { url: string; key: string }
const env = (import.meta as any).env || {};
const U = (env.VITE_SUPABASE_URL as string) || BAKED_URL; const KY = (env.VITE_SUPABASE_KEY as string) || BAKED_KEY;
/** لو البيانات مدمجة في التطبيق، شاشة الإعداد ما بتظهرش أبداً */
export const isBaked = !!(U && KY);
export const loadCfg = (): Cfg | null => {
  if (isBaked) return { url: U, key: KY }; try { const v = JSON.parse(localStorage.getItem(K) || 'null'); return v?.url && v?.key ? v : null; } catch { return null; } };
export const saveCfg = (c: Cfg) => localStorage.setItem(K, JSON.stringify({ url: c.url.trim().replace(/\/$/, ''), key: c.key.trim() }));
export const clearCfg = () => localStorage.removeItem(K);
let cli: SupabaseClient | null = null;
export const db = (): SupabaseClient => { if (!cli) { const c = loadCfg(); if (!c) throw new Error('no-config'); cli = createClient(c.url, c.key, { auth: { persistSession: true, autoRefreshToken: true } }); } return cli; };
export const resetClient = () => { cli = null; };
/** عميل منفصل لإنشاء مستخدمين من غير ما يبدّل جلسة السوبر أدمن */
export const tempClient = (): SupabaseClient => { const c = loadCfg()!; return createClient(c.url, c.key, { auth: { persistSession: false, autoRefreshToken: false } }); };
export const online = () => navigator.onLine;

import { db, online } from './cloud';
import { loginToEmail, hashPin, newSalt, verifyPin, canLoginOffline, validPin, type Role } from '../core';
export interface Profile { user_id: string; tenant_id: string | null; full_name: string | null; role: Role; branch_ids: string[]; screens: string[] | null }
export interface Sub { state: 'trial' | 'active' | 'expired' | 'suspended'; days_left: number | null; trial_ends_at: string | null; subscription_until: string | null; planned_branches: number; role: string; bank_info: string | null; price_per_branch: number; last_request: { status: string; reference: string; months: number; amount: number; created_at: string } | null }
export interface Ctx { profile: Profile; email: string; hasBranches: boolean; businessType: string; settings: any; tenantCode: string | null; branches: { id: string; name: string }[]; warehouseId: string | null; currency: string; offline: boolean; sub: Sub | null }
const CK = 'nodeva-ctx', PK = 'nodeva-pin';
const save = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } };
const read = <T,>(k: string): T | null => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };

export const loadContext = async (email: string): Promise<Ctx> => {
  const s = db(); const { data: u } = await s.auth.getUser(); if (!u.user) throw new Error('مفيش جلسة');
  const { data: p, error } = await s.from('profiles').select('user_id,tenant_id,full_name,role,branch_ids,screens').eq('user_id', u.user.id).single();
  if (error || !p) throw new Error('الحساب ده مش متسجّل في أي شركة. كلّم مدير النظام.');
  let sub: Sub | null = null; try { const r = await s.rpc('nv_my_subscription'); sub = (r.data as Sub | null) || null; } catch { /* offline */ }
  if (sub && (sub.state === 'expired' || sub.state === 'suspended') && p.role !== 'super_admin') { const c0: Ctx = { profile: p as Profile, email, hasBranches: false, businessType: 'retail', settings: {}, tenantCode: null, branches: [], warehouseId: null, currency: 'EGP', offline: false, sub }; return c0; }
  let hasBranches = false, currency = 'EGP', businessType = 'retail', settings: any = {}, tenantCode: string | null = null; let branches: { id: string; name: string }[] = []; let warehouseId: string | null = null;
  if (p.tenant_id) {
    const { data: t } = await s.from('tenants').select('has_branches,currency,is_active,business_type,settings,code').eq('id', p.tenant_id).single();
    if (t && t.is_active === false) throw new Error('الشركة موقوفة');
    hasBranches = !!t?.has_branches; currency = t?.currency || 'EGP'; businessType = t?.business_type || 'retail'; settings = t?.settings || {}; tenantCode = t?.code || null;
    const { data: b } = await s.from('branches').select('id,name').eq('is_active', true).order('name'); branches = b || [];
    const mine = p.role === 'cashier' || p.role === 'branch_manager' ? (p.branch_ids?.[0] || branches[0]?.id) : null;
    if (mine) { const { data: w } = await s.from('warehouses').select('id').eq('branch_id', mine).eq('kind', 'branch').limit(1); warehouseId = w?.[0]?.id || null; }
  }
  const ctx: Ctx = { profile: p as Profile, email, hasBranches, businessType, settings, tenantCode, branches, warehouseId, currency, offline: false, sub };
  save(CK, { ...ctx, offline: undefined }); return ctx;
};
export const signIn = async (login: string, password: string): Promise<Ctx> => { const email = loginToEmail(login); const { error } = await db().auth.signInWithPassword({ email, password }); if (error) throw new Error('اسم المستخدم أو كلمة السر غلط'); return loadContext(email); };
export const signOut = async () => { try { await db().auth.signOut(); } catch { /* offline */ } };
/** يُسأل مرة بعد أول دخول أونلاين لغير المالي، ويتخزّن مجزّأ على الجهاز */
export const setDevicePin = async (email: string, pin: string) => { if (!validPin(pin)) throw new Error('الرقم السري 4 إلى 8 أرقام'); const salt = newSalt(); save(PK, { email, salt, hash: await hashPin(pin, salt) }); };
export const hasDevicePin = (email: string) => read<{ email: string }>(PK)?.email === email;
export const offlineLogin = async (login: string, pin: string): Promise<Ctx> => {
  const email = loginToEmail(login); const c = read<Ctx>(CK); const k = read<{ email: string; salt: string; hash: string }>(PK);
  if (!c || !k || k.email !== email || c.email !== email) throw new Error('الدخول بدون إنترنت غير مفعّل على الجهاز ده. ادخل أونلاين مرة الأول.');
  if (!canLoginOffline(c.profile.role)) throw new Error('حساب المدير المالي يحتاج إنترنت.');
  if (!(await verifyPin(pin, k.salt, k.hash))) throw new Error('الرقم السري غلط');
  return { ...c, offline: true };
};
export const cachedEmail = (): string => read<Ctx>(CK)?.email || '';
export const isOnline = online;

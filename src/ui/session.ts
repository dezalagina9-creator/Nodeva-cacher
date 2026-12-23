import { db, online } from './cloud';
import { localSubState, loginToEmail, hashPin, newSalt, verifyPin, canLoginOffline, validPassword, type Role } from '../core';
export interface Profile { user_id: string; tenant_id: string | null; full_name: string | null; role: Role; branch_ids: string[]; screens: string[] | null }
export interface Sub { state: 'trial' | 'active' | 'expired' | 'suspended'; base_state?: 'trial' | 'active' | 'expired' | 'suspended'; clock?: boolean; days_left: number | null; trial_ends_at: string | null; subscription_until: string | null; planned_branches: number; role: string; bank_info: string | null; price_per_branch: number; last_request: { status: string; reference: string; months: number; amount: number; created_at: string } | null }
export interface Ctx { profile: Profile; email: string; hasBranches: boolean; businessType: string; settings: any; tenantCode: string | null; branches: { id: string; name: string }[]; warehouseId: string | null; currency: string; offline: boolean; sub: Sub | null; engines: string[]; needsActivity: boolean; activities?: string[] }
const CK = 'nodeva-ctx', PK = 'nodeva-pin';
const save = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } };
const read = <T,>(k: string): T | null => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };

export const loadContext = async (email: string): Promise<Ctx> => {
  const s = db(); const { data: u } = await s.auth.getUser(); if (!u.user) throw new Error('مفيش جلسة');
  try { const c = await s.rpc('nv_claim_profile'); if ((c.data as any)?.status === 'no_invite') throw new Error('NO_INVITE'); } catch (e: any) { if (e?.message === 'NO_INVITE') throw e; }
  const { data: p, error } = await s.from('profiles').select('user_id,tenant_id,full_name,role,branch_ids,screens').eq('user_id', u.user.id).single();
  if (error || !p) throw new Error('الحساب ده مش متسجّل في أي شركة. كلّم مدير النظام.');
  let sub: Sub | null = null; try { const r = await s.rpc('nv_my_subscription'); sub = (r.data as Sub | null) || null; } catch { /* offline */ }
  if (sub && (sub.state === 'expired' || sub.state === 'suspended') && p.role !== 'super_admin') { const c0: Ctx = { profile: p as Profile, email, hasBranches: false, businessType: 'retail', settings: {}, tenantCode: null, branches: [], warehouseId: null, currency: 'EGP', offline: false, sub, engines: [], needsActivity: false }; return c0; }
  let engines: string[] = [], needsActivity = false, activities: string[] = []; let hasBranches = false, currency = 'EGP', businessType = 'retail', settings: any = {}, tenantCode: string | null = null; let branches: { id: string; name: string }[] = []; let warehouseId: string | null = null;
  if (p.tenant_id) {
    const { data: t } = await s.from('tenants').select('has_branches,currency,is_active,business_type,settings,code,engines,activities').eq('id', p.tenant_id).single();
    if (t && t.is_active === false) throw new Error('الشركة موقوفة');
    hasBranches = !!t?.has_branches; currency = t?.currency || 'EGP'; businessType = t?.business_type || 'retail'; settings = t?.settings || {}; tenantCode = t?.code || null; engines = t?.engines || []; activities = t?.activities || []; needsActivity = p.role === 'cfo' && !(t?.activities || []).length;
    const { data: b } = await s.from('branches').select('id,name').eq('is_active', true).order('name'); branches = b || [];
    const mine = p.role === 'cashier' || p.role === 'branch_manager' ? (p.branch_ids?.[0] || branches[0]?.id) : null;
    if (mine) { const { data: w } = await s.from('warehouses').select('id').eq('branch_id', mine).eq('kind', 'branch').limit(1); warehouseId = w?.[0]?.id || null; }
  }
  if (sub) sub.base_state = sub.state;
  const ctx: Ctx = refreshSub({ profile: p as Profile, email, hasBranches, businessType, settings, tenantCode, branches, warehouseId, currency, offline: false, sub, engines, needsActivity, activities });
  save(CK, { ...ctx, offline: undefined }); return ctx;
};
const SK = 'nodeva-seen';
const seen = (): number | null => { try { return Number(localStorage.getItem(SK)) || null; } catch { return null; } };
export const touchSeen = () => { try { const n = Date.now(), p = seen() || 0; if (n > p) localStorage.setItem(SK, String(n)); } catch { /* ignore */ } };
/** نحسب حالة الاشتراك محليًا من تاريخ الانتهاء المحفوظ (شغّال بدون إنترنت) ونكتشف رجوع ساعة الجهاز لورا */
export const refreshSub = (c: Ctx): Ctx => { if (!c.sub || c.profile.role === 'super_admin') return c; const base = c.sub.base_state || c.sub.state; const r = localSubState({ state: base, trial_ends_at: c.sub.trial_ends_at, subscription_until: c.sub.subscription_until }, Date.now(), seen()); if (!r.clock) touchSeen(); return { ...c, sub: { ...c.sub, base_state: base, state: r.state, days_left: r.days_left, clock: r.clock } }; };
const mailOf = (login: string) => loginToEmail(login);
/** دخول بالإيميل وكلمة السر (اللي المستخدم حطها من الإعدادات). أونلاين: Supabase، وبنحفظ بصمة مجزّأة للدخول بدون إنترنت. */
export const signIn = async (login: string, password: string): Promise<Ctx> => { const email = mailOf(login); const { error } = await db().auth.signInWithPassword({ email, password }); if (error) throw new Error('الإيميل أو كلمة السر غلط. لو أول مرة، ادخل بجوجل وحدد كلمة سر من «حسابي».'); const c = await loadContext(email); await rememberPassword(email, password); return c; };
export const signOut = async () => { try { await db().auth.signOut(); } catch { /* offline */ } };
const rememberPassword = async (email: string, password: string) => { const salt = newSalt(); save(PK, { email, salt, hash: await hashPin(password, salt) }); };
/** من «حسابي»: كلمة سر للدخول بالإيميل (أونلاين وأوفلاين) */
export const setMyPassword = async (email: string, password: string) => { if (!validPassword(password)) throw new Error('كلمة السر 6 حروف على الأقل'); const { error } = await db().auth.updateUser({ password }); if (error) throw new Error(error.message); await rememberPassword(email.toLowerCase(), password); };
export const hasOfflinePassword = (email: string) => read<{ email: string }>(PK)?.email === email.toLowerCase();
export const offlineLogin = async (login: string, password: string): Promise<Ctx> => {
  const email = mailOf(login); const c = read<Ctx>(CK); const k = read<{ email: string; salt: string; hash: string }>(PK);
  if (!c || !k || k.email !== email || c.email.toLowerCase() !== email) throw new Error('الدخول بدون إنترنت غير مفعّل على الجهاز ده. ادخل أونلاين مرة الأول وحدد كلمة سر من «حسابي».');
  if (!canLoginOffline(c.profile.role)) throw new Error('الدخول بدون إنترنت غير متاح لهذا الحساب.');
  if (!(await verifyPin(password, k.salt, k.hash))) throw new Error('كلمة السر غلط');
  return refreshSub({ ...c, offline: true });
};
export const cachedEmail = (): string => read<Ctx>(CK)?.email || '';
export const isOnline = online;

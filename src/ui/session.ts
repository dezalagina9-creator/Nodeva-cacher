import { db, online } from './cloud';
import { localSubState, loginToEmail, looksLikePhone, hashPin, newSalt, verifyPin, canLoginOffline, validPassword, type Role } from '../core';
export interface Profile { user_id: string; tenant_id: string | null; full_name: string | null; role: Role; branch_ids: string[]; screens: string[] | null }
export interface Sub { state: 'trial' | 'active' | 'expired' | 'suspended'; base_state?: 'trial' | 'active' | 'expired' | 'suspended'; clock?: boolean; days_left: number | null; trial_ends_at: string | null; subscription_until: string | null; planned_branches: number; role: string; bank_info: string | null; price_per_branch: number; last_request: { status: string; reference: string; months: number; amount: number; created_at: string } | null }
export interface Ctx { profile: Profile; email: string; hasBranches: boolean; businessType: string; settings: any; tenantCode: string | null; branches: { id: string; name: string }[]; warehouseId: string | null; currency: string; offline: boolean; sub: Sub | null; engines: string[]; needsActivity: boolean; activities?: string[]; modules?: string[] | null }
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
  let engines: string[] = [], needsActivity = false, activities: string[] = [], modules: string[] | null = null; let hasBranches = false, currency = 'EGP', businessType = 'retail', settings: any = {}, tenantCode: string | null = null; let branches: { id: string; name: string }[] = []; let warehouseId: string | null = null;
  if (p.tenant_id) {
    const { data: t } = await s.from('tenants').select('has_branches,currency,is_active,business_type,settings,code,engines,activities,modules').eq('id', p.tenant_id).single();
    if (t && t.is_active === false) throw new Error('الشركة موقوفة');
    hasBranches = !!t?.has_branches; currency = t?.currency || 'EGP'; businessType = t?.business_type || 'retail'; settings = t?.settings || {}; tenantCode = t?.code || null; engines = t?.engines || []; activities = t?.activities || []; modules = t?.modules ?? null; needsActivity = p.role === 'cfo' && !(t?.activities || []).length;
    const { data: b } = await s.from('branches').select('id,name').eq('is_active', true).order('name'); branches = b || [];
    const mine = p.role === 'cashier' || p.role === 'branch_manager' ? (p.branch_ids?.[0] || branches[0]?.id) : null;
    if (mine) { const { data: w } = await s.from('warehouses').select('id').eq('branch_id', mine).eq('kind', 'branch').limit(1); warehouseId = w?.[0]?.id || null; }
  }
  if (sub) sub.base_state = sub.state;
  const ctx: Ctx = refreshSub({ profile: p as Profile, email, hasBranches, businessType, settings, tenantCode, branches, warehouseId, currency, offline: false, sub, engines, needsActivity, activities, modules });
  save(CK, { ...ctx, offline: undefined }); return ctx;
};
const SK = 'nodeva-seen';
const seen = (): number | null => { try { return Number(localStorage.getItem(SK)) || null; } catch { return null; } };
export const touchSeen = () => { try { const n = Date.now(), p = seen() || 0; if (n > p) localStorage.setItem(SK, String(n)); } catch { /* ignore */ } };
/** نحسب حالة الاشتراك محليًا من تاريخ الانتهاء المحفوظ (شغّال بدون إنترنت) ونكتشف رجوع ساعة الجهاز لورا */
export const refreshSub = (c: Ctx): Ctx => { if (!c.sub || c.profile.role === 'super_admin') return c; const base = c.sub.base_state || c.sub.state; const r = localSubState({ state: base, trial_ends_at: c.sub.trial_ends_at, subscription_until: c.sub.subscription_until }, Date.now(), seen()); if (!r.clock) touchSeen(); return { ...c, sub: { ...c.sub, base_state: base, state: r.state, days_left: r.days_left, clock: r.clock } }; };
const mailOf = (login: string) => loginToEmail(login);
/** دخول بالإيميل وكلمة السر (اللي المستخدم حطها من الإعدادات). أونلاين: Supabase، وبنحفظ بصمة مجزّأة للدخول بدون إنترنت. */
const isUsername = (l: string) => { const x = l.trim(); return /^[a-zA-Z0-9._-]{3,30}$/.test(x) && !looksLikePhone(x); };
export const signIn = async (login: string, password: string): Promise<Ctx> => {
  if (isUsername(login)) {
    try {
      const { data, error } = await db().functions.invoke('login-username', { body: { username: login.trim().toLowerCase(), password } });
      if (!error && data?.access_token) { const { error: e2 } = await db().auth.setSession({ access_token: data.access_token, refresh_token: data.refresh_token }); if (!e2) { const c = await loadContext(String(data.email)); await rememberPassword(String(data.email).toLowerCase(), password, login.trim().toLowerCase()); return c; } }
    } catch { /* ندخل بالطريقة التانية */ }
  }
  const email = mailOf(login); const { error } = await db().auth.signInWithPassword({ email, password }); if (error) throw new Error('بيانات الدخول غلط. لو أول مرة، ادخل بجوجل وحدد كلمة سر من «حسابي».'); const c = await loadContext(email); await rememberPassword(email, password); return c;
};
/** نسيت كلمة السر: كود بيتبعت للإيميل، وبالكود ده نحدد كلمة سر جديدة */
export const resetStart = async (email: string) => { const e = email.trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) throw new Error('اكتب إيميل صحيح'); const { error } = await db().auth.signInWithOtp({ email: e, options: { shouldCreateUser: false } }); if (error) throw new Error(/rate|seconds|too many/i.test(error.message) ? 'استنى شوية قبل ما تطلب كود تاني' : /not allowed|signups|not found/i.test(error.message) ? 'مفيش حساب بالإيميل ده' : 'تعذّر إرسال الكود. جرّب تاني.'); };
export const resetFinish = async (email: string, code: string, password: string): Promise<Ctx> => {
  const e = email.trim().toLowerCase(); if (!validPassword(password)) throw new Error('كلمة السر 6 حروف على الأقل');
  const { error } = await db().auth.verifyOtp({ email: e, token: code.replace(/\s/g, ''), type: 'email' }); if (error) throw new Error('الكود غلط أو انتهت صلاحيته');
  await setMyPassword(e, password); return loadContext(e);
};
export const signOut = async () => { try { await db().auth.signOut(); } catch { /* offline */ } };
const rememberPassword = async (email: string, password: string, username?: string) => { const salt = newSalt(); const old = read<{ email: string; username?: string }>(PK); save(PK, { email, salt, hash: await hashPin(password, salt), username: username || (old?.email === email ? old.username : undefined) }); };
export const rememberUsername = (email: string, username: string) => { const k = read<any>(PK); if (k && k.email === email.toLowerCase()) save(PK, { ...k, username: username.toLowerCase() }); };
/** من «حسابي»: كلمة سر للدخول بالإيميل (أونلاين وأوفلاين) */
export const setMyPassword = async (email: string, password: string) => { if (!validPassword(password)) throw new Error('كلمة السر 6 حروف على الأقل'); const { error } = await db().auth.updateUser({ password }); if (error) throw new Error(error.message); await rememberPassword(email.toLowerCase(), password); };
export const hasOfflinePassword = (email: string) => read<{ email: string }>(PK)?.email === email.toLowerCase();
export const offlineLogin = async (login: string, password: string): Promise<Ctx> => {
  const k = read<{ email: string; salt: string; hash: string; username?: string }>(PK); const email = isUsername(login) && k?.username === login.trim().toLowerCase() ? k.email : mailOf(login); const c = read<Ctx>(CK);
  if (!c || !k || k.email !== email || c.email.toLowerCase() !== email) throw new Error('الدخول بدون إنترنت غير مفعّل على الجهاز ده. ادخل أونلاين مرة الأول وحدد كلمة سر من «حسابي».');
  if (!canLoginOffline(c.profile.role)) throw new Error('الدخول بدون إنترنت غير متاح لهذا الحساب.');
  if (!(await verifyPin(password, k.salt, k.hash))) throw new Error('كلمة السر غلط');
  return refreshSub({ ...c, offline: true });
};
export const cachedEmail = (): string => read<Ctx>(CK)?.email || '';
export const isOnline = online;

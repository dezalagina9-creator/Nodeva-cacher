import type { Minor } from './money';
export type SubState = 'trial' | 'active' | 'expired' | 'suspended';
export const TRIAL_DAYS = 15;
/** بنعرض تنبيه الدفع قبل الانتهاء بيومين */
export const WARN_DAYS = 2;
export const subBanner = (state: SubState, daysLeft: number | null | undefined): 'none' | 'trial' | 'trial_warn' | 'renew_warn' | 'expired' | 'suspended' => {
  if (state === 'suspended') return 'suspended'; if (state === 'expired') return 'expired';
  const d = daysLeft ?? 999; if (state === 'trial') return d <= WARN_DAYS ? 'trial_warn' : 'trial'; return d <= WARN_DAYS ? 'renew_warn' : 'none';
};
/** مبلغ الاشتراك بالقروش = سعر الفرع الشهري × عدد الفروع × الشهور */
export const subscriptionAmount = (perBranchMonthly: Minor, branches: number, months: number): Minor => Math.round(perBranchMonthly) * Math.max(1, Math.floor(branches)) * Math.max(1, Math.min(24, Math.floor(months)));
/** تاريخ انتهاء الاشتراك بعد التمديد: بنكمل من آخر تاريخ لو لسه ساري، وإلا من النهارده (الشهر = 30 يوم) */
export const extendUntil = (currentMs: number | null, nowMs: number, months: number): number => Math.max(nowMs, currentMs ?? nowMs) + months * 30 * 86400000;
/** حالة الاشتراك محليًا (بدون إنترنت): بتعتمد على تاريخ الانتهاء المحفوظ وساعة الجهاز.
 *  lastSeenMs = أعلى وقت شافه التطبيق قبل كده؛ لو ساعة الجهاز رجعت لورا أكتر من 10 دقايق نعتبرها تلاعب ونوقف. */
export const CLOCK_TOLERANCE_MS = 10 * 60000;
export interface LocalSubIn { state: SubState; trial_ends_at: string | null; subscription_until: string | null }
export const localSubState = (s: LocalSubIn, nowMs: number, lastSeenMs: number | null): { state: SubState; days_left: number | null; clock: boolean } => {
  if (s.state === 'suspended') return { state: 'suspended', days_left: null, clock: false };
  const endStr = s.state === 'trial' ? s.trial_ends_at : s.subscription_until; const end = endStr ? Date.parse(endStr) : NaN;
  const hasEnd = Number.isFinite(end);
  if (hasEnd && lastSeenMs != null && nowMs < lastSeenMs - CLOCK_TOLERANCE_MS) return { state: 'suspended', days_left: null, clock: true };
  if (s.state === 'expired') return { state: 'expired', days_left: null, clock: false };
  if (!hasEnd) return { state: s.state, days_left: null, clock: false };
  if (nowMs >= end) return { state: 'expired', days_left: 0, clock: false };
  return { state: s.state, days_left: Math.ceil((end - nowMs) / 86400000), clock: false };
};

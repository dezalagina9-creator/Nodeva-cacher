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

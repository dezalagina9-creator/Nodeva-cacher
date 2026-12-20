import type { Minor } from './money';
export const WEEKDAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
export interface Punch { pin: string; ts: string }            // ts محلي: YYYY-MM-DD HH:MM:SS
const pad = (n: number) => String(n).padStart(2, '0');
export const weekdayOf = (date: string): number => { const [y, m, d] = date.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };
const normTs = (s: string): string | null => {
  s = s.trim().replace('T', ' '); let m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})[ ](\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(s);
  if (m) return `${m[1]}-${pad(+m[2])}-${pad(+m[3])} ${pad(+m[4])}:${m[5]}:${m[6] || '00'}`;
  m = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})[ ](\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(s);        // يوم/شهر/سنة
  return m ? `${m[3]}-${pad(+m[2])}-${pad(+m[1])} ${pad(+m[4])}:${m[5]}:${m[6] || '00'}` : null;
};
/** ADMS/iClock (ZKTeco وأغلب أجهزتها المتوافقة): أسطر ATTLOG مفصولة بـ Tab: PIN  وقت  حالة ... */
export const parseAdmsAttlog = (body: string): Punch[] => body.split(/\r?\n/).map((l) => l.split('\t')).filter((c) => c.length >= 2).map((c) => ({ pin: c[0].trim(), ts: normTs(c[1]) || '' })).filter((p) => p.pin && p.ts);
/** ملف CSV/TXT من الجهاز أو اكسل: عمود الرقم وعمود التاريخ والوقت (مفصولين بفاصلة أو ; أو Tab) أو تاريخ ووقت منفصلين */
export const parseLogFile = (text: string): Punch[] => {
  const out: Punch[] = [];
  for (const line of text.replace(/^\ufeff/, '').split(/\r?\n/)) {
    const c = line.split(/[,;\t]/).map((x) => x.trim().replace(/^"|"$/g, '')); if (c.length < 2) continue;
    let ts = normTs(c[1]); if (!ts && c[2]) ts = normTs(c[1] + ' ' + c[2]); if (!ts) { ts = normTs(c.slice(1).join(' ').split(/\s{2,}/)[0]); }
    if (c[0] && ts) out.push({ pin: c[0], ts });
  }
  return out;
};
export interface DayPunch { date: string; in: string; out?: string }
/** أول بصمة في اليوم = حضور، آخر بصمة (بعدها بدقيقة على الأقل) = انصراف */
export const dailyPunches = (punches: string[]): DayPunch[] => {
  const by = new Map<string, string[]>(); [...new Set(punches)].sort().forEach((t) => { const d = t.slice(0, 10); by.set(d, [...(by.get(d) || []), t]); });
  return [...by.entries()].map(([date, ts]) => { const first = ts[0], last = ts[ts.length - 1]; const gap = (Date.parse(last.replace(' ', 'T') + 'Z') - Date.parse(first.replace(' ', 'T') + 'Z')) / 60000; return { date, in: first.slice(11, 16), out: ts.length > 1 && gap >= 1 ? last.slice(11, 16) : undefined }; });
};
export interface MonthStats { year: number; month: number; scheduledDays: number; presentDays: number; absentDates: { date: string; weekday: string }[]; presentDates: string[] }
/** أيام الشهر: أيام الإجازة الأسبوعية والعطلات مش محسوبة. الغياب بيتحسب لحد asOf (النهارده) بس */
export const monthStats = (year: number, month: number, weeklyOff: number[], holidays: string[], presentDays: Set<string>, asOf: string, hireDate?: string): MonthStats => {
  const n = new Date(Date.UTC(year, month, 0)).getUTCDate(); let scheduled = 0; const absent: MonthStats['absentDates'] = []; const present: string[] = [];
  for (let d = 1; d <= n; d++) {
    const date = `${year}-${pad(month)}-${pad(d)}`; const wd = weekdayOf(date);
    if (hireDate && date < hireDate) continue; if (weeklyOff.includes(wd) || holidays.includes(date)) continue;
    scheduled++; if (presentDays.has(date)) present.push(date); else if (date <= asOf) absent.push({ date, weekday: WEEKDAYS[wd] });
  }
  return { year, month, scheduledDays: scheduled, presentDays: present.length, absentDates: absent, presentDates: present };
};
export type SalaryBasis = 'thirty' | 'scheduled';
export interface Payslip { salary: Minor; dailyRate: Minor; absentDays: number; deduction: Minor; bonus: Minor; otherDeduction: Minor; net: Minor }
/** الراتب = الأساسي − (أيام الغياب × أجر اليوم) + علاوة − خصومات أخرى. أجر اليوم = الراتب ÷ 30 (أو ÷ أيام العمل الفعلية) */
export const payroll = (salary: Minor, s: MonthStats, basis: SalaryBasis, bonus: Minor = 0, otherDeduction: Minor = 0): Payslip => {
  const base = basis === 'thirty' ? 30 : Math.max(1, s.scheduledDays); const dailyRate = Math.round(salary / base);
  const deduction = Math.min(salary, dailyRate * s.absentDates.length);
  return { salary, dailyRate, absentDays: s.absentDates.length, deduction, bonus, otherDeduction, net: Math.max(0, salary - deduction + bonus - otherDeduction) };
};

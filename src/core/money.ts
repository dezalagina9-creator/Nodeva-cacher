// كل الفلوس أعداد صحيحة بالقروش (minor units). مفيش كسور عشرية في الحسابات.
export type Minor = number;
export const toMinor = (v: number | string): Minor => Math.round(Number(v) * 100);
export const fromMinor = (m: Minor): number => m / 100;
export const fmt = (m: Minor, cur = 'ج.م'): string => `${(m / 100).toFixed(2)} ${cur}`;
/** نسبة % على مبلغ، بتقريب لأقرب قرش */
export const pct = (amount: Minor, rate: number): Minor => Math.round((amount * rate) / 100);
/** قسمة مبلغ على أجزاء من غير ما يضيع قرش (الباقي بيتوزع على الأولانيين) */
export const split = (amount: Minor, parts: number): Minor[] => {
  const base = Math.floor(amount / parts); const rem = amount - base * parts;
  return Array.from({ length: parts }, (_, i) => base + (i < rem ? 1 : 0));
};

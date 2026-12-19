// حساب والتحقق من أرقام الباركود القياسية (رقم التدقيق Check Digit) وتوليد كود داخلي.
const digits = (s: string) => s.split('').map(Number);
/** رقم التدقيق لـ EAN-13 / EAN-8 / UPC-A (الأوزان 3 و1 من اليمين، من غير الرقم الأخير) */
export const checkDigit = (body: string): number => {
  if (!/^\d+$/.test(body)) throw new Error('الباركود لازم يكون أرقام بس');
  const d = digits(body).reverse(); let sum = 0;
  d.forEach((n, i) => { sum += i % 2 === 0 ? n * 3 : n; });
  return (10 - (sum % 10)) % 10;
};
export type BarcodeKind = 'EAN13' | 'EAN8' | 'UPCA' | 'INTERNAL';
export const kindOf = (code: string): BarcodeKind | null => {
  if (!/^\d+$/.test(code)) return /^[A-Za-z0-9\-]{3,40}$/.test(code) ? 'INTERNAL' : null;
  if (code.length === 13) return 'EAN13'; if (code.length === 8) return 'EAN8'; if (code.length === 12) return 'UPCA';
  return null;
};
export const isValid = (code: string): boolean => {
  const k = kindOf(code); if (!k) return false; if (k === 'INTERNAL') return true;
  return checkDigit(code.slice(0, -1)) === Number(code.slice(-1));
};
/** كود داخلي EAN-13 بادئته 2 (مخصصة للاستخدام الداخلي)، من رقم تسلسلي للمتجر */
export const makeInternalEan13 = (storeNo: number, seq: number): string => {
  const body = '2' + String(storeNo).padStart(4, '0') + String(seq).padStart(7, '0');
  return body + checkDigit(body);
};

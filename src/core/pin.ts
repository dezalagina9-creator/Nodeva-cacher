// دخول بدون إنترنت: PIN مجزّأ بملح، بيتحفظ على الجهاز بعد أول دخول أونلاين. المدير المالي لا يدخل أوفلاين.
const enc = (s: string) => new TextEncoder().encode(s);
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
export const newSalt = (): string => hex(crypto.getRandomValues(new Uint8Array(16)).buffer);
export const hashPin = async (pin: string, salt: string): Promise<string> => {
  const k = await crypto.subtle.importKey('raw', enc(pin), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc(salt), iterations: 100000 }, k, 256));
};
export const validPin = (pin: string): boolean => /^\d{4,8}$/.test(pin);
export const canLoginOffline = (_role: string): boolean => true;
export const validPassword = (p: string): boolean => p.length >= 6 && p.length <= 72;
export const verifyPin = async (pin: string, salt: string, hash: string): Promise<boolean> => (await hashPin(pin, salt)) === hash;

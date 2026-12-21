// تسجيل الدخول باسم مستخدم + كلمة سر فقط (زي بلاك سيستم): user@CODE للشركات، واسم مستخدم بس لمدير المنصة.
// Supabase محتاج إيميل، فبنولّد إيميل داخلي ثابت مش بيتبعتله حاجة.
export const USER_RE = /^[a-z0-9._-]{2,30}$/; export const CODE_RE = /^[a-z0-9-]{2,20}$/;
/** رقم تليفون (مصري افتراضيًا): أرقام عربي/هندي، مسافات، + أو 00 ← صيغة دولية بس أرقام. 01012345678 ← 201012345678 */
export const looksLikePhone = (input: string): boolean => /^\+?[\d٠-٩۰-۹][\d٠-٩۰-۹\s\-().]{6,18}$/.test(input.trim());
export const canonPhone = (input: string): string => {
  let d = input.replace(/[٠-٩]/g, (c) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).replace(/[۰-۹]/g, (c) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2); else if (d.startsWith('0') && d.length === 11) d = '2' + d;
  if (d.length < 8 || d.length > 15) throw new Error('رقم التليفون غلط');
  return d;
};
export const phoneToEmail = (input: string): string => `${canonPhone(input)}@phone.nodeva.app`;
export const loginToEmail = (input: string): string => {
  const s = input.trim().toLowerCase();
  if (!s) throw new Error('اكتب اسم المستخدم');
  if (looksLikePhone(s)) return phoneToEmail(s);                // رقم تليفون
  if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s)) return s;        // إيميل حقيقي (للمالك القديم)
  const [u, code, ...rest] = s.split('@');
  if (rest.length) throw new Error('صيغة غلط. مثال: ahmed@mall1');
  if (!USER_RE.test(u)) throw new Error('اسم المستخدم حروف إنجليزي وأرقام فقط');
  if (code === undefined) return `${u}@platform.nodeva.app`;
  if (!CODE_RE.test(code)) throw new Error('كود الشركة غلط');
  return `${u}@${code}.nodeva.app`;
};
export const usernameFromEmail = (email: string): string => { const [u, d] = email.split('@'); if (d === 'phone.nodeva.app') return `+${u}`; const m = /^(.+)\.nodeva\.app$/.exec(d || ''); return m && m[1] !== 'platform' ? `${u}@${m[1]}` : u; };

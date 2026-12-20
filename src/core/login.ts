// تسجيل الدخول باسم مستخدم + كلمة سر فقط (زي بلاك سيستم): user@CODE للشركات، واسم مستخدم بس لمدير المنصة.
// Supabase محتاج إيميل، فبنولّد إيميل داخلي ثابت مش بيتبعتله حاجة.
export const USER_RE = /^[a-z0-9._-]{2,30}$/; export const CODE_RE = /^[a-z0-9-]{2,20}$/;
export const loginToEmail = (input: string): string => {
  const s = input.trim().toLowerCase();
  if (!s) throw new Error('اكتب اسم المستخدم');
  if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s)) return s;        // إيميل حقيقي (للمالك القديم)
  const [u, code, ...rest] = s.split('@');
  if (rest.length) throw new Error('صيغة غلط. مثال: ahmed@mall1');
  if (!USER_RE.test(u)) throw new Error('اسم المستخدم حروف إنجليزي وأرقام فقط');
  if (code === undefined) return `${u}@platform.nodeva.app`;
  if (!CODE_RE.test(code)) throw new Error('كود الشركة غلط');
  return `${u}@${code}.nodeva.app`;
};
export const usernameFromEmail = (email: string): string => { const [u, d] = email.split('@'); const m = /^(.+)\.nodeva\.app$/.exec(d || ''); return m && m[1] !== 'platform' ? `${u}@${m[1]}` : u; };

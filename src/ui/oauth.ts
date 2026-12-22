import { db } from './cloud';
/** دخول جوجل عبر Supabase. ويب: تحويل عادي. أندرويد/آيفون: متصفح النظام + رابط عميق. ويندوز: متصفح النظام + استقبال محلي على 127.0.0.1. */
const NATIVE_REDIRECT = 'com.nodeva.one://auth';
export const DESKTOP_REDIRECT = 'http://127.0.0.1:53682/auth';
const cap = (): any => (window as any).Capacitor;
const isNative = () => !!cap()?.isNativePlatform?.();
const bridge = (): any => (window as any).nodevaBridge;
const redirectFor = () => (bridge()?.googleLogin ? DESKTOP_REDIRECT : isNative() ? NATIVE_REDIRECT : location.origin + location.pathname);
export const oauthSignIn = async (provider: 'google' | 'apple'): Promise<void> => {
  const { data, error } = await db().auth.signInWithOAuth({ provider, options: { redirectTo: redirectFor(), skipBrowserRedirect: isNative() || !!bridge()?.googleLogin, ...(provider === 'google' ? { queryParams: { prompt: 'select_account' } } : { scopes: 'name email' }) } });
  if (error) throw error;
  if (bridge()?.googleLogin) { const code: string = await bridge().googleLogin(data.url); const r = await db().auth.exchangeCodeForSession(code); if (r.error) throw r.error; return; }
  if (isNative()) { const { Browser } = await import('@capacitor/browser'); await Browser.open({ url: data.url }); }
};
export const googleSignIn = (): Promise<void> => oauthSignIn('google');
export const appleSignIn = (): Promise<void> => oauthSignIn('apple');
/** أندرويد/آيفون: لما الرابط العميق يرجّع للتطبيق، نكمّل الجلسة */
export const listenNativeAuth = (done: () => void): (() => void) => {
  if (!isNative()) return () => {}; let off: (() => void) | null = null; let dead = false;
  import('@capacitor/app').then(async ({ App }) => {
    const h = await App.addListener('appUrlOpen', async ({ url }) => {
      if (!url.startsWith(NATIVE_REDIRECT)) return; try { const { Browser } = await import('@capacitor/browser'); await Browser.close(); } catch { /* ignore */ }
      const u = new URL(url.replace('com.nodeva.one://', 'https://x/')); const code = u.searchParams.get('code');
      if (code) { const r = await db().auth.exchangeCodeForSession(code); if (!r.error) done(); }
    });
    if (dead) h.remove(); else off = () => h.remove();
  });
  return () => { dead = true; off?.(); };
};

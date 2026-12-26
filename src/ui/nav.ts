/** تنقّل بزر الرجوع بتاع الموبايل/المتصفح: كل خطوة للأمام بتسجّل «إزاي أرجع منها»، وزر الرجوع بيرجع خطوة واحدة بس. */
const stack: Array<() => void> = [];
let ready = false;
const init = () => { if (ready || typeof window === 'undefined') return; ready = true; window.addEventListener('popstate', () => { const f = stack.pop(); try { f?.(); } catch { /* ignore */ } }); };
/** سجّل خطوة للأمام. undo بترجّع الشاشة اللي قبلها (لازم تكون آمنة لو اتنادت مرتين). */
export const pushBack = (undo: () => void) => { init(); stack.push(undo); try { history.pushState({ nv: stack.length }, ''); } catch { /* ignore */ } };
export const hasBack = () => stack.length > 0;
/** ارجع خطوة: لو فيه خطوات مسجّلة بنستخدم history، وإلا بنعمل البديل مباشرة. */
export const goBack = (fallback?: () => void) => { if (stack.length) history.back(); else fallback?.(); };
/** بعد تسجيل الخروج: انسَ كل الخطوات. */
export const clearBack = () => { stack.length = 0; };

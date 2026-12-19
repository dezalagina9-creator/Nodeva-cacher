// فلتر منع تكرار المسح (Debounce) للسير المتحرك والقارئ الثابت.
export interface ScanState { lastCode: string; lastAt: number }
export interface ScanOpts { debounceMs: number; multiItemRapid: boolean }
export const initScan = (): ScanState => ({ lastCode: '', lastAt: 0 });
/** بيرجّع قبول/رفض. نفس الكود خلال debounceMs = تكرار (يترفض) إلا لو وضع المنتجات المتتالية شغّال وعدّى نص النافذة */
export const acceptScan = (st: ScanState, code: string, now: number, o: ScanOpts): { ok: boolean; reason?: string; next: ScanState } => {
  const c = code.trim(); if (!c) return { ok: false, reason: 'empty', next: st };
  const same = c === st.lastCode; const dt = now - st.lastAt;
  const window = o.multiItemRapid ? Math.floor(o.debounceMs / 2) : o.debounceMs;
  if (same && dt < window) return { ok: false, reason: 'duplicate', next: st };
  return { ok: true, next: { lastCode: c, lastAt: now } };
};

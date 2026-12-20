// قارئ باركود USB/بلوتوث بيشتغل كلوحة مفاتيح: حروف سريعة جداً وبعدها Enter. التمييز عن الكتابة اليدوية بالسرعة.
export interface WedgeState { buf: string; last: number; fast: number }
export const wedgeInit = (): WedgeState => ({ buf: '', last: 0, fast: 0 });
export const wedgeKey = (s: WedgeState, key: string, t: number, o = { maxGapMs: 50, minLen: 4 }): { next: WedgeState; code?: string } => {
  if (key === 'Enter') { const ok = s.buf.length >= o.minLen && s.fast >= s.buf.length - 1; return { next: wedgeInit(), code: ok ? s.buf : undefined }; }
  if (key.length !== 1) return { next: s };
  const gap = s.buf ? t - s.last : 0; if (s.buf && gap > o.maxGapMs) return { next: { buf: key, last: t, fast: 0 } };
  return { next: { buf: s.buf + key, last: t, fast: s.buf ? s.fast + 1 : 0 } };
};

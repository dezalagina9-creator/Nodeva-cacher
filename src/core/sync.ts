// طابور المزامنة (Outbox). كل عملية ليها UUID ثابت → لو اتبعتت مرتين السيرفر يتجاهل التكرار (idempotent).
export interface OutboxItem { id: string; table: string; op: 'insert' | 'upsert'; payload: any; createdAt: number; tries: number; lastError?: string }
export const enqueue = (q: OutboxItem[], it: Omit<OutboxItem, 'tries'>): OutboxItem[] => (q.some((x) => x.id === it.id) ? q : [...q, { ...it, tries: 0 }]);
/** بيحاول يبعت بالترتيب. لو فشل واحد بيوقف (عشان الترتيب يفضل سليم: الفاتورة قبل بنودها)، ويعدّ المحاولة */
export const flush = async (q: OutboxItem[], send: (it: OutboxItem) => Promise<void>, maxTries = 8): Promise<{ rest: OutboxItem[]; sent: number; failed?: string }> => {
  const rest = q.slice(); let sent = 0;
  while (rest.length) {
    const it = rest[0];
    try { await send(it); rest.shift(); sent++; }
    catch (e: any) { rest[0] = { ...it, tries: it.tries + 1, lastError: String(e?.message || e) }; return { rest, sent, failed: rest[0].lastError }; }
  }
  return { rest, sent };
};
export const backoffMs = (tries: number): number => Math.min(60000, 1000 * 2 ** Math.min(tries, 6));
/** بيانات رئيسية (منتجات/أسعار): آخر تعديل يكسب (LWW). */
export const mergeLWW = <T extends { id: string; updatedAt: number }>(local: T[], remote: T[]): T[] => {
  const m = new Map<string, T>(); [...local, ...remote].forEach((r) => { const c = m.get(r.id); if (!c || r.updatedAt >= c.updatedAt) m.set(r.id, r); }); return [...m.values()];
};
/** مفتاح فاتورة غير قابل للتكرار بين الأجهزة: جهاز-وردية-تسلسل */
export const invoiceNo = (device: string, shiftSeq: number, seq: number): string => `${device}-${String(shiftSeq).padStart(4, '0')}-${String(seq).padStart(5, '0')}`;

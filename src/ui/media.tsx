import { useRef, useState } from 'react';
import { db } from './cloud';
/** رفع صورة لمتجر النشاط: بتتصغّر على الجهاز (حد أقصى 1280px، JPEG) وبتتخزن في مجلد شركتك بس. بترجّع الرابط العام. */
export const uploadImage = async (file: File, tenantId: string, folder: string, max = 1280): Promise<string> => {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('الصورة لازم تكون JPG أو PNG أو WebP');
  const bmp = await createImageBitmap(file); const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
  const g = cv.getContext('2d'); if (!g) throw new Error('الجهاز مش بيدعم معالجة الصور'); g.drawImage(bmp, 0, 0, cv.width, cv.height); bmp.close?.();
  const blob: Blob = await new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('تعذّر تجهيز الصورة'))), 'image/jpeg', max <= 720 ? 0.7 : 0.8));
  const path = `${tenantId}/${folder}/${crypto.randomUUID()}.jpg`;
  const { error } = await db().storage.from('store-media').upload(path, blob, { contentType: 'image/jpeg', upsert: false });
  if (error) throw new Error(error.message.includes('row-level') ? 'مفيش صلاحية رفع (لصاحب الحساب الرئيسي بس)' : error.message);
  return db().storage.from('store-media').getPublicUrl(path).data.publicUrl;
};
/** زرار اختيار صورة من الجاهز/الكاميرا */
export function ImagePick({ tid, folder, label, onUrl, onError, max }: { tid: string; folder: string; label: string; onUrl: (u: string) => void; onError?: (m: string) => void; max?: number }) {
  const ref = useRef<HTMLInputElement>(null); const [busy, setBusy] = useState(false);
  const pick = async (f?: File) => { if (!f) return; setBusy(true); try { onUrl(await uploadImage(f, tid, folder, max)); } catch (e: any) { onError?.(e.message || 'فشل رفع الصورة'); } setBusy(false); if (ref.current) ref.current.value = ''; };
  return (<><input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => pick(e.target.files?.[0])} /><button type="button" disabled={busy} onClick={() => ref.current?.click()}>{busy ? 'جاري الرفع…' : label}</button></>);
}

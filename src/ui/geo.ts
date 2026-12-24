// تحديد الموقع بطريقة موثوقة: دقة عالية أولاً، وبعدها شبكة/Wi‑Fi لو الـ GPS مقفول، مع رسائل واضحة بالعربي.
export type Pos = { lat: number; lng: number; acc: number };
export type GeoFail = 'unsupported' | 'denied' | 'unavailable' | 'timeout' | 'insecure';
export const GEO_MSG: Record<GeoFail, string> = {
  unsupported: 'الجهاز أو المتصفح مش بيدعم تحديد الموقع. اضغط على الخريطة لتحديد المكان.',
  insecure: 'تحديد الموقع محتاج اتصال آمن (https). افتح الموقع من الرابط الرسمي.',
  denied: 'صلاحية الموقع مرفوضة. فعّلها من إعدادات المتصفح/التطبيق (الموقع ← السماح)، وبعدين جرّب تاني. أو اضغط على الخريطة لتحديد المكان.',
  unavailable: 'مش قادرين نوصل لإشارة الموقع. شغّل الـ GPS (الموقع) في الموبايل وجرّب تاني، أو اضغط على الخريطة.',
  timeout: 'استغرق وقت طويل. اتأكد إن الموقع (GPS) شغّال وجرّب تاني، أو اضغط على الخريطة.',
};
const once = (o: PositionOptions) => new Promise<GeolocationPosition>((res, rej) => navigator.geolocation.getCurrentPosition(res, rej, o));
export async function getPosition(): Promise<Pos> {
  if (!('geolocation' in navigator)) throw 'unsupported' as GeoFail;
  if (typeof isSecureContext === 'boolean' && !isSecureContext) throw 'insecure' as GeoFail;
  const code = (e: any): GeoFail => (e?.code === 1 ? 'denied' : e?.code === 3 ? 'timeout' : 'unavailable');
  try { const p = await once({ enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }); return { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }; }
  catch (e1: any) {
    if (e1?.code === 1) throw 'denied' as GeoFail;
    try { const p = await once({ enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 }); return { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }; }
    catch (e2: any) { throw code(e2); }
  }
}
export const geoError = (e: unknown): string => GEO_MSG[(typeof e === 'string' ? e : 'unavailable') as GeoFail] || GEO_MSG.unavailable;

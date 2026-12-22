export type BizType = 'retail' | 'pharmacy' | 'supermarket' | 'restaurant' | 'mall' | 'contracting' | 'health' | 'tourism' | 'service' | 'other';
export interface Activity { key: string; ar: string; en: string; group: string; biz: BizType }
export const ACTIVITY_GROUPS: { key: string; ar: string; en: string }[] = [
  { key: 'fashion', ar: 'ملابس وأحذية', en: 'Fashion' }, { key: 'food', ar: 'أكل وشرب', en: 'Food & drink' }, { key: 'grocery', ar: 'بقالة وسوبر ماركت', en: 'Grocery' }, { key: 'health', ar: 'صحة وجمال', en: 'Health & beauty' },
  { key: 'home', ar: 'منزل وأجهزة', en: 'Home & devices' }, { key: 'other_retail', ar: 'محلات أخرى', en: 'Other shops' }, { key: 'malls', ar: 'مولات', en: 'Malls' }, { key: 'medical', ar: 'مستشفيات وعيادات', en: 'Hospitals & clinics' }, { key: 'tourism', ar: 'سياحة وسفر', en: 'Tourism & travel' }, { key: 'services', ar: 'خدمات أخرى', en: 'Other services' }, { key: 'contracting', ar: 'مقاولات وإنشاءات', en: 'Contracting' },
];
export const ACTIVITIES: Activity[] = [
  { key: 'clothes', ar: 'محل ملابس', en: 'Clothing', group: 'fashion', biz: 'retail' }, { key: 'shoes', ar: 'محل أحذية', en: 'Shoes', group: 'fashion', biz: 'retail' }, { key: 'clothes_shoes', ar: 'ملابس وأحذية معاً', en: 'Clothing & shoes', group: 'fashion', biz: 'retail' },
  { key: 'bags_acc', ar: 'شنط وإكسسوارات', en: 'Bags & accessories', group: 'fashion', biz: 'retail' }, { key: 'jewelry', ar: 'مجوهرات وذهب', en: 'Jewelry', group: 'fashion', biz: 'retail' }, { key: 'kids_wear', ar: 'ملابس أطفال ولعب', en: 'Kids wear & toys', group: 'fashion', biz: 'retail' },
  { key: 'restaurant', ar: 'مطعم', en: 'Restaurant', group: 'food', biz: 'restaurant' }, { key: 'cafe', ar: 'كافيه', en: 'Café', group: 'food', biz: 'restaurant' }, { key: 'fast_food', ar: 'وجبات سريعة', en: 'Fast food', group: 'food', biz: 'restaurant' }, { key: 'cloud_kitchen', ar: 'مطبخ سحابي (توصيل فقط)', en: 'Cloud kitchen', group: 'food', biz: 'restaurant' },
  { key: 'bakery', ar: 'مخبز وحلويات', en: 'Bakery & sweets', group: 'food', biz: 'retail' }, { key: 'butcher', ar: 'جزارة ولحوم وفراخ', en: 'Butcher', group: 'food', biz: 'retail' },
  { key: 'supermarket', ar: 'سوبر ماركت / هايبر', en: 'Supermarket', group: 'grocery', biz: 'supermarket' }, { key: 'grocery', ar: 'بقالة', en: 'Grocery', group: 'grocery', biz: 'supermarket' }, { key: 'wholesale', ar: 'جملة وتوزيع', en: 'Wholesale', group: 'grocery', biz: 'retail' },
  { key: 'pharmacy', ar: 'صيدلية', en: 'Pharmacy', group: 'health', biz: 'pharmacy' }, { key: 'cosmetics', ar: 'مستحضرات تجميل وعطور', en: 'Cosmetics & perfume', group: 'health', biz: 'retail' }, { key: 'optics', ar: 'نظارات وبصريات', en: 'Optics', group: 'health', biz: 'retail' },
  { key: 'electronics', ar: 'إلكترونيات وأجهزة كهربائية', en: 'Electronics', group: 'home', biz: 'retail' }, { key: 'mobiles', ar: 'موبايلات وإكسسواراتها', en: 'Mobile phones', group: 'home', biz: 'retail' }, { key: 'furniture', ar: 'أثاث ومفروشات', en: 'Furniture', group: 'home', biz: 'retail' }, { key: 'hardware', ar: 'أدوات صحية وبويات وعدد', en: 'Hardware & tools', group: 'home', biz: 'retail' },
  { key: 'books', ar: 'مكتبة وأدوات مكتبية', en: 'Books & stationery', group: 'other_retail', biz: 'retail' }, { key: 'auto_parts', ar: 'قطع غيار سيارات', en: 'Auto parts', group: 'other_retail', biz: 'retail' }, { key: 'pets', ar: 'مستلزمات حيوانات', en: 'Pet shop', group: 'other_retail', biz: 'retail' }, { key: 'general_shop', ar: 'محل متنوع / آخر', en: 'General shop', group: 'other_retail', biz: 'retail' },
  { key: 'mall', ar: 'مول (إدارة محلات)', en: 'Mall', group: 'malls', biz: 'mall' },
  { key: 'contracting', ar: 'شركة مقاولات / معمار', en: 'Contracting company', group: 'contracting', biz: 'contracting' },
  { key: 'hospital', ar: 'مستشفى', en: 'Hospital', group: 'medical', biz: 'health' }, { key: 'clinic', ar: 'عيادة / مركز طبي', en: 'Clinic / medical center', group: 'medical', biz: 'health' }, { key: 'lab', ar: 'معمل تحاليل / أشعة', en: 'Lab / radiology', group: 'medical', biz: 'health' }, { key: 'dental', ar: 'عيادة أسنان', en: 'Dental clinic', group: 'medical', biz: 'health' },
  { key: 'travel_agency', ar: 'شركة سياحة وسفر', en: 'Travel agency', group: 'tourism', biz: 'tourism' }, { key: 'hotel', ar: 'فندق / منتجع', en: 'Hotel / resort', group: 'tourism', biz: 'tourism' }, { key: 'tour_guide', ar: 'رحلات ومرشدين', en: 'Tours & guides', group: 'tourism', biz: 'tourism' },
  { key: 'salon', ar: 'صالون / سبا / جيم', en: 'Salon / spa / gym', group: 'services', biz: 'service' }, { key: 'edu_center', ar: 'سنتر تعليمي / حضانة', en: 'Education center', group: 'services', biz: 'service' }, { key: 'car_service', ar: 'ورشة / غسيل سيارات', en: 'Car service', group: 'services', biz: 'service' }, { key: 'other_service', ar: 'خدمة أخرى', en: 'Other service', group: 'services', biz: 'service' },
];
const PRIORITY: BizType[] = ['restaurant', 'contracting', 'health', 'tourism', 'service', 'mall', 'pharmacy', 'supermarket', 'retail', 'other'];
/** النوع الأساسي للشركة من الأنشطة المختارة (الأعلى أولوية بيكسب؛ المطعم/المقاولات بيفتحوا شاشاتهم) */
export const businessTypeFor = (keys: string[]): BizType => { const t = keys.map((k) => ACTIVITIES.find((a) => a.key === k)?.biz).filter(Boolean) as BizType[]; return t.length ? PRIORITY.find((p) => t.includes(p)) || 'retail' : 'other'; };
export const activityName = (key: string, lang: 'ar' | 'en'): string => { const a = ACTIVITIES.find((x) => x.key === key); return a ? a[lang] : key; };

/** تصنيف الدليل العام (اللي الزائر بيشوفه) */
export type PubCategory = 'restaurant' | 'shop' | 'mall' | 'pharmacy' | 'health' | 'tourism' | 'other';
export const PUB_CATEGORIES: { key: PubCategory; ar: string; en: string; icon: string }[] = [
  { key: 'restaurant', ar: 'مطاعم وكافيهات', en: 'Restaurants & cafés', icon: '🍽️' }, { key: 'shop', ar: 'محلات', en: 'Shops', icon: '🛍️' }, { key: 'mall', ar: 'مولات', en: 'Malls', icon: '🏬' },
  { key: 'pharmacy', ar: 'صيدليات', en: 'Pharmacies', icon: '💊' }, { key: 'health', ar: 'مستشفيات وعيادات', en: 'Hospitals & clinics', icon: '🏥' }, { key: 'tourism', ar: 'سياحة وسفر', en: 'Tourism & travel', icon: '✈️' }, { key: 'other', ar: 'خدمات أخرى', en: 'Other services', icon: '🧰' },
];
export const pubCategoryFor = (biz: string): PubCategory => biz === 'restaurant' ? 'restaurant' : biz === 'mall' ? 'mall' : biz === 'pharmacy' ? 'pharmacy' : biz === 'health' ? 'health' : biz === 'tourism' ? 'tourism' : biz === 'retail' || biz === 'supermarket' ? 'shop' : 'other';
/** أقسام المحلات للزائر (مجموعات الأنشطة) */
export const SHOP_SUBS = ACTIVITY_GROUPS.filter((g) => ['fashion', 'grocery', 'health', 'home', 'other_retail'].includes(g.key));
/** مسافة بالكيلومتر بين نقطتين (هافرساين) */
export const distKm = (a: { lat: number; lng: number }, b: { lat: number; lng: number }): number => { const r = (d: number) => d * Math.PI / 180; const x = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2; return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, x))); };
export const fmtKm = (k: number | null | undefined): string => k == null ? '' : k < 1 ? `${Math.round(k * 1000)} م` : `${k.toFixed(1)} كم`;

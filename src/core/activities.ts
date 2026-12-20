export type BizType = 'retail' | 'pharmacy' | 'supermarket' | 'restaurant' | 'mall' | 'contracting' | 'other';
export interface Activity { key: string; ar: string; en: string; group: string; biz: BizType }
export const ACTIVITY_GROUPS: { key: string; ar: string; en: string }[] = [
  { key: 'fashion', ar: 'ملابس وأحذية', en: 'Fashion' }, { key: 'food', ar: 'أكل وشرب', en: 'Food & drink' }, { key: 'grocery', ar: 'بقالة وسوبر ماركت', en: 'Grocery' }, { key: 'health', ar: 'صحة وجمال', en: 'Health & beauty' },
  { key: 'home', ar: 'منزل وأجهزة', en: 'Home & devices' }, { key: 'other_retail', ar: 'محلات أخرى', en: 'Other shops' }, { key: 'malls', ar: 'مولات', en: 'Malls' }, { key: 'contracting', ar: 'مقاولات وإنشاءات', en: 'Contracting' },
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
];
const PRIORITY: BizType[] = ['restaurant', 'contracting', 'mall', 'pharmacy', 'supermarket', 'retail', 'other'];
/** النوع الأساسي للشركة من الأنشطة المختارة (الأعلى أولوية بيكسب؛ المطعم/المقاولات بيفتحوا شاشاتهم) */
export const businessTypeFor = (keys: string[]): BizType => { const t = keys.map((k) => ACTIVITIES.find((a) => a.key === k)?.biz).filter(Boolean) as BizType[]; return t.length ? PRIORITY.find((p) => t.includes(p)) || 'retail' : 'other'; };
export const activityName = (key: string, lang: 'ar' | 'en'): string => { const a = ACTIVITIES.find((x) => x.key === key); return a ? a[lang] : key; };

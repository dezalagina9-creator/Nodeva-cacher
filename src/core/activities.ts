export type BizType = 'retail' | 'pharmacy' | 'supermarket' | 'restaurant' | 'mall' | 'contracting' | 'health' | 'tourism' | 'service' | 'other';
export interface Activity { key: string; ar: string; en: string; group: string; biz: BizType }
export const ACTIVITY_GROUPS: { key: string; ar: string; en: string }[] = [
  { key: 'fashion', ar: 'ملابس وأحذية', en: 'Fashion' }, { key: 'food', ar: 'أكل وشرب', en: 'Food & drink' }, { key: 'grocery', ar: 'بقالة وسوبر ماركت', en: 'Grocery' }, { key: 'health', ar: 'صحة وجمال', en: 'Health & beauty' },
  { key: 'home', ar: 'منزل وأجهزة', en: 'Home & devices' }, { key: 'other_retail', ar: 'محلات أخرى', en: 'Other shops' }, { key: 'showrooms', ar: 'معارض', en: 'Showrooms' }, { key: 'malls', ar: 'مولات', en: 'Malls' }, { key: 'supplies', ar: 'توريدات وإنشاءات وحرف', en: 'Supplies & construction' }, { key: 'offices', ar: 'شركات ومكاتب', en: 'Companies & offices' }, { key: 'workshops', ar: 'ورش وصيانة وخدمات يومية', en: 'Workshops & daily services' }, { key: 'education', ar: 'تعليم وتدريب', en: 'Education & training' }, { key: 'medical', ar: 'مستشفيات وعيادات', en: 'Hospitals & clinics' }, { key: 'tourism', ar: 'سياحة وسفر', en: 'Tourism & travel' }, { key: 'services', ar: 'خدمات أخرى', en: 'Other services' }, { key: 'contracting', ar: 'مقاولات وإنشاءات', en: 'Contracting' },
];
export const ACTIVITIES: Activity[] = [
  { key: 'clothes', ar: 'محل ملابس', en: 'Clothing', group: 'fashion', biz: 'retail' }, { key: 'shoes', ar: 'محل أحذية', en: 'Shoes', group: 'fashion', biz: 'retail' }, { key: 'clothes_shoes', ar: 'ملابس وأحذية معاً', en: 'Clothing & shoes', group: 'fashion', biz: 'retail' },
  { key: 'bags_acc', ar: 'شنط وإكسسوارات', en: 'Bags & accessories', group: 'fashion', biz: 'retail' }, { key: 'jewelry', ar: 'مجوهرات وذهب', en: 'Jewelry', group: 'fashion', biz: 'retail' }, { key: 'kids_wear', ar: 'ملابس أطفال ولعب', en: 'Kids wear & toys', group: 'fashion', biz: 'retail' },
  { key: 'restaurant', ar: 'مطعم', en: 'Restaurant', group: 'food', biz: 'restaurant' }, { key: 'cafe', ar: 'كافيه', en: 'Café', group: 'food', biz: 'restaurant' }, { key: 'fast_food', ar: 'وجبات سريعة', en: 'Fast food', group: 'food', biz: 'restaurant' }, { key: 'cloud_kitchen', ar: 'مطبخ سحابي (توصيل فقط)', en: 'Cloud kitchen', group: 'food', biz: 'restaurant' },
  { key: 'bakery', ar: 'مخبز وحلويات', en: 'Bakery & sweets', group: 'food', biz: 'retail' }, { key: 'butcher', ar: 'جزارة ولحوم وفراخ', en: 'Butcher', group: 'food', biz: 'retail' },
  { key: 'supermarket', ar: 'سوبر ماركت / هايبر', en: 'Supermarket', group: 'grocery', biz: 'supermarket' }, { key: 'grocery', ar: 'بقالة', en: 'Grocery', group: 'grocery', biz: 'supermarket' }, { key: 'wholesale', ar: 'جملة وتوزيع', en: 'Wholesale', group: 'grocery', biz: 'retail' },
  { key: 'pharmacy', ar: 'صيدلية', en: 'Pharmacy', group: 'health', biz: 'pharmacy' }, { key: 'cosmetics', ar: 'مستحضرات تجميل وعطور', en: 'Cosmetics & perfume', group: 'health', biz: 'retail' }, { key: 'optics', ar: 'نظارات وبصريات', en: 'Optics', group: 'health', biz: 'retail' },
  { key: 'electronics', ar: 'إلكترونيات وأجهزة كهربائية', en: 'Electronics', group: 'home', biz: 'retail' }, { key: 'mobiles', ar: 'موبايلات وإكسسواراتها', en: 'Mobile phones', group: 'home', biz: 'retail' }, { key: 'furniture', ar: 'أثاث ومفروشات', en: 'Furniture', group: 'home', biz: 'retail' }, { key: 'hardware', ar: 'أدوات صحية وبويات وعدد', en: 'Hardware & tools', group: 'home', biz: 'retail' },
  { key: 'books', ar: 'مكتبة وأدوات مكتبية', en: 'Books & stationery', group: 'other_retail', biz: 'retail' }, { key: 'auto_parts', ar: 'قطع غيار سيارات وموتوسيكلات', en: 'Auto parts', group: 'other_retail', biz: 'retail' }, { key: 'pets', ar: 'مستلزمات حيوانات', en: 'Pet shop', group: 'other_retail', biz: 'retail' }, { key: 'general_shop', ar: 'محل متنوع / آخر', en: 'General shop', group: 'other_retail', biz: 'retail' },
  { key: 'mall', ar: 'مول (إدارة محلات)', en: 'Mall', group: 'malls', biz: 'mall' },
  { key: 'contracting', ar: 'شركة مقاولات / معمار', en: 'Contracting company', group: 'contracting', biz: 'contracting' },
  { key: 'spices', ar: 'محل عطارة وتوابل وياميش', en: 'Spices & dried fruits', group: 'grocery', biz: 'retail' },
  { key: 'greengrocer', ar: 'خضروات وفاكهة', en: 'Fruit & vegetables', group: 'grocery', biz: 'retail' },
  { key: 'fishmonger', ar: 'أسماك ومأكولات بحرية (بيع)', en: 'Fish market', group: 'food', biz: 'retail' },
  { key: 'gifts_toys', ar: 'إكسسوارات وهدايا ولعب أطفال', en: 'Gifts & toys', group: 'fashion', biz: 'retail' },
  { key: 'computers', ar: 'كمبيوتر ولاب توب وشبكات', en: 'Computers & networking', group: 'home', biz: 'retail' },
  { key: 'household', ar: 'أدوات منزلية ورفايع وبلاستيكات', en: 'Household items', group: 'home', biz: 'retail' },
  { key: 'watches', ar: 'ساعات', en: 'Watches', group: 'fashion', biz: 'retail' },
  { key: 'medical_supplies', ar: 'مستلزمات طبية', en: 'Medical supplies', group: 'health', biz: 'retail' },
  { key: 'industrial', ar: 'توريدات صناعية وهندسية وقطع غيار ماكينات', en: 'Industrial supplies', group: 'supplies', biz: 'retail' },
  { key: 'plumbing', ar: 'أدوات صحية وسباكة', en: 'Plumbing supplies', group: 'supplies', biz: 'retail' },
  { key: 'lighting', ar: 'محل أدوات كهرباء (أسلاك، مفاتيح، فيش، لمبات، قواطع)', en: 'Electrical supplies (wires, switches, sockets, bulbs, breakers)', group: 'supplies', biz: 'retail' },
  { key: 'building_mat', ar: 'مواد بناء (أسمنت، حديد، طوب، جبس)', en: 'Building materials', group: 'supplies', biz: 'retail' },
  { key: 'ceramics', ar: 'سيراميك وبورسلين ورخام وجرانيت', en: 'Tiles & marble', group: 'supplies', biz: 'retail' },
  { key: 'wood', ar: 'أخشاب ومستلزمات نجارة ومطابخ', en: 'Wood & carpentry supplies', group: 'supplies', biz: 'retail' },
  { key: 'glass', ar: 'زجاج ومرايات وألوميتال', en: 'Glass & aluminium', group: 'supplies', biz: 'retail' },
  { key: 'tires_oils', ar: 'كاوتش وبطاريات وزيوت سيارات', en: 'Tires, batteries & oils', group: 'supplies', biz: 'retail' },
  { key: 'agri', ar: 'مستلزمات زراعية وأسمدة وأعلاف', en: 'Agricultural supplies', group: 'supplies', biz: 'retail' },
  { key: 'oriental_grill', ar: 'مطعم مأكولات شرقية ومشويات', en: 'Oriental grill', group: 'food', biz: 'restaurant' },
  { key: 'koshary', ar: 'كشري وفول وطعمية ومأكولات شعبية', en: 'Koshary & street food', group: 'food', biz: 'restaurant' },
  { key: 'seafood_rest', ar: 'مطعم أسماك ومأكولات بحرية', en: 'Seafood restaurant', group: 'food', biz: 'restaurant' },
  { key: 'juice_icecream', ar: 'عصائر وآيس كريم', en: 'Juice & ice cream', group: 'food', biz: 'restaurant' },
  { key: 'roastery', ar: 'محمصة بن ومكسرات وتسالي', en: 'Coffee & nuts roastery', group: 'food', biz: 'retail' },
  { key: 'event_hall', ar: 'قاعة أفراح ومناسبات وتنظيم حفلات', en: 'Event hall', group: 'tourism', biz: 'service' },
  { key: 'physio', ar: 'علاج طبيعي وتأهيل', en: 'Physiotherapy', group: 'medical', biz: 'health' },
  { key: 'beauty_center', ar: 'تجميل وليزر وعناية بالبشرة', en: 'Beauty & laser center', group: 'medical', biz: 'health' },
  { key: 'import_export', ar: 'استيراد وتصدير وتخليص جمركي', en: 'Import / export & customs', group: 'offices', biz: 'service' },
  { key: 'real_estate', ar: 'استثمار عقاري', en: 'Real estate', group: 'offices', biz: 'service' },
  { key: 'engineering_office', ar: 'استشارات هندسية وتصميم داخلي', en: 'Engineering & interior design', group: 'offices', biz: 'service' },
  { key: 'law_office', ar: 'مكتب محاماة واستشارات قانونية', en: 'Law office', group: 'offices', biz: 'service' },
  { key: 'accounting_office', ar: 'محاسبة ومراجعة وضرائب', en: 'Accounting office', group: 'offices', biz: 'service' },
  { key: 'shipping', ar: 'شحن وتوصيل ونقل بري', en: 'Shipping & logistics', group: 'offices', biz: 'service' },
  { key: 'advertising', ar: 'دعاية وإعلان وتسويق إلكتروني', en: 'Advertising & marketing', group: 'offices', biz: 'service' },
  { key: 'software', ar: 'برمجيات وتكنولوجيا معلومات', en: 'Software & IT', group: 'offices', biz: 'service' },
  { key: 'finance_co', ar: 'صرافة وتمويل متناهي الصغر', en: 'Exchange & microfinance', group: 'offices', biz: 'service' },
  { key: 'insurance', ar: 'مكتب تأمينات', en: 'Insurance office', group: 'offices', biz: 'service' },
  { key: 'car_repair', ar: 'صيانة سيارات (ميكانيكا، كهرباء، سمكرة، دوكو)', en: 'Car repair', group: 'workshops', biz: 'service' },
  { key: 'car_wash', ar: 'غسيل سيارات وتلميع', en: 'Car wash', group: 'workshops', biz: 'service' },
  { key: 'dry_clean', ar: 'مغسلة ملابس (دراي كلين)', en: 'Dry cleaning', group: 'workshops', biz: 'service' },
  { key: 'barber', ar: 'صالون حلاقة / كوافير', en: 'Barber / hair salon', group: 'workshops', biz: 'service' },
  { key: 'gym', ar: 'جيم ونادي رياضي وسبا', en: 'Gym & spa', group: 'workshops', biz: 'service' },
  { key: 'metalwork', ar: 'ورشة حدادة ولحام وخراطة', en: 'Metalwork shop', group: 'workshops', biz: 'service' },
  { key: 'carpentry', ar: 'ورشة نجارة وتصنيع أثاث', en: 'Carpentry workshop', group: 'workshops', biz: 'service' },
  { key: 'print_shop', ar: 'مطبعة وتصوير مستندات', en: 'Print shop', group: 'workshops', biz: 'service' },
  { key: 'photo_studio', ar: 'استوديو تصوير فوتوغرافي وفيديو', en: 'Photo / video studio', group: 'workshops', biz: 'service' },
  { key: 'nursery', ar: 'حضانة أطفال', en: 'Nursery', group: 'education', biz: 'service' },
  { key: 'school', ar: 'مدرسة خاصة أو دولية', en: 'School', group: 'education', biz: 'service' },
  { key: 'tutoring', ar: 'سنتر دروس وتقوية', en: 'Tutoring center', group: 'education', biz: 'service' },
  { key: 'academy', ar: 'أكاديمية تدريب وكورسات ولغات', en: 'Training academy', group: 'education', biz: 'service' },
  { key: 'hospital', ar: 'مستشفى', en: 'Hospital', group: 'medical', biz: 'health' }, { key: 'clinic', ar: 'عيادة / مركز طبي', en: 'Clinic / medical center', group: 'medical', biz: 'health' }, { key: 'lab', ar: 'معمل تحاليل / أشعة', en: 'Lab / radiology', group: 'medical', biz: 'health' }, { key: 'dental', ar: 'عيادة أسنان', en: 'Dental clinic', group: 'medical', biz: 'health' },
  { key: 'travel_agency', ar: 'شركة سياحة وسفر', en: 'Travel agency', group: 'tourism', biz: 'tourism' }, { key: 'hotel', ar: 'فندق / منتجع / شقق فندقية', en: 'Hotel / resort', group: 'tourism', biz: 'tourism' }, { key: 'tour_guide', ar: 'رحلات ومرشدين', en: 'Tours & guides', group: 'tourism', biz: 'tourism' },
  { key: 'salon', ar: 'صالون / سبا / جيم', en: 'Salon / spa / gym', group: 'services', biz: 'service' }, { key: 'edu_center', ar: 'سنتر تعليمي / حضانة', en: 'Education center', group: 'services', biz: 'service' }, { key: 'car_service', ar: 'ورشة / غسيل سيارات', en: 'Car service', group: 'services', biz: 'service' }, { key: 'other_service', ar: 'خدمة أخرى', en: 'Other service', group: 'services', biz: 'service' },
  { key: 'car_showroom', ar: 'معرض سيارات', en: 'Car showroom', group: 'showrooms', biz: 'retail' },
  { key: 'motorcycles', ar: 'معرض موتوسيكلات وتوكتوك', en: 'Motorcycle showroom', group: 'showrooms', biz: 'retail' },
  { key: 'kitchen_showroom', ar: 'معرض مطابخ ودريسنج', en: 'Kitchen showroom', group: 'showrooms', biz: 'retail' },
  { key: 'furniture_showroom', ar: 'معرض موبيليا وأثاث وأنتريهات وغرف نوم', en: 'Furniture showroom', group: 'showrooms', biz: 'retail' },
  { key: 'phone_repair', ar: 'صيانة موبايلات وأجهزة', en: 'Phone & device repair', group: 'workshops', biz: 'service' },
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
export const SHOP_SUBS = ACTIVITY_GROUPS.filter((g) => ['fashion', 'grocery', 'health', 'home', 'other_retail', 'supplies'].includes(g.key));
/** مسافة بالكيلومتر بين نقطتين (هافرساين) */
export const distKm = (a: { lat: number; lng: number }, b: { lat: number; lng: number }): number => { const r = (d: number) => d * Math.PI / 180; const x = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2; return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, x))); };
export const fmtKm = (k: number | null | undefined): string => k == null ? '' : k < 1 ? `${Math.round(k * 1000)} م` : `${k.toFixed(1)} كم`;

const norm = (x: string): string => x.toLowerCase().replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim();
/** كلمات بديلة يكتبها الناس (عامية/مرادفات) لكل نشاط */
const SYN: Record<string, string> = {
  mobiles: 'موبايل موبايلات تليفون تليفونات جوال هاتف فون ايفون سامسونج mobile phone', phone_repair: 'صيانه موبايل تصليح موبايل سمكره موبايل شاشه موبايل', clothes: 'هدوم ملابس لبس بنطلون قميص فستان تيشيرت clothes', shoes: 'جزم حذيه احذيه كوتشي شبشب صندل shoes',
  furniture_showroom: 'موبيليا اثاث انتريه انتريهات صالون غرف نوم غرفه نوم سفره ركنه ركنات اوض معرض موبيليا furniture', furniture: 'موبيليا اثاث انتريه غرف نوم', kitchen_showroom: 'مطبخ مطابخ دريسنج المنيوم kitchen',
  auto_parts: 'قطع غيار سيارات عربيات عربيه موتوسيكل موتور اكسسوارات سيارات spare parts', barber: 'حلاق حلاقه كوافير صالون شعر قص barber', salon: 'صالون كوافير حلاقه سبا', car_showroom: 'معرض سيارات عربيات سياره مستعمل زيرو car', motorcycles: 'موتوسيكل موتوسيكلات توكتوك دراجه', lighting: 'كهرباء كهربائيه اسلاك مفاتيح فيش لمبات قواطع انارة', electronics: 'اجهزه كهربائيه تلاجه غساله بوتجاز تلفزيون شاشه', pharmacy: 'صيدليه دوا ادويه', supermarket: 'سوبر ماركت هايبر بقاله', grocery: 'بقاله بقال', furniture: 'اثاث موبيليا غرف نوم انترية', furniture_showroom: 'معرض اثاث موبيليا غرف نوم انترية', kitchen_showroom: 'مطابخ دريسنج', juice_icecream: 'ايس كريم جيلاتي عصير عصاير', bakery: 'مخبز حلويات كيك فرن عيش', butcher: 'جزار لحمه فراخ', cosmetics: 'مكياج عطور تجميل عطاره', gifts_toys: 'هدايا العاب لعب اطفال اكسسوارات', computers: 'كمبيوتر لاب توب لابتوب شبكات', books: 'مكتبه ادوات مكتبيه كراسات', hotel: 'فندق منتجع شقق فندقيه اقامه غرف', gym: 'جيم نادي رياضي سبا' };
export interface ActHit extends Activity { score: number }
/** بحث ذكي عن الأنشطة بالاسم أو بالكلمات البديلة (محل موبايل ← موبايلات + صيانة موبايل) */
export const searchActivities = (q: string, limit = 12): ActHit[] => {
  const n = norm(q).replace(/^(محل|محلات|معرض|شركه|مكتب|ورشه)\s+/, ''); if (n.length < 2) return [];
  const toks = n.split(' ').filter((t) => t.length > 1);
  return ACTIVITIES.map((a) => { const hay = norm(a.ar + ' ' + a.en + ' ' + (SYN[a.key] || '')); let sc = 0; if (hay.includes(n)) sc += 10; for (const t of toks) if (hay.includes(t)) sc += 3; if (norm(a.ar).startsWith(n)) sc += 5; return { ...a, score: sc }; }).filter((a) => a.score > 0).sort((a, b) => b.score - a.score).slice(0, limit);
};
const SERVICE_SHOPS = ['barber', 'salon', 'beauty_center', 'car_wash', 'dry_clean', 'print_shop', 'photo_studio', 'gym', 'phone_repair', 'car_repair'];
/** بطاقات «المحلات» للزائر: كل أنواع المحلات والمعارض والمحلات الخدمية، مجمّعة بالقسم */
export const shopCards = (): { group: { key: string; ar: string; en: string }; acts: Activity[] }[] => {
  const ok = (a: Activity) => a.biz === 'retail' || a.biz === 'supermarket' || SERVICE_SHOPS.includes(a.key);
  const gk = ['fashion', 'grocery', 'food', 'health', 'home', 'showrooms', 'other_retail', 'supplies', 'workshops'];
  return gk.map((k) => ({ group: ACTIVITY_GROUPS.find((g) => g.key === k)!, acts: ACTIVITIES.filter((a) => a.group === k && ok(a)) })).filter((x) => x.group && x.acts.length);
};

/** أقسام الدليل العامة (متقاطعة): كل قسم جواه بطاقات فرعية، وكل بطاقة فرعية مجموعة أنشطة. كل نشاط في بطاقة واحدة بالظبط. */
export interface DirSub { key: string; ar: string; en: string; icon: string; acts: string[] }
export interface DirSection { key: string; ar: string; en: string; icon: string; tone: string; subs: DirSub[] }
export const DIR_SECTIONS: DirSection[] = [
  { key: 'food', ar: 'مطاعم وأكل', en: 'Food & dining', icon: 'utensils', tone: '#c2410c', subs: [
    { key: 'restaurants', ar: 'مطاعم', en: 'Restaurants', icon: 'utensils', acts: ['restaurant', 'oriental_grill', 'koshary', 'seafood_rest', 'fast_food', 'cloud_kitchen'] },
    { key: 'cafes', ar: 'كافيهات وعصائر وآيس كريم', en: 'Cafés & juice', icon: 'coffee', acts: ['cafe', 'juice_icecream'] },
    { key: 'bakery', ar: 'مخابز وحلويات ومحمصات', en: 'Bakeries & sweets', icon: 'cake', acts: ['bakery', 'roastery'] },
    { key: 'meat', ar: 'لحوم وأسماك', en: 'Meat & fish', icon: 'fish', acts: ['butcher', 'fishmonger'] } ] },
  { key: 'shopping', ar: 'تسوق', en: 'Shopping', icon: 'bag', tone: '#6d28d9', subs: [
    { key: 'fashion', ar: 'ملابس وأحذية', en: 'Fashion', icon: 'shirt', acts: ['clothes', 'shoes', 'clothes_shoes', 'kids_wear'] },
    { key: 'accessories', ar: 'شنط وساعات ومجوهرات وهدايا', en: 'Accessories & gifts', icon: 'gem', acts: ['bags_acc', 'jewelry', 'watches', 'gifts_toys'] },
    { key: 'tech', ar: 'موبايلات وإلكترونيات وكمبيوتر', en: 'Phones & electronics', icon: 'phone', acts: ['mobiles', 'electronics', 'computers'] },
    { key: 'home', ar: 'أثاث وأدوات منزلية', en: 'Home & furniture', icon: 'sofa', acts: ['furniture', 'household', 'hardware'] },
    { key: 'grocery', ar: 'سوبر ماركت وبقالة وخضار', en: 'Grocery', icon: 'basket', acts: ['supermarket', 'grocery', 'greengrocer', 'spices', 'wholesale'] },
    { key: 'cosmetics', ar: 'مستحضرات تجميل وعطور', en: 'Cosmetics', icon: 'heart', acts: ['cosmetics'] },
    { key: 'other', ar: 'مكتبات وحيوانات أليفة ومحلات متنوعة', en: 'Books, pets & more', icon: 'book', acts: ['books', 'pets', 'general_shop'] } ] },
  { key: 'medical', ar: 'طبي وصحة', en: 'Medical', icon: 'steth', tone: '#0f766e', subs: [
    { key: 'pharmacy', ar: 'صيدليات', en: 'Pharmacies', icon: 'pill', acts: ['pharmacy'] },
    { key: 'clinics', ar: 'مستشفيات وعيادات وأسنان', en: 'Hospitals & clinics', icon: 'hospital', acts: ['hospital', 'clinic', 'dental'] },
    { key: 'labs', ar: 'معامل تحاليل وأشعة', en: 'Labs & imaging', icon: 'flask', acts: ['lab'] },
    { key: 'physio', ar: 'علاج طبيعي وتأهيل', en: 'Physiotherapy', icon: 'heart', acts: ['physio'] },
    { key: 'optics', ar: 'نظارات ومستلزمات طبية', en: 'Optics & supplies', icon: 'glasses', acts: ['optics', 'medical_supplies'] } ] },
  { key: 'beauty', ar: 'عناية وجمال', en: 'Beauty & care', icon: 'scissors', tone: '#be185d', subs: [
    { key: 'salons', ar: 'حلاقة وكوافير وسبا', en: 'Salons & spa', icon: 'scissors', acts: ['barber', 'salon'] },
    { key: 'beautycenter', ar: 'مراكز تجميل وليزر', en: 'Beauty centers', icon: 'heart', acts: ['beauty_center'] } ] },
  { key: 'travel', ar: 'سياحة وسفر', en: 'Travel & tourism', icon: 'plane', tone: '#1d4ed8', subs: [
    { key: 'hotels', ar: 'فنادق ومنتجعات وشقق', en: 'Hotels & resorts', icon: 'bed', acts: ['hotel'] },
    { key: 'agencies', ar: 'شركات سياحة ورحلات', en: 'Travel agencies & tours', icon: 'plane', acts: ['travel_agency', 'tour_guide'] } ] },
  { key: 'fun', ar: 'ترفيه ومناسبات', en: 'Fun & events', icon: 'calendar', tone: '#7e22ce', subs: [
    { key: 'halls', ar: 'قاعات أفراح ومناسبات', en: 'Event halls', icon: 'calendar', acts: ['event_hall'] },
    { key: 'sport', ar: 'جيم ونوادي رياضية', en: 'Gyms & clubs', icon: 'dumbbell', acts: ['gym'] },
    { key: 'photo', ar: 'استوديو تصوير', en: 'Photo studios', icon: 'camera', acts: ['photo_studio'] } ] },
  { key: 'cars', ar: 'سيارات', en: 'Cars', icon: 'car', tone: '#334155', subs: [
    { key: 'carshow', ar: 'معارض سيارات وموتوسيكلات', en: 'Car & bike showrooms', icon: 'car', acts: ['car_showroom', 'motorcycles'] },
    { key: 'parts', ar: 'قطع غيار وكاوتش وزيوت', en: 'Parts & tires', icon: 'wrench', acts: ['auto_parts', 'tires_oils'] },
    { key: 'carfix', ar: 'صيانة وغسيل سيارات', en: 'Repair & wash', icon: 'wrench', acts: ['car_repair', 'car_wash', 'car_service'] } ] },
  { key: 'malls', ar: 'مولات ومعارض', en: 'Malls & showrooms', icon: 'building', tone: '#0e7490', subs: [
    { key: 'mall', ar: 'مولات', en: 'Malls', icon: 'building', acts: ['mall'] },
    { key: 'showrooms', ar: 'معارض موبيليا ومطابخ', en: 'Furniture showrooms', icon: 'sofa', acts: ['furniture_showroom', 'kitchen_showroom'] } ] },
  { key: 'build', ar: 'بناء ومقاولات', en: 'Construction', icon: 'hardhat', tone: '#b45309', subs: [
    { key: 'contracting', ar: 'شركات مقاولات', en: 'Contractors', icon: 'hardhat', acts: ['contracting'] },
    { key: 'materials', ar: 'مواد بناء وسباكة وكهرباء وسيراميك', en: 'Building materials', icon: 'package', acts: ['building_mat', 'plumbing', 'lighting', 'ceramics', 'wood', 'glass'] },
    { key: 'industrial', ar: 'توريدات صناعية وزراعية', en: 'Industrial & agri', icon: 'package', acts: ['industrial', 'agri'] },
    { key: 'crafts', ar: 'ورش حدادة ونجارة', en: 'Workshops', icon: 'wrench', acts: ['metalwork', 'carpentry'] } ] },
  { key: 'edu', ar: 'تعليم وتدريب', en: 'Education', icon: 'cap', tone: '#0369a1', subs: [
    { key: 'schools', ar: 'حضانات ومدارس', en: 'Nurseries & schools', icon: 'cap', acts: ['nursery', 'school', 'edu_center'] },
    { key: 'centers', ar: 'سناتر دروس وأكاديميات', en: 'Tutoring & academies', icon: 'book', acts: ['tutoring', 'academy'] } ] },
  { key: 'services', ar: 'خدمات', en: 'Services', icon: 'wrench', tone: '#475569', subs: [
    { key: 'phonefix', ar: 'صيانة موبايلات وأجهزة', en: 'Device repair', icon: 'phone', acts: ['phone_repair'] },
    { key: 'laundry', ar: 'مغاسل ملابس', en: 'Laundry', icon: 'shirt', acts: ['dry_clean'] },
    { key: 'print', ar: 'مطابع وتصوير مستندات', en: 'Printing', icon: 'printer', acts: ['print_shop'] },
    { key: 'ship', ar: 'شحن وتوصيل', en: 'Shipping', icon: 'truck', acts: ['shipping'] },
    { key: 'other', ar: 'خدمات أخرى', en: 'Other services', icon: 'grid', acts: ['other_service'] } ] },
  { key: 'offices', ar: 'شركات ومكاتب', en: 'Companies & offices', icon: 'briefcase', tone: '#1e293b', subs: [
    { key: 'legal', ar: 'محاماة ومحاسبة وتأمينات', en: 'Legal & accounting', icon: 'scale', acts: ['law_office', 'accounting_office', 'insurance'] },
    { key: 'eng', ar: 'هندسة وعقارات', en: 'Engineering & property', icon: 'home', acts: ['engineering_office', 'real_estate'] },
    { key: 'tech', ar: 'برمجة وتسويق وإعلان', en: 'Software & marketing', icon: 'code', acts: ['software', 'advertising'] },
    { key: 'trade', ar: 'استيراد وتصدير وتمويل', en: 'Trade & finance', icon: 'bank', acts: ['import_export', 'finance_co'] } ] },
];

import { ACTIVITIES } from './activities';

/** قوالب المتجر العام: كل نشاط له شكل مختلف (صاحب النشاط يقدر يغيّره من «متجري») */
export type StoreTemplate = 'boutique' | 'market' | 'pharma' | 'catalog' | 'booking' | 'showcase' | 'resto';
export type SectionKey = 'about' | 'offer' | 'products' | 'services' | 'gallery' | 'hours' | 'contact' | 'map';
export interface TemplateInfo { key: StoreTemplate; ar: string; hint: string; sections: SectionKey[]; layout: 'grid' | 'list' | 'showroom' }
export const TEMPLATES: TemplateInfo[] = [
  { key: 'boutique', ar: 'بوتيك (صور كبيرة)', hint: 'للملابس والأحذية والمجوهرات والهدايا: صور المنتجات هي البطل', sections: ['offer', 'products', 'gallery', 'about', 'hours', 'contact', 'map'], layout: 'showroom' },
  { key: 'market', ar: 'ماركت (قايمة أسعار)', hint: 'للبقالة والسوبر ماركت واللحوم والخضار: بحث وتصنيفات وأسعار واضحة', sections: ['offer', 'products', 'about', 'hours', 'contact', 'map'], layout: 'list' },
  { key: 'pharma', ar: 'صيدلية (ثقة وسرعة)', hint: 'للصيدليات والمستلزمات الطبية: توصيل سريع وطلب أدوية بالواتساب', sections: ['offer', 'products', 'about', 'hours', 'contact', 'map'], layout: 'list' },
  { key: 'catalog', ar: 'كتالوج وعروض أسعار', hint: 'لمواد البناء والتوريدات والإلكترونيات: مواصفات وطلب عرض سعر', sections: ['offer', 'products', 'about', 'gallery', 'hours', 'contact', 'map'], layout: 'list' },
  { key: 'booking', ar: 'حجوزات ومواعيد', hint: 'للعيادات والصالونات والفنادق والتعليم والسياحة: خدمات بأسعارها وطلب حجز', sections: ['offer', 'services', 'about', 'gallery', 'hours', 'contact', 'map'], layout: 'list' },
  { key: 'showcase', ar: 'معرض أعمال', hint: 'للمقاولات والورش والمكاتب والشركات: أعمال سابقة وطلب عرض سعر', sections: ['offer', 'services', 'gallery', 'about', 'hours', 'contact', 'map'], layout: 'grid' },
  { key: 'resto', ar: 'مطعم (منيو وطلب)', hint: 'للمطاعم والكافيهات: زرار «شوف المنيو واطلب» بيفتح المنيو الكامل', sections: ['offer', 'about', 'gallery', 'hours', 'contact', 'map'], layout: 'grid' },
];
export const SECTION_LABEL: Record<SectionKey, string> = { about: 'نبذة عن النشاط', offer: 'شريط العرض / الإعلان', products: 'المنتجات والأسعار', services: 'الخدمات والأسعار', gallery: 'معرض الصور', hours: 'مواعيد العمل', contact: 'أزرار التواصل', map: 'الموقع والاتجاهات' };
export const ACCENTS: { hex: string; ar: string }[] = [
  { hex: '#0f766e', ar: 'أخضر زمردي' }, { hex: '#1d4ed8', ar: 'أزرق ملكي' }, { hex: '#b91c1c', ar: 'أحمر' }, { hex: '#c2410c', ar: 'برتقالي محروق' },
  { hex: '#7c3aed', ar: 'بنفسجي' }, { hex: '#be185d', ar: 'وردي غامق' }, { hex: '#a16207', ar: 'ذهبي' }, { hex: '#0f172a', ar: 'كحلي غامق' },
];
export type CtaKind = 'whatsapp' | 'call' | 'book' | 'quote' | 'order';
export const CTA_LABEL: Record<CtaKind, string> = { whatsapp: 'اطلب على واتساب', call: 'اتصل بنا', book: 'احجز الآن', quote: 'اطلب عرض سعر', order: 'شوف المنيو واطلب' };

export interface Svc { name: string; price: number; duration: number }
export interface ActivityProfile {
  archetype: string; template: StoreTemplate; accent: string; cta: CtaKind;
  units: string[]; categories: string[]; services: Svc[];
  /** مصطلحات النشاط في الشاشات */
  terms: { item: string; client: string };
  /** مميزات النظام اللي النشاط ده محتاجها فعلاً */
  needs: { expiry?: boolean; weighed?: boolean; sizes?: boolean; serial?: boolean; quote?: boolean; booking?: boolean; credit?: boolean };
  badges: string[]; tips: string[];
}
const S = (name: string, price: number, duration = 30): Svc => ({ name, price: price * 100, duration });
type P = Omit<ActivityProfile, 'archetype'>;
const A: Record<string, P> = {
  fashion: { template: 'boutique', accent: '#be185d', cta: 'whatsapp', units: ['قطعة', 'زوج'], categories: ['رجالي', 'حريمي', 'أطفال', 'أحذية', 'إكسسوارات', 'تخفيضات'], services: [], terms: { item: 'منتج', client: 'عميل' }, needs: { sizes: true, credit: true }, badges: ['شحن لكل المحافظات', 'استبدال خلال 14 يوم'], tips: ['سجّل كل مقاس ولون كصنف مستقل بباركود مختلف عشان الجرد يظبط.', 'استخدم تصنيف «تخفيضات» للأصناف اللي عليها عرض.'] },
  jewelry: { template: 'boutique', accent: '#a16207', cta: 'call', units: ['جرام', 'قطعة'], categories: ['دبل', 'خواتم', 'سلاسل', 'أساور', 'أطقم', 'سبائك'], services: [], terms: { item: 'قطعة', client: 'عميل' }, needs: { weighed: true, credit: true }, badges: ['دمغة رسمية', 'استرجاع بالقيمة'], tips: ['السعر بيتحدد بالجرام: سجّل الوحدة «جرام» واكتب سعر الجرام.'] },
  grocery: { template: 'market', accent: '#0f766e', cta: 'whatsapp', units: ['قطعة', 'علبة', 'كيلو', 'كرتونة', 'لتر'], categories: ['ألبان وأجبان', 'معلبات', 'مشروبات', 'منظفات', 'زيوت وسمن', 'سكر وأرز ومكرونة', 'تسالي وحلويات'], services: [], terms: { item: 'صنف', client: 'عميل' }, needs: { expiry: true, credit: true }, badges: ['توصيل للمنزل', 'أسعار الجملة متاحة'], tips: ['فعّل تتبع الصلاحية للأصناف سريعة التلف.', 'البيع الآجل للعملاء الدائمين من زرار «آجل» في الكاشير.'] },
  fresh: { template: 'market', accent: '#15803d', cta: 'whatsapp', units: ['كيلو', 'جرام', 'قطعة', 'كرتونة'], categories: ['طازج', 'مجمّد', 'مفروم ومتبّل', 'عروض اليوم'], services: [], terms: { item: 'صنف', client: 'عميل' }, needs: { weighed: true, expiry: true, credit: true }, badges: ['طازج يوميًا', 'توصيل سريع'], tips: ['البيع بالوزن: الوحدة «كيلو» والكمية بتقبل كسور (0.5).', 'غيّر السعر يوميًا من الأصناف لو السوق بيتغير.'] },
  sweets: { template: 'boutique', accent: '#c2410c', cta: 'whatsapp', units: ['قطعة', 'كيلو', 'علبة', 'طبق'], categories: ['مخبوزات', 'حلويات شرقية', 'تورتات', 'بسكويت وكيك', 'طلبات المناسبات'], services: [], terms: { item: 'صنف', client: 'عميل' }, needs: { weighed: true, credit: true }, badges: ['طلبات المناسبات', 'عمل طازج'], tips: ['التورتات والمناسبات: خد طلب مسبق بالواتساب وسجّل العربون.'] },
  pharmacy: { template: 'pharma', accent: '#0f766e', cta: 'whatsapp', units: ['علبة', 'شريط', 'زجاجة', 'أمبولة', 'عبوة'], categories: ['أدوية', 'فيتامينات ومكملات', 'عناية بالبشرة', 'أطفال ورضع', 'مستلزمات طبية', 'عناية شخصية'], services: [], terms: { item: 'صنف', client: 'عميل' }, needs: { expiry: true, credit: true }, badges: ['توصيل سريع', 'مفتوحة 24 ساعة', 'صيدلي متواجد'], tips: ['تتبّع تاريخ الصلاحية لكل دفعة (تشغيلة) لتجنب بيع منتهي.', 'اعرض أرقام الواتساب للاستفسار عن الأدوية وتوافرها.'] },
  medsupply: { template: 'pharma', accent: '#1d4ed8', cta: 'whatsapp', units: ['قطعة', 'علبة', 'عبوة'], categories: ['أجهزة قياس', 'مستهلكات', 'كراسي وعكازات', 'جبائر ودعامات', 'عناية منزلية'], services: [], terms: { item: 'منتج', client: 'عميل' }, needs: { serial: true, expiry: true, credit: true }, badges: ['ضمان على الأجهزة', 'توصيل'], tips: ['الأجهزة ليها ضمان: اكتب مدة الضمان في اسم الصنف.'] },
  beauty: { template: 'boutique', accent: '#be185d', cta: 'whatsapp', units: ['قطعة', 'عبوة', 'مللي'], categories: ['عطور', 'مكياج', 'عناية بالبشرة', 'عناية بالشعر', 'إكسسوارات', 'هدايا'], services: [], terms: { item: 'منتج', client: 'عميلة' }, needs: { expiry: true, credit: true }, badges: ['منتجات أصلية', 'هدايا مغلّفة'], tips: ['المنتجات ليها صلاحية: فعّل التتبع للكريمات والماكياج.'] },
  optics: { template: 'boutique', accent: '#1d4ed8', cta: 'book', units: ['قطعة', 'زوج'], categories: ['نظارات طبية', 'نظارات شمس', 'عدسات لاصقة', 'سوائل وعناية'], services: [S('كشف نظر', 100, 20), S('تركيب عدسات', 150, 30)], terms: { item: 'منتج', client: 'عميل' }, needs: { booking: true, credit: true }, badges: ['كشف نظر', 'تركيب في نفس اليوم'], tips: ['ضيف «كشف النظر» كخدمة بموعد من شاشة الحجوزات.'] },
  electronics: { template: 'catalog', accent: '#1d4ed8', cta: 'whatsapp', units: ['قطعة'], categories: ['موبايلات', 'لابتوب وكمبيوتر', 'شاشات وتلفزيونات', 'أجهزة منزلية', 'إكسسوارات', 'شبكات وكاميرات'], services: [S('فحص وصيانة', 0, 60)], terms: { item: 'جهاز', client: 'عميل' }, needs: { serial: true, credit: true }, badges: ['ضمان معتمد', 'تقسيط متاح', 'صيانة بعد البيع'], tips: ['اكتب رقم الضمان/السيريال في ملاحظة الفاتورة.', 'التقسيط: بيع آجل مع تحصيل شهري من شاشة الديون.'] },
  home: { template: 'catalog', accent: '#a16207', cta: 'whatsapp', units: ['قطعة', 'طقم', 'متر'], categories: ['غرف نوم', 'ركنات وصالونات', 'مطابخ', 'سجاد وستائر', 'أدوات منزلية', 'إضاءة'], services: [], terms: { item: 'منتج', client: 'عميل' }, needs: { quote: true, credit: true }, badges: ['توصيل وتركيب', 'تقسيط'], tips: ['القطع الكبيرة: اتفق على عربون وسجّله كدفعة آجل.'] },
  stationery: { template: 'market', accent: '#7c3aed', cta: 'whatsapp', units: ['قطعة', 'علبة', 'دستة', 'رزمة'], categories: ['أدوات مكتبية', 'كتب', 'أدوات مدرسية', 'ألعاب وهدايا', 'طباعة وتصوير'], services: [S('تصوير مستندات (للورقة)', 1, 5)], terms: { item: 'صنف', client: 'عميل' }, needs: { credit: true }, badges: ['عروض العودة للمدارس'], tips: ['موسم المدارس: جهّز تصنيف «عروض» قبله بأسبوعين.'] },
  auto: { template: 'catalog', accent: '#c2410c', cta: 'whatsapp', units: ['قطعة', 'لتر', 'طقم'], categories: ['فلاتر وزيوت', 'فرامل وتعليق', 'كهرباء وبطاريات', 'كاوتش وجنوط', 'إكسسوارات'], services: [S('تركيب', 50, 30)], terms: { item: 'قطعة غيار', client: 'عميل' }, needs: { serial: true, credit: true }, badges: ['قطع أصلية وتجارية', 'تركيب في المكان'], tips: ['اكتب موديل السيارة في اسم القطعة (مثال: فلتر زيت لانسر 2015).'] },
  electrical: { template: 'catalog', accent: '#ca8a04', cta: 'quote', units: ['قطعة', 'متر', 'لفة', 'علبة', 'كرتونة'], categories: ['أسلاك وكابلات', 'مفاتيح وفيش وبرايز', 'لمبات وإنارة LED', 'قواطع ولوحات كهرباء', 'سخانات ومراوح', 'تمديدات وإكسسوارات'], services: [S('معاينة وحساب كميات', 0, 30), S('توصيل للموقع', 0, 60)], terms: { item: 'صنف', client: 'عميل' }, needs: { quote: true, credit: true }, badges: ['أسعار الجملة للمقاولين', 'توصيل للموقع', 'ضمان على اللمبات'], tips: ['الأسلاك بالمتر أو اللفة: خلي الوحدة «متر» والكمية بتقبل كسور.', 'المقاولين والكهربائية بيشتروا آجل: فعّل حد ائتمان لكل عميل.', 'ظبط «حد التنبيه» للمفاتيح واللمبات الأكتر مبيعاً عشان توصلك النواقص.'] },
  carshow: { template: 'boutique', accent: '#1e3a8a', cta: 'whatsapp', units: ['سيارة', 'قطعة'], categories: ['جديد زيرو', 'مستعمل', 'اقتصادية', 'عائلية وSUV', 'فاخرة', 'تقسيط'], services: [S('معاينة وتجربة قيادة', 0, 45)], terms: { item: 'موديل', client: 'عميل' }, needs: { serial: true, credit: true }, badges: ['تقسيط وتمويل', 'فحص شامل', 'استبدال'], tips: ['كل سيارة صنف برقم الشاسيه (السيريال) وصور من كل الزوايا.', 'العملاء بيتواصلوا واتساب: حط السعر والموديل وسنة الصنع في الاسم.'] },
  pets: { template: 'market', accent: '#15803d', cta: 'whatsapp', units: ['قطعة', 'كيس', 'كيلو'], categories: ['أكل قطط', 'أكل كلاب', 'طيور وأسماك', 'إكسسوارات', 'رعاية صحية'], services: [], terms: { item: 'صنف', client: 'عميل' }, needs: { expiry: true, credit: true }, badges: ['توصيل للمنزل'], tips: [] },
  building: { template: 'catalog', accent: '#c2410c', cta: 'quote', units: ['طن', 'شيكارة', 'متر', 'متر مربع', 'متر مكعب', 'لفة', 'قطعة'], categories: ['أسمنت وحديد', 'طوب ورمل وزلط', 'جبس ومحارة', 'سباكة', 'كهرباء', 'دهانات وعزل'], services: [S('توصيل بالسيارة', 0, 60)], terms: { item: 'خامة', client: 'عميل' }, needs: { quote: true, credit: true }, badges: ['توصيل للموقع', 'أسعار الكميات', 'عرض سعر خلال ساعة'], tips: ['العملاء بيشتروا بكميات: استخدم البيع الآجل مع حد ائتمان لكل مقاول.', 'الأسعار بتتغير: حدّثها من «إعدادات النشاط» بنسبة مئوية دفعة واحدة.'] },
  finishing: { template: 'catalog', accent: '#7c3aed', cta: 'quote', units: ['متر مربع', 'متر', 'قطعة', 'صندوق'], categories: ['سيراميك', 'بورسلين', 'رخام وجرانيت', 'أرضيات خشب', 'أدوات صحية'], services: [S('معاينة وحساب كميات', 0, 45)], terms: { item: 'صنف', client: 'عميل' }, needs: { quote: true, credit: true }, badges: ['حساب كميات مجاني', 'توصيل'], tips: ['البيع بالمتر المربع: الوحدة «متر مربع» (الكمية بتقبل كسور).'] },
  industrial: { template: 'catalog', accent: '#0f172a', cta: 'quote', units: ['قطعة', 'متر', 'كيلو', 'طقم'], categories: ['عدد وأدوات', 'تروس وسيور', 'كهرباء صناعية', 'هيدروليك', 'سلامة مهنية'], services: [], terms: { item: 'قطعة', client: 'عميل' }, needs: { quote: true, serial: true, credit: true }, badges: ['توريد للشركات', 'فواتير ضريبية'], tips: ['للشركات: بيع آجل بحد ائتمان وفاتورة رسمية.'] },
  agri: { template: 'catalog', accent: '#15803d', cta: 'whatsapp', units: ['كيس', 'كيلو', 'لتر', 'طن'], categories: ['أسمدة', 'مبيدات', 'تقاوي', 'أعلاف', 'معدات ري'], services: [], terms: { item: 'صنف', client: 'عميل' }, needs: { expiry: true, credit: true }, badges: ['استشارة زراعية'], tips: ['التجار والمزارعين بيشتروا آجل لحد الموسم: تابعهم من شاشة الديون.'] },
  resto: { template: 'resto', accent: '#c2410c', cta: 'order', units: ['طبق', 'وجبة', 'كوب', 'قطعة'], categories: ['مشويات', 'سندوتشات', 'أطباق رئيسية', 'مقبلات', 'مشروبات', 'حلويات'], services: [], terms: { item: 'صنف منيو', client: 'عميل' }, needs: {}, badges: ['توصيل', 'طاولات وحجوزات'], tips: ['المنيو والطلبات من شاشات المطعم، والمتجر هنا بيعرض هويتك وبيفتح المنيو.'] },
  hotel: { template: 'booking', accent: '#1d4ed8', cta: 'book', units: ['ليلة'], categories: [], services: [S('غرفة مفردة (ليلة)', 800, 1440), S('غرفة مزدوجة (ليلة)', 1200, 1440), S('غرفة ثلاثية (ليلة)', 1500, 1440), S('غرفة عائلية (ليلة)', 1900, 1440), S('جناح (ليلة)', 2500, 1440), S('إقامة مع فطار (إضافة للفرد)', 150, 0), S('نقل من وإلى المطار', 400, 60), S('قاعة اجتماعات (يوم)', 3000, 480), S('سبا وجلسة مساج', 700, 60)], terms: { item: 'غرفة', client: 'نزيل' }, needs: { booking: true, credit: true }, badges: ['فطار مجاني', 'استقبال 24 ساعة', 'واي فاي مجاني', 'مسبح'], tips: ['كل نوع غرفة = خدمة بسعر الليلة، والحجز بيسجّل تاريخ الوصول والمغادرة والعربون.', 'أضف صور الغرف والمرافق من «متجري» عشان النزلاء يشوفوها قبل الحجز.', 'الخدمات الإضافية (فطار، مطار، سبا) بتتضاف على نفس الحجز.'] },
  event: { template: 'booking', accent: '#7c3aed', cta: 'book', units: ['حفلة', 'ساعة'], categories: [], services: [S('حجز القاعة (ليلة)', 15000, 300), S('معاينة القاعة', 0, 30), S('باكج ضيافة (للفرد)', 350, 0)], terms: { item: 'حجز', client: 'عميل' }, needs: { booking: true, credit: true }, badges: ['باكجات شاملة', 'تنسيق وزينة'], tips: ['العربون وقت الحجز والباقي قبل الحفل: استخدم الدفعات في الحجز.'] },
  travel: { template: 'booking', accent: '#0f766e', cta: 'book', units: ['فرد', 'رحلة'], categories: [], services: [S('عمرة اقتصادية (للفرد)', 38000, 0), S('رحلة شرم الشيخ 3 ليالي (للفرد)', 6500, 0), S('رحلة الأقصر وأسوان (للفرد)', 5200, 0), S('تذكرة طيران (خدمة حجز)', 300, 30), S('تأشيرة سياحية (خدمة)', 800, 30)], terms: { item: 'رحلة', client: 'مسافر' }, needs: { booking: true, credit: true }, badges: ['أسعار شاملة', 'مرشد سياحي'], tips: ['كل رحلة خدمة بسعر الفرد، وكل مسافر حجز بدفعات.'] },
  clinic: { template: 'booking', accent: '#1d4ed8', cta: 'book', units: ['كشف', 'جلسة'], categories: [], services: [S('كشف', 300, 20), S('استشارة', 200, 15), S('إعادة كشف', 150, 15)], terms: { item: 'خدمة', client: 'مريض' }, needs: { booking: true, credit: true }, badges: ['حجز بموعد', 'أطباء استشاريون'], tips: ['سجّل المرضى في «العملاء» وكل زيارة حجز بالسعر والمدفوع.'] },
  dental: { template: 'booking', accent: '#0f766e', cta: 'book', units: ['جلسة'], categories: [], services: [S('كشف أسنان', 200, 20), S('تنظيف جير', 400, 30), S('حشو عادي', 500, 45), S('علاج عصب', 1800, 60), S('تبييض', 2500, 60), S('تركيب تاج', 2500, 45)], terms: { item: 'علاج', client: 'مريض' }, needs: { booking: true, credit: true }, badges: ['تعقيم كامل', 'تقسيط العلاج'], tips: ['العلاجات الطويلة: جلسات متعددة بدفعات على نفس المريض.'] },
  lab: { template: 'booking', accent: '#7c3aed', cta: 'book', units: ['تحليل', 'أشعة'], categories: [], services: [S('صورة دم كاملة', 150, 15), S('سكر صائم', 60, 10), S('وظائف كبد', 250, 15), S('وظائف كلى', 250, 15), S('أشعة سينية', 200, 15), S('سونار', 350, 20)], terms: { item: 'تحليل', client: 'مريض' }, needs: { booking: true, credit: true }, badges: ['نتائج سريعة', 'سحب منزلي'], tips: ['السحب المنزلي: ضيف خدمة بسعر الزيارة.'] },
  hospital: { template: 'booking', accent: '#b91c1c', cta: 'book', units: ['كشف', 'جلسة', 'ليلة'], categories: [], services: [S('كشف استشاري', 500, 20), S('كشف تخصصي', 350, 20), S('طوارئ', 600, 30), S('إقامة (ليلة)', 1500, 1440), S('عملية صغرى', 3000, 60)], terms: { item: 'خدمة', client: 'مريض' }, needs: { booking: true, credit: true }, badges: ['طوارئ 24 ساعة', 'تأمين صحي'], tips: ['سجّل كل قسم/عيادة كخدمات، والإقامة بالليلة.'] },
  physio: { template: 'booking', accent: '#0f766e', cta: 'book', units: ['جلسة'], categories: [], services: [S('تقييم حالة', 250, 30), S('جلسة علاج طبيعي', 300, 45), S('باقة 10 جلسات', 2500, 45), S('جلسة منزلية', 500, 60)], terms: { item: 'جلسة', client: 'مريض' }, needs: { booking: true, credit: true }, badges: ['أخصائيين معتمدين'], tips: ['الباقات: سجّل الدفعة مقدمًا وخصم الجلسات من الحجوزات.'] },
  salon: { template: 'booking', accent: '#be185d', cta: 'book', units: ['خدمة'], categories: [], services: [S('قص شعر', 80, 30), S('حلاقة ذقن', 40, 15), S('صبغة', 250, 90), S('سشوار', 120, 45), S('مكياج سهرة', 600, 60), S('عناية بالبشرة', 350, 60)], terms: { item: 'خدمة', client: 'عميل' }, needs: { booking: true }, badges: ['حجز بموعد', 'منتجات أصلية'], tips: ['اتفق على مواعيد الذروة (الخميس والجمعة) واحجز بدري.'] },
  gym: { template: 'booking', accent: '#0f172a', cta: 'book', units: ['اشتراك', 'حصة'], categories: [], services: [S('اشتراك شهري', 600, 0), S('اشتراك 3 شهور', 1500, 0), S('اشتراك سنوي', 5000, 0), S('حصة يوم واحد', 80, 60), S('جلسة سبا/ساونا', 250, 45)], terms: { item: 'اشتراك', client: 'عضو' }, needs: { booking: true, credit: true }, badges: ['مدربين معتمدين', 'ساونا وجاكوزي'], tips: ['كل عضو في «العملاء» وكل اشتراك حجز بتاريخ البداية.'] },
  carwash: { template: 'booking', accent: '#1d4ed8', cta: 'book', units: ['غسلة'], categories: [], services: [S('غسيل خارجي', 80, 20), S('غسيل داخلي وخارجي', 150, 40), S('تلميع', 400, 90), S('تنظيف مقاعد', 300, 90), S('غسيل موتور', 100, 20)], terms: { item: 'خدمة', client: 'عميل' }, needs: { booking: true }, badges: ['بدون انتظار بالحجز'], tips: [] },
  laundry: { template: 'booking', accent: '#0f766e', cta: 'call', units: ['قطعة', 'كيلو'], categories: [], services: [S('غسيل وكي قميص', 20, 0), S('دراي كلين بدلة', 120, 0), S('غسيل بطانية', 150, 0), S('كي فقط (للقطعة)', 10, 0)], terms: { item: 'خدمة', client: 'عميل' }, needs: { booking: true, credit: true }, badges: ['استلام وتسليم', 'خدمة سريعة'], tips: ['سجّل موعد التسليم في الحجز واتصل بالعميل لما تخلص.'] },
  workshop: { template: 'showcase', accent: '#c2410c', cta: 'quote', units: ['ساعة', 'مشروع', 'قطعة'], categories: [], services: [S('معاينة', 0, 30), S('فحص كمبيوتر/كشف أعطال', 100, 30), S('صيانة دورية', 300, 90), S('أجرة يد (للساعة)', 150, 60)], terms: { item: 'خدمة', client: 'عميل' }, needs: { quote: true, booking: true, credit: true }, badges: ['ضمان على الشغل', 'ورشة مجهزة'], tips: ['كل شغلانة: حجز بالسعر المتفق عليه، والمقدم كدفعة.', 'اعرض صور شغل قبل وبعد في معرض الصور.'] },
  print: { template: 'showcase', accent: '#7c3aed', cta: 'quote', units: ['ورقة', 'نسخة', 'متر'], categories: [], services: [S('تصوير ورقة', 1, 5), S('طباعة ملونة (للورقة)', 5, 5), S('بانر (للمتر)', 120, 60), S('كروت شخصية (1000)', 400, 120)], terms: { item: 'خدمة', client: 'عميل' }, needs: { quote: true, credit: true }, badges: ['تسليم سريع'], tips: [] },
  studio: { template: 'showcase', accent: '#0f172a', cta: 'book', units: ['ساعة', 'باكج'], categories: [], services: [S('جلسة تصوير داخلية', 800, 60), S('تصوير فرح (باكج)', 8000, 480), S('تصوير منتجات', 1500, 120), S('مونتاج فيديو', 1000, 0)], terms: { item: 'باكج', client: 'عميل' }, needs: { booking: true, quote: true, credit: true }, badges: ['معدات احترافية'], tips: ['اعرض أحسن أعمالك في معرض الصور: هو اللي بيبيع.'] },
  school: { template: 'booking', accent: '#1d4ed8', cta: 'book', units: ['مصروفات', 'كورس'], categories: [], services: [S('مصروفات دراسية (ترم)', 8000, 0), S('أتوبيس مدرسي (شهر)', 600, 0), S('رسوم التقديم', 500, 30)], terms: { item: 'رسوم', client: 'طالب' }, needs: { booking: true, credit: true }, badges: ['حجز زيارة للمدرسة'], tips: ['كل طالب «عميل» والمصروفات بتتقسّط بدفعات ومتابعتها من الديون.'] },
  nursery: { template: 'booking', accent: '#be185d', cta: 'book', units: ['شهر'], categories: [], services: [S('اشتراك شهري (نصف يوم)', 1500, 0), S('اشتراك شهري (يوم كامل)', 2500, 0), S('مصاريف تسجيل', 500, 30)], terms: { item: 'اشتراك', client: 'طفل' }, needs: { booking: true, credit: true }, badges: ['كاميرات مراقبة', 'وجبات صحية'], tips: [] },
  tutor: { template: 'booking', accent: '#0f766e', cta: 'book', units: ['حصة', 'شهر', 'كورس'], categories: [], services: [S('حصة (للطالب)', 60, 90), S('اشتراك شهري', 400, 0), S('كورس لغة (شهر)', 700, 0), S('كورس برمجة', 2500, 0)], terms: { item: 'كورس', client: 'طالب' }, needs: { booking: true, credit: true }, badges: ['مجموعات صغيرة'], tips: ['كل مجموعة/كورس خدمة، وكل طالب حجز بدفعة شهرية.'] },
  office: { template: 'showcase', accent: '#0f172a', cta: 'book', units: ['استشارة', 'مشروع', 'ساعة'], categories: [], services: [S('استشارة أولى', 300, 30), S('متابعة قضية/ملف (شهري)', 2000, 0), S('إعداد عقد', 1500, 60)], terms: { item: 'خدمة', client: 'عميل' }, needs: { quote: true, booking: true, credit: true }, badges: ['سرية تامة'], tips: ['الأتعاب على دفعات: سجّلها كدفعات على حجز العميل.'] },
  realestate: { template: 'showcase', accent: '#a16207', cta: 'whatsapp', units: ['وحدة'], categories: [], services: [S('معاينة عقار', 0, 45), S('تقييم عقار', 1500, 60), S('إدارة أملاك (شهري)', 1000, 0)], terms: { item: 'وحدة', client: 'عميل' }, needs: { quote: true, booking: true, credit: true }, badges: ['معاينة مجانية'], tips: ['اعرض الوحدات المتاحة في معرض الصور بالأسعار.'] },
  logistics: { template: 'showcase', accent: '#c2410c', cta: 'quote', units: ['شحنة', 'كيلو', 'رحلة'], categories: [], services: [S('شحنة داخل المدينة', 60, 0), S('شحنة بين المحافظات', 120, 0), S('نقل بالسيارة (رحلة)', 800, 0), S('تخليص جمركي (ملف)', 2500, 0)], terms: { item: 'شحنة', client: 'عميل' }, needs: { quote: true, credit: true }, badges: ['تتبع الشحنات', 'تأمين على البضاعة'], tips: ['الشركات بتتعامل آجل: حد ائتمان لكل عميل من شاشة العملاء.'] },
  contracting: { template: 'showcase', accent: '#c2410c', cta: 'quote', units: ['مشروع', 'متر مربع'], categories: [], services: [S('معاينة ومقايسة', 0, 60), S('تشطيب (للمتر المربع)', 2500, 0), S('ترميم وصيانة', 0, 0), S('تصميم داخلي', 150, 0)], terms: { item: 'بند', client: 'عميل' }, needs: { quote: true, credit: true }, badges: ['مهندسين استشاريين', 'ضمان على التنفيذ'], tips: ['المشاريع وبنودها من شاشة المقاولات، وهنا بتعرض أعمالك السابقة.'] },
  mall: { template: 'showcase', accent: '#7c3aed', cta: 'call', units: ['محل'], categories: [], services: [], terms: { item: 'محل', client: 'مستأجر' }, needs: {}, badges: ['باركينج', 'مطاعم وسينما'], tips: ['اعرض مميزات المول وساعاته، والمحلات بتظهر كل واحد بملفه.'] },
  general: { template: 'market', accent: '#0f766e', cta: 'whatsapp', units: ['قطعة', 'علبة', 'كيلو'], categories: ['عام', 'عروض'], services: [], terms: { item: 'صنف', client: 'عميل' }, needs: { credit: true }, badges: [], tips: [] },
};
const MAP: Record<string, string> = {
  clothes: 'fashion', shoes: 'fashion', clothes_shoes: 'fashion', bags_acc: 'fashion', kids_wear: 'fashion', gifts_toys: 'fashion', watches: 'fashion', jewelry: 'jewelry',
  restaurant: 'resto', cafe: 'resto', fast_food: 'resto', cloud_kitchen: 'resto', oriental_grill: 'resto', koshary: 'resto', seafood_rest: 'resto', juice_icecream: 'resto',
  bakery: 'sweets', butcher: 'fresh', fishmonger: 'fresh', greengrocer: 'fresh', spices: 'fresh', roastery: 'fresh',
  supermarket: 'grocery', grocery: 'grocery', wholesale: 'grocery', pharmacy: 'pharmacy', medical_supplies: 'medsupply', cosmetics: 'beauty', optics: 'optics',
  electronics: 'electronics', mobiles: 'electronics', computers: 'electronics', furniture: 'home', household: 'home', hardware: 'building', books: 'stationery', auto_parts: 'auto', pets: 'pets', general_shop: 'general',
  car_showroom: 'carshow', motorcycles: 'carshow', kitchen_showroom: 'finishing', furniture_showroom: 'home', phone_repair: 'workshop', mall: 'mall', contracting: 'contracting', industrial: 'industrial', plumbing: 'building', lighting: 'electrical', building_mat: 'building', ceramics: 'finishing', wood: 'finishing', glass: 'finishing', tires_oils: 'auto', agri: 'agri',
  event_hall: 'event', physio: 'physio', beauty_center: 'salon', hospital: 'hospital', clinic: 'clinic', lab: 'lab', dental: 'dental',
  import_export: 'logistics', shipping: 'logistics', real_estate: 'realestate', engineering_office: 'office', law_office: 'office', accounting_office: 'office', advertising: 'office', software: 'office', finance_co: 'office', insurance: 'office',
  car_repair: 'workshop', metalwork: 'workshop', carpentry: 'workshop', car_service: 'carwash', car_wash: 'carwash', dry_clean: 'laundry', barber: 'salon', salon: 'salon', gym: 'gym', print_shop: 'print', photo_studio: 'studio',
  nursery: 'nursery', school: 'school', tutoring: 'tutor', academy: 'tutor', edu_center: 'tutor', travel_agency: 'travel', hotel: 'hotel', tour_guide: 'travel', other_service: 'office',
};
/** تخصيصات صغيرة لأنشطة بعينها فوق نمطها العام */
const OVERRIDE: Record<string, Partial<P>> = {
  butcher: { categories: ['لحوم بقري وجاموسي', 'ضأن', 'دواجن', 'مفروم ومصنّعات', 'مجمّد'], badges: ['ذبح بلدي', 'توصيل مبرّد'] },
  greengrocer: { categories: ['خضار', 'فاكهة', 'ورقيات', 'عصائر وتجهيزات'], badges: ['طازج من الحقل', 'توصيل يومي'] },
  fishmonger: { categories: ['أسماك بحرية', 'أسماك نيلية', 'جمبري وقواقع', 'تنظيف وتجهيز'] },
  spices: { categories: ['توابل', 'أعشاب وعطارة', 'ياميش ومكسرات', 'بقوليات', 'مستحضرات طبيعية'], units: ['كيلو', 'جرام', 'علبة', 'كيس'] },
  roastery: { categories: ['بن', 'مكسرات', 'تسالي', 'شيكولاتة وهدايا'], units: ['كيلو', 'جرام', 'علبة'] },
  mobiles: { categories: ['موبايلات', 'شواحن وكابلات', 'جرابات وإكسسوارات', 'سماعات', 'شحن رصيد وخدمات'] },
  computers: { categories: ['لاب توب', 'كمبيوتر مكتبي', 'قطع وملحقات', 'طابعات وحبر', 'شبكات'] },
  hardware: { categories: ['أدوات صحية', 'دهانات', 'عدد يدوية', 'مفكات ومثاقب', 'مسامير وأربطة'] },
  plumbing: { categories: ['مواسير وخزانات', 'خلاطات وأحواض', 'وصلات وصمامات', 'سخانات'] },
  wood: { categories: ['أخشاب خام', 'MDF وأبلكاش', 'إكسسوارات مطابخ', 'أدوات نجارة'], units: ['متر', 'لوح', 'قطعة', 'متر مربع'] },
  glass: { categories: ['زجاج', 'مرايات', 'ألوميتال', 'واجهات وشبابيك'], units: ['متر مربع', 'متر', 'قطعة'] },
  tires_oils: { categories: ['كاوتش', 'بطاريات', 'زيوت', 'فلاتر', 'مستلزمات عناية'] },
  kids_wear: { categories: ['بيبي', 'أولاد', 'بنات', 'ألعاب', 'مستلزمات رضع'] },
  shoes: { categories: ['رجالي', 'حريمي', 'أطفال', 'رياضي', 'شنط'], units: ['زوج', 'قطعة'] },
  cafe: { categories: ['قهوة', 'مشروبات ساخنة', 'مشروبات باردة', 'حلويات', 'ساندويتشات'], badges: ['واي فاي مجاني', 'جلسات خارجية'] },
  cloud_kitchen: { badges: ['توصيل فقط', 'يوصل في 30 دقيقة'] },
  fast_food: { categories: ['برجر', 'بيتزا', 'فراخ', 'ساندويتشات', 'وجبات أطفال', 'مشروبات'] },
  koshary: { categories: ['كشري', 'فول وطعمية', 'مأكولات شعبية', 'حلويات', 'مشروبات'], units: ['طبق', 'سندوتش', 'وجبة'] },
  juice_icecream: { categories: ['عصائر فريش', 'آيس كريم', 'سموذي', 'ميلك شيك', 'حلويات'] },
  tour_guide: { services: [S('جولة نصف يوم (للفرد)', 600, 240), S('جولة يوم كامل (للفرد)', 1100, 480), S('خدمة مرشد خاص (يوم)', 2500, 480)], terms: { item: 'جولة', client: 'سائح' } },
  academy: { services: [S('كورس لغة إنجليزية (شهرين)', 1800, 0), S('كورس برمجة', 3500, 0), S('دورة محاسبة', 2500, 0), S('اختبار تحديد مستوى', 0, 30)] },
  barber: { services: [S('قص شعر', 70, 30), S('حلاقة ذقن', 40, 15), S('قص وذقن', 100, 40), S('حمام زيت', 150, 30), S('عناية بالبشرة', 200, 30)] },
  beauty_center: { services: [S('جلسة ليزر (منطقة)', 400, 30), S('تنظيف بشرة عميق', 450, 60), S('فيلر/بوتوكس (استشارة)', 0, 30), S('هيدرافيشيال', 700, 60)] },
  car_repair: { services: [S('كشف كمبيوتر', 150, 30), S('تغيير زيت وفلتر', 250, 30), S('ضبط فرامل', 400, 60), S('كهرباء سيارات', 0, 60), S('سمكرة ودوكو (معاينة)', 0, 30)] },
  metalwork: { services: [S('معاينة ومقايسة', 0, 30), S('باب/شباك حديد (للمتر)', 1800, 0), S('لحام وخراطة (للساعة)', 200, 60)] },
  carpentry: { services: [S('معاينة ومقايسة', 0, 30), S('مطبخ (للمتر)', 6000, 0), S('غرفة نوم (تفصيل)', 35000, 0), S('أبواب وتصليحات (للساعة)', 150, 60)] },
  engineering_office: { services: [S('استشارة هندسية', 500, 45), S('تصميم داخلي (للمتر)', 300, 0), S('رسومات تنفيذية', 3000, 0), S('إشراف على التنفيذ (شهري)', 5000, 0)] },
  law_office: { services: [S('استشارة قانونية', 400, 30), S('صياغة عقد', 1500, 60), S('توكيل ومتابعة قضية (شهري)', 3000, 0)] },
  accounting_office: { services: [S('مسك دفاتر (شهري)', 1500, 0), S('إقرار ضريبي', 2500, 0), S('تأسيس شركة', 8000, 0), S('مراجعة حسابات', 5000, 0)] },
  software: { services: [S('استشارة تقنية', 600, 45), S('تطوير موقع', 12000, 0), S('تطبيق موبايل', 40000, 0), S('صيانة وتشغيل (شهري)', 2500, 0)] },
  advertising: { services: [S('إدارة صفحات (شهري)', 3500, 0), S('حملة إعلانية', 5000, 0), S('تصميم هوية', 4000, 0), S('تصوير وفيديو إعلان', 6000, 0)] },
};
const cache = new Map<string, ActivityProfile>();
/** ملف النشاط: وحدات + تصنيفات + خدمات جاهزة + قالب المتجر + مصطلحات + احتياجات النشاط */
export const profileFor = (key: string | null | undefined): ActivityProfile => {
  const k = key || ''; const hit = cache.get(k); if (hit) return hit;
  const act = ACTIVITIES.find((a) => a.key === k); const arch = MAP[k] || (act?.biz === 'restaurant' ? 'resto' : act?.biz === 'pharmacy' ? 'pharmacy' : act?.biz === 'health' ? 'clinic' : act?.biz === 'tourism' ? 'travel' : act?.biz === 'service' ? 'office' : act?.biz === 'contracting' ? 'contracting' : act?.biz === 'mall' ? 'mall' : act?.biz === 'supermarket' ? 'grocery' : 'general');
  const base = A[arch] || A.general; const o = OVERRIDE[k] || {};
  const p: ActivityProfile = { archetype: arch, ...base, ...o, needs: { ...base.needs, ...(o.needs || {}) }, terms: { ...base.terms, ...(o.terms || {}) } } as ActivityProfile;
  cache.set(k, p); return p;
};
/** الملف المجمّع لمجموعة أنشطة (الأول هو الأساسي، والباقي بيضيف وحداته وتصنيفاته وخدماته) */
export const mergedProfile = (keys: string[]): ActivityProfile => {
  const ps = (keys.length ? keys : ['general_shop']).map(profileFor); const u = (f: (p: ActivityProfile) => string[]) => [...new Set(ps.flatMap(f))];
  const sv = new Map<string, Svc>(); ps.forEach((p) => p.services.forEach((s) => sv.has(s.name) || sv.set(s.name, s)));
  return { ...ps[0], units: u((p) => p.units), categories: u((p) => p.categories), badges: u((p) => p.badges).slice(0, 6), tips: u((p) => p.tips), services: [...sv.values()], needs: Object.assign({}, ...ps.map((p) => p.needs)) };
};

/** ===== إعدادات المتجر اللي صاحب النشاط بيظبطها (متخزنة jsonb في public_profiles.store) ===== */
export interface StoreConfig { template: StoreTemplate; accent: string; layout: 'grid' | 'list' | 'showroom'; cta: CtaKind; sections: Record<SectionKey, boolean>; tagline: string; announcement: string; gallery: string[]; badges: string[]; deposit_pct: number }
export const SECTIONS: SectionKey[] = ['about', 'offer', 'products', 'services', 'gallery', 'hours', 'contact', 'map'];
const isHttps = (u: unknown): u is string => typeof u === 'string' && /^https:\/\/[^\s"'<>]+$/i.test(u) && u.length <= 600;
const txt = (v: unknown, n: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n) : '');
export const templateSections = (template: StoreTemplate): Record<SectionKey, boolean> => { const t = TEMPLATES.find((x) => x.key === template)!; return Object.fromEntries(SECTIONS.map((s) => [s, t.sections.includes(s) && s !== 'offer'])) as Record<SectionKey, boolean>; };
export const defaultStore = (keys: string[]): StoreConfig => {
  const p = mergedProfile(keys); const t = TEMPLATES.find((x) => x.key === p.template)!;
  return { template: p.template, accent: p.accent, layout: t.layout, cta: p.cta, sections: templateSections(p.template), tagline: '', announcement: '', gallery: [], badges: p.badges.slice(0, 3), deposit_pct: 0 };
};
/** تنظيف أي JSON جاي من قاعدة البيانات قبل الرسم (الزائر بيرسم كلام المالك: لازم يتفلتر) */
export const normalizeStore = (raw: unknown, keys: string[]): StoreConfig => {
  const d = defaultStore(keys); const r: any = raw && typeof raw === 'object' ? raw : {};
  const template = TEMPLATES.some((t) => t.key === r.template) ? (r.template as StoreTemplate) : d.template;
  const accent = typeof r.accent === 'string' && /^#[0-9a-fA-F]{6}$/.test(r.accent) ? r.accent : d.accent;
  const sections = template === d.template ? { ...d.sections } : templateSections(template);
  if (r.sections && typeof r.sections === 'object') SECTIONS.forEach((s) => { if (typeof r.sections[s] === 'boolean') sections[s] = r.sections[s]; });
  return { template, accent, layout: r.layout === 'list' || r.layout === 'grid' || r.layout === 'showroom' ? r.layout : (TEMPLATES.find((t) => t.key === template)!.layout), cta: (['whatsapp', 'call', 'book', 'quote', 'order'] as CtaKind[]).includes(r.cta) ? r.cta : d.cta, sections, tagline: txt(r.tagline, 90), announcement: txt(r.announcement, 140), gallery: (Array.isArray(r.gallery) ? r.gallery : []).filter(isHttps).slice(0, 8), badges: (Array.isArray(r.badges) ? r.badges : d.badges).map((b: unknown) => txt(b, 30)).filter(Boolean).slice(0, 4), deposit_pct: Number.isInteger(Number(r.deposit_pct)) && Number(r.deposit_pct) >= 0 && Number(r.deposit_pct) <= 100 ? Number(r.deposit_pct) : 0 };
};

/** المديولات المقترحة لأنشطة المالك (يقدر يغيّرها): الصغير مش محتاج موظفين، والمخزني محتاج مخازن ومشتريات */
export const recommendedModules = (keys: string[]): string[] => {
  const ps = (keys.length ? keys : ['general_shop']).map(profileFor); const out = new Set<string>(['reports']);
  const goods = ps.some((p) => ['boutique', 'market', 'pharma', 'catalog', 'resto'].includes(p.template));
  if (goods) { out.add('inventory'); out.add('purchasing'); }
  if (ps.some((p) => p.needs.credit)) out.add('finance');
  if (keys.some((k) => ['hospital', 'hotel', 'mall', 'school', 'contracting', 'supermarket', 'wholesale', 'event_hall'].includes(k))) out.add('hr');
  return [...out];
};

/** نموذج الحجز بيتغيّر حسب النشاط: فندق (دخول/خروج/غرف/نزلاء)، صيانة (الجهاز والعطل)، معارض (إيه اللي يهمك والميزانية)، والباقي ميعاد بس. المفاتيح إنجليزي لأن السيرفر بيفلترها. */
export interface BookField { k: string; label: string; type: 'text' | 'number' | 'date' | 'select' | 'area'; opts?: string[]; req?: boolean }
export interface BookForm { mode: 'stay' | 'repair' | 'showroom' | 'visit'; title: string; svcLabel: string; sendLabel: string; fields: BookField[] }
const STAY = ['hotel'], REPAIR = ['phone_repair', 'car_repair', 'car_service', 'metalwork', 'carpentry'], SHOW = ['car_showroom', 'motorcycles', 'kitchen_showroom', 'furniture_showroom', 'furniture', 'real_estate'];
export const bookingForm = (keys: string[]): BookForm => {
  if (keys.some((k) => STAY.includes(k))) return { mode: 'stay', title: 'احجز إقامتك', svcLabel: 'نوع الغرفة / الوحدة', sendLabel: 'احجز', fields: [
    { k: 'checkin', label: 'تاريخ الوصول', type: 'date', req: true }, { k: 'checkout', label: 'تاريخ المغادرة', type: 'date', req: true },
    { k: 'rooms', label: 'عدد الغرف', type: 'select', opts: ['1', '2', '3', '4', '5'] }, { k: 'guests', label: 'عدد النزلاء', type: 'number' }, { k: 'requests', label: 'طلبات خاصة (سرير إضافي، دور عالي…)', type: 'area' }] };
  if (keys.some((k) => REPAIR.includes(k))) return { mode: 'repair', title: 'احجز ميعاد صيانة', svcLabel: 'نوع الخدمة', sendLabel: 'ابعت الطلب', fields: [
    { k: 'device', label: 'الجهاز أو العربية والموديل', type: 'text', req: true }, { k: 'problem', label: 'المشكلة', type: 'area', req: true }] };
  if (keys.some((k) => SHOW.includes(k))) return { mode: 'showroom', title: 'احجز زيارة للمعرض', svcLabel: 'الموديل / القسم', sendLabel: 'احجز الزيارة', fields: [
    { k: 'interest', label: 'عايز تشوف إيه بالظبط؟', type: 'text' }, { k: 'budget', label: 'الميزانية التقريبية', type: 'text' }, { k: 'pay', label: 'طريقة الشراء', type: 'select', opts: ['كاش', 'تقسيط'] }] };
  return { mode: 'visit', title: 'طلب حجز', svcLabel: 'الخدمة', sendLabel: 'إرسال الطلب', fields: [] };
};
/** عدد الليالي بين تاريخين (yyyy-mm-dd) أو 0 لو غير صالح */
export const nightsBetween = (a: string, b: string): number => { const x = Date.parse(a), y = Date.parse(b); if (!isFinite(x) || !isFinite(y) || y <= x) return 0; return Math.round((y - x) / 86400000); };

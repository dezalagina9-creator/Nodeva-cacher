import type { Role } from './types';
export interface ScreenDef { key: string; name: string }
export interface ModuleDef { key: string; name: string; screens: ScreenDef[] }
/** المديولات والشاشات (كل مديول فيه شاشات قليلة). السوبر أدمن بيحدد لكل موظف الشاشات المسموحة */
export const MODULES: ModuleDef[] = [
  { key: 'sales', name: 'المبيعات', screens: [{ key: 'pos', name: 'الكاشير' }, { key: 'invoices', name: 'فواتير الوردية' }] },
  { key: 'inventory', name: 'المخازن', screens: [{ key: 'stock', name: 'أرصدة المخزون' }, { key: 'stocktake', name: 'الجرد والهالك' }, { key: 'barcode_print', name: 'طباعة الباركود' }, { key: 'products', name: 'الأصناف' }, { key: 'parties', name: 'العملاء والموردين' }] },
  { key: 'reports', name: 'التقارير', screens: [{ key: 'rep_sales', name: 'تقرير المبيعات' }, { key: 'rep_returns', name: 'تقرير المرتجعات' }, { key: 'rep_damage', name: 'تقرير الهالك' }, { key: 'rep_stock', name: 'تقرير المخزون' }, { key: 'rep_shifts', name: 'تقرير الورديات' }] },
  { key: 'hr', name: 'الموظفين والحضور', screens: [{ key: 'hr_employees', name: 'الموظفين' }, { key: 'hr_devices', name: 'أجهزة البصمة' }, { key: 'hr_attendance', name: 'سجل الحضور والانصراف' }, { key: 'hr_payroll', name: 'الرواتب' }] },
  { key: 'restaurant', name: 'المطعم', screens: [{ key: 'rs_orders', name: 'الطلبات والمطبخ' }, { key: 'rs_menu', name: 'المنيو' }, { key: 'rs_tables', name: 'الطاولات و QR' }, { key: 'rs_delivery', name: 'التوصيل والخريطة' }, { key: 'rs_driver', name: 'شاشة الطيار' }] },
  { key: 'contracting', name: 'المقاولات', screens: [{ key: 'ct_projects', name: 'المشاريع والتكاليف' }] },
  { key: 'finance', name: 'الديون', screens: [{ key: 'debts', name: 'الديون (الآجل)' }] },
  { key: 'services', name: 'الحجوزات والخدمات', screens: [{ key: 'svc_bookings', name: 'الحجوزات' }, { key: 'svc_clients', name: 'العملاء / المرضى' }, { key: 'svc_services', name: 'الخدمات والأسعار' }] },
  { key: 'settings', name: 'الإعدادات', screens: [{ key: 'hardware', name: 'الأجهزة والطابعات' }, { key: 'owner_settings', name: 'إعدادات النشاط' }, { key: 'public_profile', name: 'ملف النشاط العام' }, { key: 'store_designer', name: 'متجري' }, { key: 'pay_settings', name: 'إعدادات استقبال المدفوعات' }] },
];
export const ALL_SCREENS: string[] = MODULES.flatMap((m) => m.screens.map((s) => s.key));
const pick = (...mods: string[]) => MODULES.filter((m) => mods.includes(m.key)).flatMap((m) => m.screens.map((s) => s.key));
const DEFAULTS: Record<Role, string[]> = {
  super_admin: [],
  cfo: ALL_SCREENS.filter((x) => x !== 'rs_driver'),
  accountant: [...pick('reports', 'finance'), 'ct_projects', 'hr_attendance', 'hr_payroll', 'stock', 'hardware'],
  branch_manager: ALL_SCREENS.filter((x) => x !== 'rs_driver' && x !== 'owner_settings' && x !== 'public_profile' && x !== 'store_designer' && x !== 'pay_settings'),
  cashier: ['pos', 'invoices', 'rs_orders', 'svc_bookings', 'svc_clients', 'hardware'],
  driver: ['rs_driver'],
  storekeeper: ['stock', 'stocktake', 'barcode_print', 'products', 'hardware'],
};
export const defaultScreens = (role: Role): string[] => DEFAULTS[role].slice();
/** screens=null يعني الافتراضي حسب الدور */
export const allowedScreens = (role: Role, screens: string[] | null | undefined): string[] => (screens ? screens.filter((s) => ALL_SCREENS.includes(s)) : defaultScreens(role));
export const hasScreen = (role: Role, screens: string[] | null | undefined, s: string): boolean => allowedScreens(role, screens).includes(s);
/** شاشات المطعم تظهر بس لو نوع الشركة مطعم */
export const RESTAURANT_SCREENS: string[] = ['rs_orders', 'rs_menu', 'rs_tables', 'rs_delivery', 'rs_driver', 'pay_settings'];
export const CONTRACTING_SCREENS: string[] = ['ct_projects'];
/** شاشات الحجوزات تظهر للمستشفيات/العيادات والسياحة والخدمات */
export const SERVICE_SCREENS: string[] = ['svc_bookings', 'svc_clients', 'svc_services'];
export const SERVICE_BIZ: string[] = ['health', 'tourism', 'service'];
/** engines: المحركات اللي السوبر أدمن فعّلها للشركة. لو undefined (اختبارات قديمة) بنعتمد على نوع النشاط بس. المحرك غير المفعّل مش بيظهر لأي حد. */
export const screensForBusiness = (list: string[], businessType: string | null | undefined, engines?: string[]): string[] => list.filter((x) => {
  if (RESTAURANT_SCREENS.includes(x)) return businessType === 'restaurant' && (!engines || engines.includes('restaurant'));
  if (SERVICE_SCREENS.includes(x)) return SERVICE_BIZ.includes(businessType || '');
  if (CONTRACTING_SCREENS.includes(x)) return businessType === 'contracting' && (!engines || engines.includes('contracting'));
  return true;
});

import type { Role } from './types';
export interface ScreenDef { key: string; name: string }
export interface ModuleDef { key: string; name: string; screens: ScreenDef[] }
/** المديولات والشاشات (كل مديول فيه شاشات قليلة). السوبر أدمن بيحدد لكل موظف الشاشات المسموحة */
export const MODULES: ModuleDef[] = [
  { key: 'sales', name: 'المبيعات', screens: [{ key: 'pos', name: 'الكاشير' }, { key: 'invoices', name: 'فواتير الوردية' }] },
  { key: 'inventory', name: 'المخازن', screens: [{ key: 'stock', name: 'أرصدة المخزون' }, { key: 'stocktake', name: 'الجرد والهالك' }, { key: 'barcode_print', name: 'طباعة الباركود' }, { key: 'products', name: 'الأصناف' }] },
  { key: 'reports', name: 'التقارير', screens: [{ key: 'rep_sales', name: 'تقرير المبيعات' }, { key: 'rep_returns', name: 'تقرير المرتجعات' }, { key: 'rep_damage', name: 'تقرير الهالك' }, { key: 'rep_stock', name: 'تقرير المخزون' }, { key: 'rep_shifts', name: 'تقرير الورديات' }] },
  { key: 'hr', name: 'الموظفين والحضور', screens: [{ key: 'hr_employees', name: 'الموظفين' }, { key: 'hr_devices', name: 'أجهزة البصمة' }, { key: 'hr_attendance', name: 'سجل الحضور والانصراف' }, { key: 'hr_payroll', name: 'الرواتب' }] },
  { key: 'settings', name: 'الإعدادات', screens: [{ key: 'hardware', name: 'الأجهزة والطابعات' }] },
];
export const ALL_SCREENS: string[] = MODULES.flatMap((m) => m.screens.map((s) => s.key));
const pick = (...mods: string[]) => MODULES.filter((m) => mods.includes(m.key)).flatMap((m) => m.screens.map((s) => s.key));
const DEFAULTS: Record<Role, string[]> = {
  super_admin: [],
  cfo: ALL_SCREENS,
  accountant: [...pick('reports'), 'hr_attendance', 'hr_payroll', 'stock', 'hardware'],
  branch_manager: ALL_SCREENS,
  cashier: ['pos', 'invoices', 'hardware'],
  storekeeper: ['stock', 'stocktake', 'barcode_print', 'products', 'hardware'],
};
export const defaultScreens = (role: Role): string[] => DEFAULTS[role].slice();
/** screens=null يعني الافتراضي حسب الدور */
export const allowedScreens = (role: Role, screens: string[] | null | undefined): string[] => (screens ? screens.filter((s) => ALL_SCREENS.includes(s)) : defaultScreens(role));
export const hasScreen = (role: Role, screens: string[] | null | undefined, s: string): boolean => allowedScreens(role, screens).includes(s);

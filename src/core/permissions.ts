import type { Role } from './types';
export type Perm = 'sell' | 'discount' | 'return' | 'void' | 'see_cost' | 'stock_adjust' | 'stock_transfer' | 'close_shift' | 'reports_branch' | 'reports_all' | 'manage_users' | 'manage_products' | 'manage_prices' | 'view_audit';
const M: Record<Role, Perm[]> = {
  super_admin: [],   // مدير المنصة بيدير الشركات فقط، مش بيشوف بيانات تشغيل المحلات
  cfo: ['reports_all', 'reports_branch', 'see_cost', 'view_audit', 'manage_users', 'manage_products', 'manage_prices', 'stock_adjust', 'stock_transfer'],
  accountant: ['reports_branch', 'see_cost', 'view_audit'],
  branch_manager: ['sell', 'discount', 'return', 'void', 'see_cost', 'stock_adjust', 'stock_transfer', 'close_shift', 'reports_branch', 'manage_products', 'manage_prices'],
  storekeeper: ['stock_adjust', 'stock_transfer', 'manage_products'],
  cashier: ['sell', 'close_shift'],
  driver: [],
};
export const can = (role: Role, p: Perm): boolean => M[role].includes(p);
/** نطاق التقارير: المدير المالي العام = كل الفروع، المحاسب/المدير = فرعه بس. لو الشركة فرع واحد = الفرع ده */
export const reportScope = (role: Role, myBranches: string[], allBranches: string[], hasBranches: boolean): string[] => {
  if (!hasBranches) return allBranches.slice(0, 1);
  if (can(role, 'reports_all')) return allBranches;
  if (can(role, 'reports_branch')) return myBranches;
  return [];
};
/** خصم أكبر من الحد يحتاج رقم سري مشرف */
export const needsSupervisor = (role: Role, discountPct: number, limit = 10): boolean => !can(role, 'manage_prices') && discountPct > limit;

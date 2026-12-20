import type { Minor } from './money';
export type EntryKind = 'material' | 'labor' | 'other' | 'income';
export interface Entry { kind: EntryKind; amount: Minor }
export interface ProjectSummary { material: Minor; labor: Minor; other: Minor; cost: Minor; income: Minor; profit: Minor; budgetLeft: Minor; usedPct: number; overBudget: boolean }
export const entryAmount = (qty: number, unitPrice: Minor): Minor => Math.round(qty * unitPrice);
/** ملخص مشروع المقاولات: تكاليف (مواد/عمالة/أخرى) مقابل الميزانية ودفعات العميل */
export const projectSummary = (budget: Minor, entries: Entry[]): ProjectSummary => {
  const sum = (k: EntryKind) => entries.filter((e) => e.kind === k).reduce((a, e) => a + e.amount, 0);
  const material = sum('material'), labor = sum('labor'), other = sum('other'), income = sum('income'), cost = material + labor + other;
  return { material, labor, other, cost, income, profit: income - cost, budgetLeft: budget - cost, usedPct: budget > 0 ? Math.round((cost / budget) * 100) : 0, overBudget: budget > 0 && cost > budget };
};

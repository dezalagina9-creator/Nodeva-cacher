import type { Minor } from './money';
export interface Product { id: string; sku: string; name: string; price: Minor; cost?: Minor; taxRate: number; unit: string; barcodes: string[]; trackBatches?: boolean; categoryId?: string; units?: Unit[]; active: boolean }
export interface Unit { name: string; factor: number; barcode?: string }   // factor = كام وحدة أساسية في الوحدة دي
export interface CartLine { productId: string; name: string; qty: number; unitPrice: Minor; taxRate: number; discount: Minor; unitName?: string; factor?: number; manualDiscount?: boolean }
export interface Cart { lines: CartLine[]; held?: boolean }
export interface Totals { subtotal: Minor; discount: Minor; tax: Minor; total: Minor }
export type Role = 'super_admin' | 'cfo' | 'accountant' | 'branch_manager' | 'cashier' | 'storekeeper' | 'driver';

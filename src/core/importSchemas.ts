import type { ImportSchema } from './import';
/** إعدادات جاهزة: صفحة جديدة محتاجة بس schema زي دول */
export const PRODUCTS_SCHEMA: ImportSchema = { id: 'products', title: 'الأصناف والمخزن', titleEn: 'Products & inventory', fields: [
  { key: 'name', header: 'الصنف', aliases: ['اسم الصنف', 'المنتج', 'product', 'name', 'item'], required: true, type: 'text', example: 'لبن كامل الدسم 1 لتر' },
  { key: 'barcode', header: 'الباركود', aliases: ['كود الصنف', 'barcode', 'ean'], required: true, type: 'code', unique: true, example: '6221031000014' },
  { key: 'sku', header: 'كود داخلي', aliases: ['sku', 'الكود'], type: 'code', unique: true, example: 'MLK-001' },
  { key: 'cost', header: 'سعر الشراء', aliases: ['التكلفة', 'cost'], type: 'number', min: 0, example: 38.5 },
  { key: 'price', header: 'سعر البيع', aliases: ['السعر', 'price'], required: true, type: 'number', min: 0, example: 45 },
  { key: 'tax', header: 'الضريبة %', aliases: ['نسبة الضريبة', 'tax'], type: 'number', min: 0, example: 14 },
  { key: 'unit', header: 'الوحدة', aliases: ['unit'], type: 'text', example: 'عبوة' },
  { key: 'qty', header: 'الكمية الافتتاحية', aliases: ['الكمية', 'رصيد اول المدة', 'qty', 'quantity'], type: 'number', min: 0, example: 120 },
] };
export const EMPLOYEES_SCHEMA: ImportSchema = { id: 'employees', title: 'الموظفين', titleEn: 'Employees', fields: [
  { key: 'name', header: 'الاسم', aliases: ['اسم الموظف', 'name'], required: true, type: 'text', example: 'أحمد محمد علي' },
  { key: 'code', header: 'كود الموظف', aliases: ['الكود', 'code'], type: 'code', unique: true, example: 'E001' },
  { key: 'job_title', header: 'الوظيفة', aliases: ['المسمى الوظيفي', 'job'], type: 'text', example: 'كاشير' },
  { key: 'phone', header: 'التليفون', aliases: ['الموبايل', 'رقم التليفون', 'رقم الموبايل', 'phone', 'mobile'], type: 'phone', example: '01001234567' },
  { key: 'salary', header: 'الراتب', aliases: ['المرتب', 'salary'], required: true, type: 'number', min: 0, example: 6500 },
  { key: 'fingerprint_pin', header: 'رقم البصمة', aliases: ['رقم الموظف على الجهاز', 'pin'], type: 'code', unique: true, example: '101' },
  { key: 'hire_date', header: 'تاريخ التعيين', aliases: ['hire date'], type: 'date', example: '2026-01-15' },
] };
const PARTY = (id: 'customers' | 'suppliers'): ImportSchema => ({ id, title: id === 'customers' ? 'العملاء' : 'الموردين', titleEn: id === 'customers' ? 'Customers' : 'Suppliers', fields: [
  { key: 'name', header: id === 'customers' ? 'اسم العميل' : 'اسم المورد', aliases: ['الاسم', 'name'], required: true, type: 'text', example: id === 'customers' ? 'سارة إبراهيم' : 'شركة النور للتوريدات' },
  { key: 'phone', header: 'التليفون', aliases: ['الموبايل', 'رقم التليفون', 'phone', 'mobile'], type: 'phone', unique: true, example: '01112345678' },
  { key: 'address', header: 'العنوان', aliases: ['address'], type: 'text', example: '15 شارع التحرير، القاهرة' },
  { key: 'opening_balance', header: 'الرصيد الافتتاحي', aliases: ['رصيد اول المدة', 'opening balance'], type: 'number', example: 0 },
  { key: 'notes', header: 'ملاحظات', aliases: ['notes'], type: 'text', example: '' },
] });
export const CUSTOMERS_SCHEMA = PARTY('customers'); export const SUPPLIERS_SCHEMA = PARTY('suppliers');
/** أرصدة افتتاحية لعملاء/موردين موجودين (بيتطابقوا بالتليفون أو الاسم) */
export const OPENING_BALANCES_SCHEMA: ImportSchema = { id: 'opening_balances', title: 'الأرصدة الافتتاحية', titleEn: 'Opening balances', fields: [
  { key: 'kind', header: 'النوع', aliases: ['type'], required: true, type: 'enum', options: [{ value: 'customer', labels: ['عميل', 'customer'] }, { value: 'supplier', labels: ['مورد', 'supplier'] }], example: 'عميل' },
  { key: 'name', header: 'الاسم', aliases: ['اسم العميل', 'اسم المورد', 'name'], type: 'text', example: 'سارة إبراهيم' },
  { key: 'phone', header: 'التليفون', aliases: ['الموبايل', 'phone'], type: 'phone', example: '01112345678' },
  { key: 'balance', header: 'الرصيد الافتتاحي', aliases: ['الرصيد', 'balance'], required: true, type: 'number', example: 1500 },
] };
export const SCHEMAS = { products: PRODUCTS_SCHEMA, employees: EMPLOYEES_SCHEMA, customers: CUSTOMERS_SCHEMA, suppliers: SUPPLIERS_SCHEMA, opening_balances: OPENING_BALANCES_SCHEMA };

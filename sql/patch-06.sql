-- patch-06: بيانات العملاء والموردين + أرصدة افتتاحية (للاستيراد من إكسل)
alter table customers add column if not exists address text; alter table customers add column if not exists notes text; alter table customers add column if not exists opening_balance bigint not null default 0;
alter table suppliers add column if not exists address text; alter table suppliers add column if not exists notes text; alter table suppliers add column if not exists opening_balance bigint not null default 0;
create unique index if not exists customers_phone_uq on customers (tenant_id, phone) where phone is not null and phone <> '';
create unique index if not exists suppliers_phone_uq on suppliers (tenant_id, phone) where phone is not null and phone <> '';
